import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const client = readFileSync(new URL('../src/client.js', import.meta.url), 'utf8')
const row = (endedAt, fields) => ({
  endedAt, turn: 1, CNY: 0.25, USD: 0.04, priced: 1, unpriced: 0,
  input: 2, cache: 10, output: 3, ...fields,
})

// Run the shipped loader entry with a synchronous, effect-free slot. No DOM,
// provider credentials, React installation or network requests are needed.
function panel(history, now, language = 'zh-CN') {
  let slot, cursor
  const state = []
  const nodes = []
  const react = {
    createElement(type, props, ...children) {
      if (typeof type === 'function') return type(props)
      const node = { ...props, children: children.flat() }
      nodes.push(node)
      return node
    },
    useState(initial) {
      const i = cursor++
      if (i >= state.length) state.push(initial)
      return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next }]
    },
    useCallback: fn => fn, useMemo: fn => fn(), useRef: () => ({}),
    useSyncExternalStore: (_, read) => read(), useEffect() {}, useLayoutEffect() {},
  }
  const modules = { react, 'react-dom': { createPortal: child => child } }
  const loader = { load: entry => entry.factory(id => modules[id]).apply({
    locale: { getSnapshot: () => ({ active: language }) },
    effect() {},
    slots: { inject: (_, register) => register(), register: (_, render) => { slot = render } },
  }) }
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])) }
  }
  runInNewContext(client, { window: { __ModuleLoader__: loader }, document: {}, Date: Clock })
  function render() {
    cursor = nodes.length = 0
    slot({
      sessionId: 'test', useSession: () => false,
      useProjection: key => key === 'dshBalanceMeterTurn' ? { history, completed: history.at(-1) } : null,
    })
  }
  const text = node => typeof node === 'object' ? node?.children.map(text).join('') ?? '' : String(node)
  const find = selector => nodes.find(node => node.role === selector || node.className?.split(' ').includes(selector))
  const click = label => {
    nodes.find(node => node.onClick && (node['aria-label'] === label || text(node) === label)).onClick()
    render()
  }
  render()
  find('dsh-balance-meter-pill').onClick()
  render()
  return { click, find, text: selector => text(find(selector)), count: name => nodes.filter(node => node.className?.split(' ').includes(name)).length }
}

test('daily bars group complete local dates across the year and include turns beyond page one', () => {
  const midnight = new Date(2027, 0, 3).getTime()
  const history = [
    row(new Date(2026, 11, 4, 23, 59, 59, 999).getTime(), { CNY: 100 }),
    row(new Date(2026, 11, 5).getTime()),
    row(new Date(2026, 11, 27, 23, 59, 59, 999).getTime()),
    row(new Date(2026, 11, 28).getTime()),
    row(midnight - 1),
    ...Array.from({ length: 21 }, (_, i) => row(midnight + i, { turn: i + 2 })),
  ]
  const view = panel(history, midnight + 1000)
  assert.equal(view.count('entry'), 20)
  assert.equal(view.count('trend-day'), 7)
  assert.equal(view.text('trend-total'), '7 天合计 ≈¥5.7500日均 ≈¥0.8214')
  assert.match(view.text('trend-detail'), /今天 · 21 轮≈¥5.2500 · 315 Token/)
  view.click('前一天')
  assert.match(view.text('trend-detail'), /1\/2 · 1 轮≈¥0.2500/)
  view.click('前一天')
  assert.match(view.text('trend-detail'), /1\/1 · 0 轮无记录/)
  view.click('近 30 天')
  assert.equal(view.count('trend-day'), 30)
  assert.match(view.text('trend-total'), /≈¥6.2500/)
  view.click('Token')
  assert.match(view.text('trend-total'), /30 天合计 375/)
  assert.match(view.text('summary'), /≈¥106.2500/)
})

test('unknown prices keep reported tokens and never become zero costs', () => {
  const now = new Date(2026, 2, 10, 12).getTime()
  const unknown = row(now, { priced: 0, unpriced: 1, CNY: 0, USD: 0 })
  const view = panel([unknown], now, 'en-US')
  assert.match(view.text('trend-total'), /total —/)
  assert.equal(view.count('trend-missing'), 1)
  view.click('Tokens')
  assert.match(view.text('trend-total'), /total 15/)
  assert.equal(view.count('trend-missing'), 0)
  const partial = panel([row(now - 1, { USD: 0.000001 }), unknown], now, 'en-US')
  assert.match(partial.text('trend-detail'), /≈<\$0.0001\* · 30 tokens/)
  assert.match(partial.text('trend-total'), /≈<\$0.0001\*/)
})

test('a quiet week can expand to the previous month, including daylight saving changes', () => {
  const now = new Date(2026, 2, 10, 12).getTime()
  const view = panel([row(new Date(2026, 1, 9, 0, 1).getTime())], now, 'en-US')
  assert.match(view.text('trend-empty'), /last 7 days/)
  view.click('30 days')
  assert.match(view.text('trend-total'), /≈\$0.0400/)
  assert.equal(view.count('trend-day'), 30)
  assert.equal(panel([], now).count('trend-day'), 0)
})
