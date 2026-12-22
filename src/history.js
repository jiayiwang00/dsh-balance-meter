import { projectionKey, turnProjection } from './projection.js'

function rowsFor(history, sessionId, title, inheritedCount) {
  // Forked histories copy their parent's prior turns. Count the original
  // purchase once in the cross-session view, while the session view includes
  // its full visible history.
  return history.filter(row => row.startSeq >= inheritedCount).map(row => ({ ...row, sessionId, title }))
}

export class HistoryReader {
  constructor(ctx) {
    this.ctx = ctx
    this.cache = new Map()
  }

  async read(signal) {
    const live = new Map(this.ctx.sessions.list().map(session => [session.id, session]))
    const stored = await this.ctx.sessionPersistence.list({ signal })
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
    const entry = await this.ctx.sessionPersistence.stat(id, { signal })
    if (!entry || entry.formatStatus === 'migration-required') throw new Error('session history unavailable')
    const handle = await this.ctx.sessionPersistence.open(id, 'read', { signal })
    try {
      let state = turnProjection.init()
      const { events } = await handle.read(0, undefined, { signal })
      for (const event of events) {
        signal.throwIfAborted()
        state = turnProjection.apply(state, event)
      }
      return { records: [...state.history].reverse(), skipped: 0 }
    } finally {
      await handle.close()
    }
  }

  async readStored(entry, signal) {
    const id = entry.header.id
    const cached = this.cache.get(id)
    if (cached?.revision === entry.revision) return cached.records
    if (entry.formatStatus === 'migration-required') throw new Error('historical session requires migration')
    const handle = await this.ctx.sessionPersistence.open(id, 'read', { signal })
    try {
      let state = turnProjection.init()
      let title = null
      const { events } = await handle.read(0, undefined, { signal })
      for (const event of events) {
        signal.throwIfAborted()
        state = turnProjection.apply(state, event)
        if (event.type === 'session/title') title = event.data.title
      }
      const records = rowsFor(state.history, id, title, handle.inheritedEventCount)
      this.cache.set(id, { revision: entry.revision, records })
      return records
    } finally {
      await handle.close()
    }
  }
}
