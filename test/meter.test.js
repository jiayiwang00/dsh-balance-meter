import assert from 'node:assert/strict'
import test from 'node:test'
import { estimateRequest, isPeakTime } from '../src/pricing.js'
import { turnProjection } from '../src/projection.js'
import { BalanceReader } from '../src/balance.js'
import { HistoryReader } from '../src/history.js'

const peak = Date.parse('2026-12-21T10:00:00+08:00')
const offPeak = Date.parse('2026-12-21T12:00:00+08:00')
const route = { provider: 'deepseek-official', model: 'deepseek-v4-pro' }
const usage = { inputTokens: 1000, cacheReadTokens: 10_000, outputTokens: 1000, reasoningTokens: 800 }
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`)

test('per-call token prices respect cache, reasoning, currency, and peak schedule', () => {
  const result = estimateRequest({ ...route, usage, timestamp: peak })
  close(result.CNY, 0.039)
  close(result.USD, 0.00572)
  close(estimateRequest({ ...route, usage, timestamp: offPeak }).CNY, 0.0195)
  assert.equal(isPeakTime(Date.parse('2026-12-20T10:00:00+08:00')), false)
  assert.equal(isPeakTime(Date.parse('2027-02-08T10:00:00+08:00')), false)
  assert.equal(estimateRequest({ ...route, provider: 'other', usage, timestamp: peak }), null)
  assert.equal(estimateRequest({ ...route, usage: { ...usage, totalTokens: 100 }, timestamp: peak }), null)
})

test('turn projection accounts for each retry, step, and in-turn compaction only once', () => {
  let state = turnProjection.init()
  const append = (type, data, time = peak) => { state = turnProjection.apply(state, { type, data, time }) }
  append('turn/start', { turn: 1 })
  append('request/header', { header: { config: route } })
  append('assistant/attempt', { turn: 1, step: 0, stream: [{ type: 'chunk', chunk: { type: 'usage', usage } }] })
  append('llm/retry-started', { turn: 1, step: 0 })
  append('assistant/message', { turn: 1, step: 0, usage, message: { source: route } })
  append('assistant/message', { turn: 1, step: 0, usage, message: { source: route } })
  append('assistant/message', { turn: 1, step: 1, usage, message: { source: route } }, offPeak)
  append('compaction/start', { compactionId: 'summary', turn: 1 })
  append('compaction/summary', { ...route, compactionId: 'summary', usage, llmStreamCall: true }, offPeak)
  append('turn/end', { turn: 1 })
  const completed = turnProjection.wire.viewSchema.parse(turnProjection.wire.view(state)).completed
  assert.equal(completed.priced, 4)
  close(completed.CNY, 0.117)
  assert.equal(turnProjection.stateSchema.parse(JSON.parse(JSON.stringify(state))).completed.priced, 4)
  append('turn/start', { turn: 2 })
  append('assistant/message', { turn: 2, step: 0, usage, message: { source: { provider: 'other', model: route.model } } })
  append('turn/end', { turn: 2 })
  assert.equal(state.completed.priced, 0)
  assert.equal(state.completed.unpriced, 1)
  assert.equal(state.history.length, 2)
  assert.equal(state.history[0].input, 4000)
  assert.equal(state.history[0].cache, 40_000)
})

test('all-session history reads cold and live sessions, and excludes inherited fork turns', async () => {
  const first = { turn: 1, startSeq: 1, endedAt: peak, CNY: 0.1, USD: 0.01, input: 1, cache: 0, output: 2, priced: 1, unpriced: 0 }
  const fork = { id: 'fork', inheritedEventCount: 5 }
  let closed = false
  const ctx = {
    sessions: { list: () => [fork] },
    sessionProjections: { snapshot: () => ({ values: { title: 'Fork', dshBalanceMeterTurn: { history: [first, { ...first, turn: 2, startSeq: 6, endedAt: offPeak }] } } }) },
    sessionPersistence: {
      list: async () => [{ header: { id: 'parent' }, revision: '1' }],
      open: async () => ({
        inheritedEventCount: 0,
        read: async () => ({ events: [
          { type: 'session/title', data: { title: 'Parent' } },
          { type: 'turn/start', seq: 1, time: peak, data: { turn: 1 } },
          { type: 'assistant/message', seq: 2, time: peak, data: { turn: 1, step: 0, message: { source: route }, usage } },
          { type: 'turn/end', seq: 3, time: peak, data: { turn: 1 } },
        ] }),
        close: async () => { closed = true },
      }),
    },
  }
  const result = await new HistoryReader(ctx).read(new AbortController().signal)
  assert.equal(result.records.length, 2)
  assert.equal(result.records[0].sessionId, 'fork')
  assert.equal(result.records[1].title, 'Parent')
  assert.equal(result.skipped, 0)
  assert.equal(closed, true)
})

test('balance reads use the official host, deduplicate requests, retain stale readings, and retire old credentials', async () => {
  let key = 'test-key'
  let calls = 0
  let fail = false
  const ctx = { credentials: { resolve: async () => key ? { value: key } : undefined }, get: () => undefined }
  const reader = new BalanceReader(ctx, async (url, init) => {
    assert.equal(url, 'https://api.deepseek.com/user/balance')
    assert.equal(init.headers.Authorization, `Bearer ${key}`)
    assert.equal(init.redirect, 'error')
    calls++
    if (fail) throw new Error('simulated network failure')
    return Response.json({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '42.56', granted_balance: '0', topped_up_balance: '42.56' }] })
  })
  const [first, second] = await Promise.all([reader.read('api'), reader.read('api')])
  assert.equal(calls, 1)
  assert.equal(first.wallets[0].total, 42.56)
  assert.deepEqual(first, second)
  reader.entries.get('api').attemptedAt = 0
  fail = true
  assert.equal((await reader.read('api', true)).status, 'stale')
  key = 'different-key'
  const changed = await reader.read('api')
  assert.equal(changed.status, 'unavailable')
  assert.equal(changed.wallets, undefined)
})

test('hosts without account login show no balance after an API key is removed', async () => {
  let key
  const ctx = { credentials: { resolve: async () => key }, get: () => undefined }
  const reader = new BalanceReader(ctx, async () => Response.json({
    balance_infos: [{ currency: 'CNY', total_balance: '7.50' }],
  }))
  assert.equal((await reader.read('auto')).status, 'unconfigured')
  key = { value: 'test-key' }
  const reading = await reader.read('auto')
  assert.equal(reading.source, 'api')
  assert.equal(reading.wallets[0].total, 7.5)
  key = undefined
  const missing = await reader.read('auto')
  assert.equal(missing.status, 'unconfigured')
  assert.equal(missing.wallets, undefined)
})

test('signed-in account balance sums recharge and bonus in each currency', async () => {
  const account = {
    async getState() { return { status: 'credential-stored' } },
    async getBalance() {
      return { status: 'ready', value: [{ currency: 'CNY', balance: '40.00' }], bonusWallets: [{ currency: 'CNY', balance: '2.56' }] }
    },
  }
  const reader = new BalanceReader({ credentials: { resolve: async () => undefined }, get: () => account })
  const reading = await reader.read('auto')
  assert.equal(reading.source, 'account')
  close(reading.wallets[0].total, 42.56)
})

test('DSH 0.1.2 replays read-only snapshots, keeping inherited turns only in single-chat history', async () => {
  const { signal } = new AbortController()
  const entry = { header: { id: 'fork' }, revision: '1' }
  let reads = 0
  const events = [{ type: 'session/title', seq: 0, data: { title: 'Fork' } }]
  for (const turn of [1, 2]) {
    const time = turn === 1 ? peak : offPeak
    events.push({ type: 'turn/start', seq: events.length, time, data: { turn } })
    events.push({ type: 'assistant/message', seq: events.length, time, data: { turn, step: 0, message: { source: route }, usage } })
    events.push({ type: 'turn/end', seq: events.length, time, data: { turn } })
  }
  const reader = new HistoryReader({
    sessions: { get: () => undefined, list: () => [] },
    sessionPersistence: {
      list: () => assert.fail('legacy list returns headers without revisions'),
      async listSnapshots(cancel) {
        assert.equal(cancel, signal)
        return [entry]
      },
      async readFrom(id, offset, cancel) {
        assert.equal(id, 'fork')
        assert.equal(offset, 0)
        assert.equal(cancel, signal)
        reads++
        return { meta: entry.header, inheritedEventCount: 4, fromSeq: 0, events }
      },
    },
  })
  const chat = await reader.readSession('fork', signal)
  assert.deepEqual(chat.records.map(row => row.turn), [2, 1])
  close(chat.records[0].CNY, 0.0195)
  const all = await reader.read(signal)
  assert.equal(all.skipped, 0)
  assert.deepEqual(all.records.map(row => [row.title, row.turn]), [['Fork', 2]])
  assert.deepEqual(await reader.read(signal), all)
  assert.equal(reads, 2)
  entry.revision = '2'
  await reader.read(signal)
  assert.equal(reads, 3)
})

test('DSH 0.1.2 cancels pending history reads without caching the result', async () => {
  const controller = new AbortController()
  const reader = new HistoryReader({
    sessions: { list: () => [] },
    sessionPersistence: {
      listSnapshots: async () => [{ header: { id: 'test' }, revision: '1' }],
      async readFrom() {
        controller.abort()
        return { events: [], inheritedEventCount: 0 }
      },
    },
  })
  await assert.rejects(reader.read(controller.signal), { name: 'AbortError' })
  assert.equal(reader.cache.size, 0)
})

test('newer hosts close read handles even on failure and never fall back to old storage', async () => {
  const { signal } = new AbortController()
  let closed = 0
  const entry = { header: { id: 'test' }, revision: '2' }
  const reader = new HistoryReader({
    sessions: { list: () => [], get: () => undefined },
    sessionPersistence: {
      stat: async () => entry,
      list: async () => [entry],
      listSnapshots: () => assert.fail('must use the current interface'),
      readFrom: () => assert.fail('must not retry failed reads through legacy storage'),
      open: async () => ({
        async read() { throw new Error('unreadable history') },
        async close() { closed++ },
      }),
    },
  })
  await assert.rejects(reader.readSession('test', signal), /unreadable history/)
  assert.deepEqual(await reader.read(signal), { records: [], skipped: 1 })
  assert.equal(closed, 2)
  entry.formatStatus = 'migration-required'
  await assert.rejects(reader.readSession('test', signal), /unavailable/)
  assert.deepEqual(await reader.read(signal), { records: [], skipped: 1 })
  assert.equal(closed, 2)
})
