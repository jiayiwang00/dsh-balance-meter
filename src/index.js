import { BalanceReader } from './balance.js'
import { HistoryReader } from './history.js'
import { turnProjection } from './projection.js'

export const name = 'balance-meter'
export const inject = ['credentials', 'connection', 'sessionProjections', 'sessionPersistence', 'sessions']

export async function apply(ctx) {
  await ctx.sessionProjections.register(turnProjection)
  const reader = new BalanceReader(ctx)
  const history = new HistoryReader(ctx)
  ctx.on('credentials/reference-updated', ref => {
    if (ref === 'DEEPSEEK_API_KEY') reader.invalidate('api')
  })
  ctx.on('credentials/record-updated', () => reader.invalidate('account'))

  // The shared Connection route is owner-only and works with both the browser
  // HTTP bridge and the Desktop IPC bridge.
  ctx.connection.fetch.register({
    path: '/api/dsh-balance-meter/balance',
    methods: ['GET'],
    requestBody: 'buffered',
    async fetch(request) {
      const url = new URL(request.url)
      const source = url.searchParams.get('source') || 'auto'
      if (!['api', 'account', 'auto'].includes(source)) {
        return Response.json({ status: 'unavailable' }, { status: 400 })
      }
      const result = await reader.read(source, url.searchParams.get('refresh') === '1')
      return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
    },
  })
  ctx.connection.fetch.register({
    path: '/api/dsh-balance-meter/history',
    methods: ['GET'],
    requestBody: 'buffered',
    async fetch(request) {
      try {
        const id = new URL(request.url).searchParams.get('sessionId')
        if (id !== null && !/^[a-zA-Z0-9._-]{1,128}$/.test(id)) return Response.json({ error: 'invalid-session' }, { status: 400 })
        const result = id === null ? await history.read(request.signal) : await history.readSession(id, request.signal)
        return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
      } catch {
        return Response.json({ error: 'history-unavailable' }, { status: 503 })
      }
    },
  })
}
