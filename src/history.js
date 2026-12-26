import { projectionKey, turnProjection } from './projection.js'

function rowsFor(history, sessionId, title, inheritedCount) {
  // Forked histories copy their parent's prior turns. Count the original
  // purchase once in the cross-session view, while the session view includes
  // its full visible history.
  return history.filter(row => row.startSeq >= inheritedCount).map(row => ({ ...row, sessionId, title }))
}

// DSH 0.1.2 lists headers without revisions via list(). Its snapshot listing
// and readFrom() provide the same read-only data as the newer handle API.
async function readLog(store, id, signal) {
  if (typeof store.open !== 'function') return store.readFrom(id, 0, signal)
  const handle = await store.open(id, 'read', { signal })
  try {
    const { events } = await handle.read(0, undefined, { signal })
    return { events, inheritedEventCount: handle.inheritedEventCount }
  } finally {
    await handle.close()
  }
}

async function replay(store, id, signal) {
  const { events, inheritedEventCount } = await readLog(store, id, signal)
  signal.throwIfAborted()
  let state = turnProjection.init()
  let title = null
  for (const event of events) {
    signal.throwIfAborted()
    state = turnProjection.apply(state, event)
    if (event.type === 'session/title') title = event.data.title
  }
  return { history: state.history, title, inheritedEventCount }
}

export class HistoryReader {
  constructor(ctx) {
    this.ctx = ctx
    this.cache = new Map()
  }

  async read(signal) {
    signal.throwIfAborted()
    const live = new Map(this.ctx.sessions.list().map(session => [session.id, session]))
    const store = this.ctx.sessionPersistence
    const stored = typeof store.open === 'function' ? await store.list({ signal }) : await store.listSnapshots(signal)
    signal.throwIfAborted()
    const ids = new Set([...live.keys(), ...stored.map(item => item.header.id)])
    for (const id of this.cache.keys()) if (!ids.has(id)) this.cache.delete(id)
    const storedById = new Map(stored.map(item => [item.header.id, item]))
    const records = []
    let skipped = 0
    for (const id of ids) {
      signal.throwIfAborted()
      try {
        let result
        if (live.has(id)) {
          const session = live.get(id)
          const values = this.ctx.sessionProjections.snapshot(session, [projectionKey, 'title']).values
          result = rowsFor(values[projectionKey]?.history ?? [], id, values.title, session.inheritedEventCount)
        } else {
          result = await this.readStored(storedById.get(id), signal)
        }
        records.push(...result)
      } catch {
        signal.throwIfAborted()
        skipped++
      }
    }
    records.sort((a, b) => b.endedAt - a.endedAt)
    return { records, skipped }
  }

  async readSession(id, signal) {
    signal.throwIfAborted()
    const session = this.ctx.sessions.get(id)
    if (session) {
      const view = this.ctx.sessionProjections.snapshot(session, [projectionKey]).values[projectionKey]
      return { records: [...(view?.history ?? [])].reverse(), skipped: 0 }
    }
    const store = this.ctx.sessionPersistence
    if (typeof store.open === 'function') {
      const entry = await store.stat(id, { signal })
      if (!entry || entry.formatStatus === 'migration-required') throw new Error('session history unavailable')
    }
    const { history } = await replay(store, id, signal)
    return { records: history.reverse(), skipped: 0 }
  }

  async readStored(entry, signal) {
    const id = entry.header.id
    if (entry.formatStatus === 'migration-required') throw new Error('historical session requires migration')
    const cached = this.cache.get(id)
    if (cached && cached.revision === entry.revision) return cached.records
    const { history, title, inheritedEventCount } = await replay(this.ctx.sessionPersistence, id, signal)
    const records = rowsFor(history, id, title, inheritedEventCount)
    this.cache.set(id, { revision: entry.revision, records })
    return records
  }
}
