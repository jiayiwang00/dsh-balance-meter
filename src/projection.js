import { estimateRequest } from './pricing.js'

export const projectionKey = 'dshBalanceMeterTurn'

function emptyTurn(turn, startSeq) {
  return { turn, startSeq, CNY: 0, USD: 0, input: 0, cache: 0, output: 0, priced: 0, unpriced: 0 }
}

function initialState() {
  return { route: null, active: null, completed: null, history: [], attempt: null, compaction: null }
}

function attemptUsage(data) {
  if (data.usage != null) return data.usage
  const stream = data.stream ?? []
  for (let index = stream.length - 1; index >= 0; index--) {
    const record = stream[index]
    if (record.type === 'chunk' && record.chunk.type === 'usage') return record.chunk.usage
  }
  return undefined
}

function contribution(route, usage, timestamp) {
  const cost = estimateRequest({ ...route, usage, timestamp })
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0
  const tokens = { input: count(usage?.inputTokens) + count(usage?.cacheWriteTokens), cache: count(usage?.cacheReadTokens), output: count(usage?.outputTokens) }
  return cost ? { ...cost, ...tokens, priced: 1, unpriced: 0 } : { CNY: 0, USD: 0, ...tokens, priced: 0, unpriced: 1 }
}

function replaceContribution(turn, previous, next) {
  return {
    ...turn,
    CNY: Math.max(0, turn.CNY - (previous?.CNY ?? 0) + next.CNY),
    USD: Math.max(0, turn.USD - (previous?.USD ?? 0) + next.USD),
    input: turn.input - (previous?.input ?? 0) + next.input,
    cache: turn.cache - (previous?.cache ?? 0) + next.cache,
    output: turn.output - (previous?.output ?? 0) + next.output,
    priced: turn.priced - (previous?.priced ?? 0) + next.priced,
    unpriced: turn.unpriced - (previous?.unpriced ?? 0) + next.unpriced,
  }
}

function settleAttempt(state, event) {
  const data = event.data
  if (state.active?.turn !== data.turn) return state
  const previous = state.attempt?.step === data.step ? state.attempt : null
  const route = data.message?.source ?? state.route
  const sample = attemptUsage(data)
  // A later settlement lacking usage must not erase the earlier usage from
  // the same attempt. A retry-started record clears the replacement slot.
  if (sample === undefined && previous) return state
  const next = contribution(route, sample, event.time)
  return {
    ...state,
    active: replaceContribution(state.active, previous?.contribution, next),
    attempt: { step: data.step, contribution: next },
  }
}

export function fold(state, event) {
  const data = event.data
  switch (event.type) {
    case 'request/header':
      return { ...state, route: routeOf(data.header.config) }
    case 'request/context':
      return { ...state, route: routeOf(data) }
    case 'turn/start':
      return { ...state, active: emptyTurn(data.turn, event.seq ?? 0), attempt: null, compaction: null }
    case 'llm/retry-started':
      return state.active?.turn === data.turn ? { ...state, attempt: null } : state
    case 'assistant/attempt':
    case 'assistant/message':
      return settleAttempt(state, event)
    case 'compaction/start':
      return state.active && data.turn === state.active.turn
        ? { ...state, compaction: data.compactionId } : state
    case 'compaction/summary':
      if (!state.active || state.compaction !== data.compactionId || (!data.llmStreamCall && !data.usage)) return state
      return {
        ...state,
        active: replaceContribution(state.active, undefined, contribution(data, data.usage, event.time)),
        compaction: null,
      }
    case 'compaction/end':
      return state.compaction === data.compactionId ? { ...state, compaction: null } : state
    case 'turn/end':
      if (state.active?.turn !== data.turn) return state
      return {
        ...state,
        active: null,
        completed: { ...state.active, endedAt: event.time },
        history: [...state.history, { ...state.active, endedAt: event.time }],
        attempt: null,
        compaction: null,
      }
    default:
      return state
  }
}

function routeOf(value) {
  if (typeof value?.provider !== 'string' || typeof value.model !== 'string') return null
  return { provider: value.provider, model: value.model }
}

function validTotals(value) {
  return value != null && [value.CNY, value.USD].every(n => Number.isFinite(n) && n >= 0)
    && [value.priced, value.unpriced, value.input, value.cache, value.output].every(n => Number.isSafeInteger(n) && n >= 0)
}

function validTurn(value) {
  return validTotals(value) && Number.isSafeInteger(value.turn) && value.turn >= 0 && Number.isSafeInteger(value.startSeq) && value.startSeq >= 0
}

// The projection registry's runtime schema boundary uses parse(value). These
// small structural validators keep the standalone bundle dependency-free.
const viewSchema = {
  parse(value) {
    if (!value || (value.active !== null && !validTurn(value.active)) ||
      (value.completed !== null && (!validTurn(value.completed) || !Number.isFinite(value.completed.endedAt))) ||
      !Array.isArray(value.history) || !value.history.every(row => validTurn(row) && Number.isFinite(row.endedAt))) {
      throw new Error('invalid balance meter projection')
    }
    return value
  },
}

const stateSchema = {
  parse(value) {
    viewSchema.parse(value)
    if ((value.route !== null && !routeOf(value.route)) ||
      (value.attempt !== null && (!Number.isSafeInteger(value.attempt?.step) || !validTotals(value.attempt.contribution))) ||
      (value.compaction !== null && typeof value.compaction !== 'string')) {
      throw new Error('invalid balance meter checkpoint')
    }
    return value
  },
}

export const turnProjection = {
  key: projectionKey,
  stateVersion: 2,
  stateSchema,
  init: initialState,
  apply: fold,
  wire: {
    viewSchema,
    view: state => ({ active: state.active, completed: state.completed, history: state.history }),
    summary: false,
  },
}
