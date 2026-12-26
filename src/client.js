// DSH's browser module loader shares the application's React instance. The
// factory is the distributable client entry, so this plugin needs no bundler.
window.__ModuleLoader__.load({
  id: 'dsh-balance-meter',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const { createElement: h, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const css = `
      .dsh-balance-meter-pill {
        display: inline-flex; align-items: center; gap: 6px;
        min-width: 0; max-width: 100%; box-sizing: border-box;
        padding: 1px 8px; border: 0; border-radius: var(--dsw-radius-sm, 4px);
        background: transparent; color: var(--dsw-alias-label-tertiary);
        font-family: inherit; font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
        line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
        font-variant-numeric: tabular-nums; white-space: nowrap; cursor: pointer;
      }
      .dsh-balance-meter-pill:hover, .dsh-balance-meter-pill:focus-visible {
        background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary);
      }
      .dsh-balance-meter-pill .separator { color: var(--dsw-alias-separator-primary); }
      .dsh-balance-meter-pill .cost, .dsh-balance-meter-pill .balance {
        min-width: 0; overflow: hidden; text-overflow: ellipsis;
      }
      .dsh-balance-meter-panel {
        position: fixed; z-index: 1100; box-sizing: border-box;
        width: min(420px, calc(100vw - 24px)); padding: 16px;
        bottom: var(--meter-bottom); max-height: min(620px, calc(100dvh - var(--meter-bottom) - 12px)); overflow: auto;
        overscroll-behavior: contain; --meter-accent: var(--dsw-alias-link, #4176e6);
        border-radius: var(--dsw-radius-lg, 12px);
        background: var(--dsw-specific-menu, #fff);
        backdrop-filter: var(--dsw-menu-backdrop-filter);
        --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
        box-shadow: var(--dsw-elevation-prominent, 0 6px 24px #0002);
        font-size: 12px; line-height: 18px;
        color: var(--dsw-alias-label-secondary, #555); font-variant-numeric: tabular-nums;
      }
      .dsh-balance-meter-panel .heading, .dsh-balance-meter-panel .row {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
      }
      .dsh-balance-meter-panel .heading { color: var(--dsw-alias-label-primary); font-weight: 500; }
      .dsh-balance-meter-panel .subtle { color: var(--dsw-alias-label-tertiary); }
      .dsh-balance-meter-panel .section { border-top: 1px solid var(--dsw-alias-border-l2, #ddd); padding-top: 10px; margin-top: 10px; }
      .dsh-balance-meter-panel .controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .dsh-balance-meter-panel .control {
        border: 0; padding: 3px 7px; background: transparent; color: var(--dsw-alias-label-secondary);
        font: inherit; cursor: pointer; border-radius: var(--dsw-radius-sm, 5px); text-decoration: none;
      }
      .dsh-balance-meter-panel .control:hover, .dsh-balance-meter-panel .control[aria-selected=true] { background: var(--dsw-alias-interactive-bg-hover, #0001); color: var(--dsw-alias-label-primary); }
      .dsh-balance-meter-panel .topup { color: var(--dsw-alias-text-link, #5275bf); }
      .dsh-balance-meter-panel :focus-visible { outline: 2px solid var(--meter-accent); outline-offset: 1px; }
      .dsh-balance-meter-panel .trend-tools, .dsh-balance-meter-panel .trend-total,
      .dsh-balance-meter-panel .trend-detail { flex-wrap: wrap; gap: 4px 8px; margin-top: 10px; }
      .dsh-balance-meter-panel .trend-switch {
        display: flex; gap: 2px; padding: 2px; border-radius: var(--dsw-radius-sm, 8px);
        background: var(--dsw-alias-interactive-bg-hover, #0001);
      }
      .dsh-balance-meter-panel .trend-switch .control { padding-inline: 10px; border-radius: 6px; }
      .dsh-balance-meter-panel .trend-switch [aria-pressed=true] {
        background: var(--dsw-alias-bg-layer-2, var(--dsw-specific-menu, #fff));
        color: var(--dsw-alias-label-primary); font-weight: 500; box-shadow: 0 1px 3px #0002;
      }
      .dsh-balance-meter-panel .trend-total strong {
        font-size: 18px; line-height: 24px; font-weight: 600; color: var(--dsw-alias-label-primary);
      }
      .dsh-balance-meter-panel .trend-plot { display: flex; gap: 8px; margin: 14px 0 30px; height: 96px; }
      .dsh-balance-meter-panel .trend-axis {
        display: flex; flex-direction: column; justify-content: space-between;
        text-align: right; margin-block: -9px; white-space: nowrap;
      }
      .dsh-balance-meter-panel .trend-bars {
        position: relative; display: flex; flex: 1; min-width: 0; cursor: pointer;
        border-block: 1px solid var(--dsw-alias-border-l2, #ddd);
      }
      .dsh-balance-meter-panel .trend-bars::before {
        content: ''; position: absolute; top: 50%; width: 100%; pointer-events: none;
        border-top: 1px dashed var(--dsw-alias-border-l2, #ddd);
      }
      .dsh-balance-meter-panel .trend-day {
        position: relative; display: flex; flex: 1; min-width: 0; justify-content: center; align-items: end;
        border-radius: 4px 4px 0 0;
      }
      .dsh-balance-meter-panel .trend-bar {
        width: 66%; max-width: 30px; border-radius: 3px 3px 0 0;
        background: color-mix(in srgb, var(--meter-accent) 80%, transparent);
      }
      .dsh-balance-meter-panel .trend-day.selected { background: color-mix(in srgb, var(--meter-accent) 10%, transparent); }
      .dsh-balance-meter-panel .selected .trend-bar { background: var(--meter-accent); }
      .dsh-balance-meter-panel .trend-missing { width: 66%; max-width: 12px; height: 2px; margin-bottom: 5px; background: currentColor; }
      .dsh-balance-meter-panel .trend-note {
        position: absolute; top: 12%; width: 100%; text-align: center; pointer-events: none;
      }
      .dsh-balance-meter-panel .trend-label { position: absolute; top: calc(100% + 4px); white-space: nowrap; }
      .dsh-balance-meter-panel .month .trend-day:first-child .trend-label { left: 0; }
      .dsh-balance-meter-panel .month .trend-day:last-child .trend-label { right: 0; }
      .dsh-balance-meter-panel .trend-detail { color: var(--dsw-alias-label-primary); }
      .dsh-balance-meter-panel .trend-detail .controls { gap: 2px; }
      .dsh-balance-meter-panel .trend-step { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; }
      .dsh-balance-meter-panel .trend-step:disabled { opacity: .4; cursor: default; }
      .dsh-balance-meter-panel .trend-empty { text-align: center; padding: 20px 0; }
      .dsh-balance-meter-panel .summary { display: grid; grid-template-columns: 1fr 1fr; row-gap: 4px; column-gap: 12px; margin-top: 8px; }
      .dsh-balance-meter-panel .summary strong { color: var(--dsw-alias-label-primary); font-weight: 500; justify-self: end; text-align: right; }
      .dsh-balance-meter-panel .history { display: flex; flex-direction: column; margin-top: 6px; }
      .dsh-balance-meter-panel .entry { padding: 7px 0; border-bottom: 1px solid var(--dsw-alias-border-l2, #ddd); }
      .dsh-balance-meter-panel .entry:last-child { border-bottom: 0; }
      .dsh-balance-meter-panel .entry-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dsh-balance-meter-panel .entry-cost { flex-shrink: 0; color: var(--dsw-alias-label-primary); }
      .dsh-balance-meter-panel .metadata { margin-top: 2px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; }
      @media (max-width: 540px) {
        .dsh-balance-meter-pill { padding-inline: 3px; gap: 3px; }
        .dsh-balance-meter-pill .label { display: none; }
      }
      @media (max-width: 420px) {
        .dsh-balance-meter-panel .trend-day:nth-child(even):not(:last-child) .trend-label { display: none; }
        .dsh-balance-meter-panel .trend-day:last-child .trend-label { right: 0; }
        .dsh-balance-meter-panel .row, .dsh-balance-meter-panel .heading { flex-wrap: wrap; gap: 4px; }
      }
    `

    function isChinese(language) {
      return String(language).toLowerCase().startsWith('zh')
    }

    function requestHost(path, signal) {
      const transport = window.__DSH_TRANSPORT__
      const options = { method: 'GET', signal, cache: 'no-store' }
      return typeof transport?.fetch === 'function' ? transport.fetch(path, options) : fetch(path, options)
    }

    function useBalance(source, sessionId, completedAt) {
      const [reading, setReading] = useState(null)
      const [loading, setLoading] = useState(false)
      const request = useRef(null)
      const previousTurn = useRef(null)

      const refresh = useCallback(async (force = false) => {
        request.current?.abort()
        const controller = new AbortController()
        request.current = controller
        setLoading(true)
        try {
          const path = `api/dsh-balance-meter/balance?source=${source}&refresh=${force ? '1' : '0'}`
          const response = await requestHost(path, controller.signal)
          if (!response.ok) throw new Error('balance transport failed')
          const result = await response.json()
          if (!controller.signal.aborted) setReading({ source, result })
        } catch {
          if (!controller.signal.aborted) {
            setReading(current => current?.source === source && current.result.wallets
              ? { source, result: { ...current.result, status: 'stale' } }
              : { source, result: { status: 'unavailable' } })
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false)
        }
      }, [source])

      useEffect(() => {
        refresh()
        const interval = setInterval(() => { if (!document.hidden) refresh() }, 60_000)
        const show = () => { if (!document.hidden) refresh() }
        document.addEventListener('visibilitychange', show)
        return () => {
          request.current?.abort()
          clearInterval(interval)
          document.removeEventListener('visibilitychange', show)
        }
      }, [refresh])

      useEffect(() => {
        const previous = previousTurn.current
        previousTurn.current = { sessionId, completedAt }
        if (!previous || previous.sessionId !== sessionId || !completedAt || previous.completedAt === completedAt) return
        // Give the provider's accounting service a moment to settle the just
        // completed request, then bypass the normal 30-second balance cache.
        const timer = setTimeout(() => refresh(true), 1800)
        return () => clearTimeout(timer)
      }, [sessionId, completedAt, refresh])

      return { reading: reading?.source === source ? reading.result : null, loading, refresh }
    }

    function sourceFor(provider) {
      if (provider === 'deepseek-official') return 'api'
      if (provider === 'deepseek-account') return 'account'
      return 'auto'
    }

    function money(value, currency, cost = false) {
      const symbol = currency === 'USD' ? '$' : '¥'
      if (!Number.isFinite(value)) return '—'
      if (cost && value > 0 && value < 0.0001) return `<${symbol}0.0001`
      return symbol + value.toLocaleString('en-US', {
        minimumFractionDigits: cost ? 4 : 2,
        maximumFractionDigits: cost ? 4 : 2,
      })
    }

    function emptyUsage() {
      return { CNY: 0, USD: 0, input: 0, cache: 0, output: 0, priced: 0, unpriced: 0 }
    }

    function addUsage(sum, row) {
      sum.CNY += row.CNY
      sum.USD += row.USD
      sum.input += row.input
      sum.cache += row.cache
      sum.output += row.output
      sum.priced += row.priced
      sum.unpriced += row.unpriced
      return sum
    }

    function tokens(row) {
      return row.input + row.cache + row.output
    }

    function displayCost(row, currency, divisor = 1) {
      return row.priced ? `≈${money(row[currency] / divisor, currency, true)}${row.unpriced ? '*' : ''}` : '—'
    }

    // Match the turn list's local calendar. Advancing dates instead of adding
    // 24 hours keeps each day intact across daylight saving changes.
    function dailyUsage(rows, today, length) {
      const days = new Map()
      for (let offset = 1 - length; offset <= 0; offset++) {
        const date = new Date(today)
        date.setDate(date.getDate() + offset)
        days.set(date.getTime(), { ...emptyUsage(), date, turns: 0 })
      }
      const start = days.keys().next().value
      for (const row of rows) {
        if (row.endedAt < start) continue
        const day = days.get(new Date(row.endedAt).setHours(0, 0, 0, 0))
        if (!day) continue
        addUsage(day, row)
        day.turns++
      }
      return [...days.values()]
    }

    function DailyBars({ days, byTokens, zh, language, currency }) {
      const [offset, setOffset] = useState(0)
      const length = days.length
      const total = days.reduce(addUsage, emptyUsage())
      const value = byTokens ? tokens : day => day[currency]
      const peak = Math.max(...days.map(value))
      const stepSize = peak ? 10 ** Math.floor(Math.log10(peak)) / 2 : 1
      const ceiling = Math.ceil(peak / stepSize) * stepSize
      const current = length - 1 - offset
      const day = days[current]
      const number = n => n.toLocaleString(language)
      const shortDate = date => `${date.getMonth() + 1}/${date.getDate()}`
      const label = offset === 0 ? (zh ? '今天' : 'Today') : shortDate(day.date)
      const turns = zh ? `${day.turns} 轮` : `${day.turns} ${day.turns === 1 ? 'turn' : 'turns'}`
      const detail = day.turns ? `${displayCost(day, currency)} · ${number(tokens(day))} ${zh ? 'Token' : 'tokens'}` : zh ? '无记录' : 'No activity'
      const tick = n => n.toLocaleString(language, { notation: 'compact', maximumSignificantDigits: 3 })
      const select = index => setOffset(length - 1 - Math.max(0, Math.min(length - 1, index)))
      const onKeyDown = event => {
        const target = { ArrowLeft: current - 1, ArrowRight: current + 1, ArrowDown: current - 1, ArrowUp: current + 1, Home: 0, End: length - 1 }[event.key]
        if (target === undefined) return
        event.preventDefault()
        select(target)
      }
      const step = direction => h('button', {
        type: 'button', className: 'control trend-step', disabled: !days[current + direction],
        'aria-label': direction < 0 ? (zh ? '前一天' : 'Previous day') : (zh ? '后一天' : 'Next day'),
        onClick: () => select(current + direction),
      }, h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: direction < 0 ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' })))

      const bar = (item, index) => {
        const missing = !byTokens && item.turns > 0 && !item.priced
        const height = value(item) ? `max(2px, ${100 * value(item) / ceiling}%)` : 0
        const last = index === length - 1
        const showDate = length === 7 || last || (index % 7 === 0 && index < length - 2)
        return h('div', {
          key: item.date.getTime(), className: `trend-day${index === current ? ' selected' : ''}`, 'aria-hidden': true,
          onPointerEnter: () => select(index), onClick: () => select(index),
        },
        missing ? h('span', { className: 'trend-missing' }) : h('span', { className: 'trend-bar', style: { height } }),
        showDate ? h('span', { className: 'trend-label' }, last ? (zh ? '今天' : 'Today') : shortDate(item.date)) : null)
      }

      return h(React.Fragment, null,
        h('div', { className: 'row trend-total' },
          h('span', null, zh ? `${length} 天合计 ` : `${length}-day total `, h('strong', null, byTokens ? number(tokens(total)) : displayCost(total, currency))),
          h('span', null, zh ? '日均 ' : 'Daily avg. ', byTokens ? number(Math.round(tokens(total) / length)) : displayCost(total, currency, length))),
        h('div', { className: 'trend-plot' },
          h('div', { className: 'trend-axis', 'aria-hidden': true },
            h('span', null, peak ? tick(ceiling) : ''), h('span', null, peak ? tick(ceiling / 2) : ''), h('span', null, '0')),
          h('div', {
            className: `trend-bars ${length === 30 ? 'month' : 'week'}`, role: 'slider', tabIndex: 0, onKeyDown,
            'aria-label': byTokens ? (zh ? '每日 Token' : 'Daily tokens') : (zh ? '每日模型费用' : 'Daily model cost'),
            'aria-valuemin': 1, 'aria-valuemax': length, 'aria-valuenow': current + 1,
            'aria-valuetext': `${day.date.toLocaleDateString(language)}, ${turns}, ${detail}`,
          }, days.map(bar),
          !byTokens && !total.priced ? h('span', { className: 'trend-note' }, zh ? '费用无法估算，可切换到 Token 查看用量' : 'No price data. Switch to Tokens for usage.') : null)),
        h('div', { className: 'row trend-detail', 'aria-live': 'polite', 'aria-atomic': true },
          h('div', { className: 'controls' }, step(-1), h('span', null, `${label} · ${turns}`), step(1)),
          h('span', null, detail)))
    }

    function DailyChart({ rows, zh, language, currency, status, scope }) {
      const [length, setLength] = useState(7)
      const [byTokens, setByTokens] = useState(false)
      const today = new Date().setHours(0, 0, 0, 0)
      const days = useMemo(() => dailyUsage(rows, today, length), [rows, today, length])
      if (!rows.length && status !== 'ready') return null
      const empty = !rows.length && scope === 'session'
        ? (zh ? '本会话暂无记录，可切换到「全部会话」查看用量。' : 'No turns here yet. Select All chats to see other usage.')
        : (zh ? `近 ${length} 天暂无记录` : `No activity in the last ${length} days`)
      const toggle = (text, pressed, onClick) => h('button', { type: 'button', className: 'control', 'aria-pressed': pressed, onClick }, text)
      return h('section', { 'aria-label': zh ? '每日用量' : 'Daily usage' },
        h('div', { className: 'row trend-tools' },
          h('div', { className: 'trend-switch', role: 'group', 'aria-label': zh ? '统计指标' : 'Metric' },
            toggle(zh ? '费用' : 'Cost', !byTokens, () => setByTokens(false)),
            toggle(zh ? 'Token' : 'Tokens', byTokens, () => setByTokens(true))),
          h('div', { className: 'trend-switch', role: 'group', 'aria-label': zh ? '统计周期' : 'Period' },
            toggle(zh ? '近 7 天' : '7 days', length === 7, () => setLength(7)),
            toggle(zh ? '近 30 天' : '30 days', length === 30, () => setLength(30)))),
        days.some(day => day.turns)
          ? h(DailyBars, { key: length, days, byTokens, zh, language, currency })
          : h('div', { className: 'trend-empty' }, empty))
    }

    function useHistory(enabled, completedAt, sessionId = null) {
      const [data, setData] = useState(null)
      const [status, setStatus] = useState('idle')
      const [revision, setRevision] = useState(0)
      useEffect(() => {
        if (!enabled) return
        const controller = new AbortController()
        setStatus('loading')
        const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''
        requestHost(`api/dsh-balance-meter/history${query}`, controller.signal).then(response => {
          if (!response.ok) throw new Error('history unavailable')
          return response.json()
        }).then(result => {
          if (!controller.signal.aborted) { setData(result); setStatus('ready') }
        }).catch(() => { if (!controller.signal.aborted) setStatus('error') })
        return () => controller.abort()
      }, [enabled, completedAt, revision, sessionId])
      return { data, status, reload: () => setRevision(value => value + 1) }
    }

    function HistoryPanel({ trigger, close, language, zh, currency, reading, loading, refresh, projection, local, completedAt }) {
      const panel = useRef(null)
      const [position, setPosition] = useState(null)
      const [scope, setScope] = useState('session')
      const [limit, setLimit] = useState(20)
      const all = useHistory(scope === 'all', completedAt)

      useLayoutEffect(() => {
        const place = () => {
          const rect = trigger.current?.getBoundingClientRect()
          if (!rect) return
          const width = Math.min(420, window.innerWidth - 24)
          const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2))
          const bottom = Math.max(12, window.innerHeight - rect.top + 8)
          setPosition({ left, '--meter-bottom': `${bottom}px` })
        }
        place()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
      }, [trigger])
      useEffect(() => {
        const outside = event => {
          if (!panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) close()
        }
        const key = event => { if (event.key === 'Escape') { close(); trigger.current?.focus() } }
        document.addEventListener('pointerdown', outside, true)
        document.addEventListener('keydown', key)
        return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key) }
      }, [close, trigger])

      const rows = useMemo(() => scope === 'all' ? all.data?.records ?? [] : Array.isArray(projection?.history) ? [...projection.history].reverse() : local.data?.records ?? [], [scope, all.data, local.data, projection?.history])
      const historyStatus = scope === 'all' ? all.status : Array.isArray(projection?.history) ? 'ready' : local.status
      const reload = scope === 'all' ? all.reload : local.reload
      const totals = useMemo(() => rows.reduce(addUsage, emptyUsage()), [rows])
      const wallet = reading?.wallets?.find(item => item.currency === currency)
      const number = value => value.toLocaleString(language)
      const button = (label, onClick, extra = {}) => h('button', { type: 'button', className: 'control', onClick, ...extra }, label)
      const changeScope = next => { setScope(next); setLimit(20) }
      const time = timestamp => new Date(timestamp).toLocaleString(language, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      return createPortal(h('div', {
        ref: panel, role: 'dialog', 'aria-label': zh ? '用量历史' : 'Usage history', className: 'dsh-balance-meter-panel',
        style: position ?? { visibility: 'hidden' },
      },
      h('div', { className: 'heading' }, h('span', null, zh ? '用量与余额' : 'Usage & balance'), button('×', () => { close(); trigger.current?.focus() }, { 'aria-label': zh ? '关闭' : 'Close' })),
      h('div', { className: 'row section' }, h('span', { className: 'subtle' }, zh ? '账户余额' : 'Account balance'),
        h('strong', null, wallet ? money(wallet.total, currency) : '—'), h('div', { className: 'controls' },
          button(loading ? (zh ? '刷新中…' : 'Refreshing…') : (zh ? '刷新' : 'Refresh'), () => refresh(true), { disabled: loading }),
          h('a', { className: 'control topup', href: 'https://platform.deepseek.com/top_up', target: '_blank', rel: 'noopener noreferrer' }, zh ? '去充值 ↗' : 'Top up ↗'))),
      h('div', { className: 'row subtle' }, h('span', null, reading?.source === 'account' ? (zh ? 'DeepSeek 登录账号' : 'DeepSeek account') : 'DeepSeek API'),
        h('span', null, reading?.updatedAt ? `${reading.status === 'stale' ? (zh ? '待刷新 · ' : 'Stale · ') : ''}${time(reading.updatedAt)}` : '—')),
      h('div', { className: 'section' }, h('div', { className: 'heading' }, h('span', null, zh ? '消费历史' : 'Usage history'), h('div', { className: 'controls', role: 'tablist', 'aria-label': zh ? '历史范围' : 'History scope' },
        button(zh ? '本会话' : 'This chat', () => changeScope('session'), { role: 'tab', 'aria-selected': scope === 'session' }),
        button(zh ? '全部会话' : 'All chats', () => changeScope('all'), { role: 'tab', 'aria-selected': scope === 'all' }))),
      h(DailyChart, { rows, zh, language, currency, status: historyStatus, scope }),
      historyStatus === 'loading' ? h('p', { className: 'subtle' }, zh ? '正在读取历史…' : 'Loading history…') : null,
      historyStatus === 'error' ? h('div', { className: 'row' }, h('span', null, zh ? '读取历史失败' : 'History unavailable'), button(zh ? '重试' : 'Retry', reload)) : null,
      scope === 'all' && all.data?.skipped > 0 ? h('p', { className: 'subtle' }, zh ? `有 ${all.data.skipped} 个会话暂无法读取` : `${all.data.skipped} sessions could not be read`) : null,
      rows.length > 0 ? h('div', { className: 'section summary' },
        h('span', { className: 'subtle' }, zh ? '累计模型费用' : 'All-time model cost'), h('strong', null, displayCost(totals, currency)),
        h('span', { className: 'subtle' }, zh ? '请求 Token' : 'Total tokens'), h('strong', null, number(tokens(totals))),
        h('span', { className: 'subtle' }, zh ? '未缓存输入' : 'Uncached input'), h('strong', null, number(totals.input)),
        h('span', { className: 'subtle' }, zh ? '缓存读取' : 'Cache read'), h('strong', null, number(totals.cache)),
        h('span', { className: 'subtle' }, zh ? '输出' : 'Output'), h('strong', null, number(totals.output))) : null,
      h('div', { className: 'history' }, rows.slice(0, limit).map(row => h('div', { className: 'entry', key: `${row.sessionId ?? 'current'}-${row.turn}-${row.endedAt}` },
        h('div', { className: 'row' }, h('span', { className: 'entry-title', title: row.title || undefined }, scope === 'all' ? `${row.title || (zh ? '未命名会话' : 'Untitled chat')} · ${zh ? `第 ${row.turn} 轮` : `Turn ${row.turn}`}` : zh ? `第 ${row.turn} 轮` : `Turn ${row.turn}`), h('span', { className: 'entry-cost' }, displayCost(row, currency))),
        h('div', { className: 'metadata subtle' }, h('span', null, time(row.endedAt)), h('span', null, `${number(tokens(row))} tok`))))),
      rows.length > limit ? button(zh ? `加载更多（${rows.length - limit}）` : `Show more (${rows.length - limit})`, () => setLimit(value => value + 20)) : null),
      h('div', { className: 'section subtle' }, zh ? '费用按已报告的 Token 和峰谷价格估算。* 含未计价请求。' : 'Costs are estimated from reported tokens and peak/off-peak rates. * Partial usage.')),
      document.body)
    }

    function Meter({ useProjection, sessionId, useSession, locale }) {
      const subscribeLocale = useCallback(listener => locale.subscribe(listener), [locale])
      const getLanguage = useCallback(() => locale.getSnapshot().active, [locale])
      const language = useSyncExternalStore(subscribeLocale, getLanguage)
      const zh = isChinese(language)
      const projection = useProjection('dshBalanceMeterTurn')
      const modelSelection = useProjection('modelSelection')
      const running = useSession(snapshot => snapshot.running)
      const source = sourceFor(modelSelection?.next?.provider ?? modelSelection?.lastUsed?.provider)
      // A session opened before the plugin was enabled may lack its client
      // projection. Share the host history between the dock and the panel.
      const local = useHistory(Boolean(sessionId) && !Array.isArray(projection?.history) && !running, running, sessionId)
      const completed = projection?.completed ?? local.data?.records?.[0]
      const balance = useBalance(source, sessionId, completed?.endedAt)
      const { reading, loading, refresh } = balance
      const wallets = reading?.wallets ?? []
      const wallet = wallets.find(item => item.currency === (zh ? 'CNY' : 'USD')) ?? wallets[0]
      const currency = wallet?.currency ?? (zh ? 'CNY' : 'USD')
      const turn = projection?.active ?? completed
      const cost = turn?.priced ? `≈${money(turn[currency], currency, true)}` : '—'
      const partial = Boolean(turn?.unpriced)
      const balanceLabel = wallet ? money(wallet.total, currency) : '—'
      const stale = reading?.status === 'stale'
      const trigger = useRef(null)
      const [open, setOpen] = useState(false)
      const close = useCallback(() => setOpen(false), [])
      useEffect(() => { setOpen(false) }, [sessionId])

      const details = [
        zh ? `本轮模型费用 ${cost}${partial ? '（部分请求未计价）' : ''}` : `Turn model cost ${cost}${partial ? ' (partial)' : ''}`,
        zh ? '基于当前会话报告的 Token 与峰谷定价估算。独立子会话和单独计费的 API 调用未计入。' : 'Estimated from reported tokens in this session; separate sub-sessions and separately billed APIs are excluded.',
        ...(wallets.map(item => `${item.currency} ${money(item.total, item.currency)}`)),
        reading?.source === 'account' ? (zh ? 'DeepSeek 登录账号' : 'DeepSeek signed-in account') : reading?.source === 'api' ? 'DeepSeek API' : '',
        reading?.updatedAt ? `${zh ? '更新于' : 'Updated'} ${new Date(reading.updatedAt).toLocaleTimeString(language)}` : '',
        stale ? (zh ? '余额暂时刷新失败，显示上次成功结果' : 'Refresh failed; showing the last successful balance') : '',
        reading?.status === 'unconfigured' ? (zh ? '请配置对应的 DeepSeek API Key 或登录账号' : 'Configure the corresponding DeepSeek API key or sign in') : '',
        reading?.status === 'unavailable' ? (zh ? '余额暂不可用' : 'Balance unavailable') : '',
        zh ? '点击查看历史记录' : 'Click to view usage history',
      ].filter(Boolean).join('\n')

      return h(React.Fragment, null, h('button', {
        ref: trigger,
        type: 'button', className: 'dsh-balance-meter-pill', title: details,
        'data-balance-meter': '', 'data-stale': stale ? '' : undefined,
        'aria-label': `${zh ? '本轮' : 'Turn'} ${cost}, ${zh ? '余额' : 'Balance'} ${balanceLabel}${partial ? zh ? '，部分计价' : ', partial' : ''}${stale ? zh ? '，待刷新' : ', stale' : ''}`,
        'aria-busy': loading, 'aria-expanded': open, 'aria-haspopup': 'dialog', onClick: () => setOpen(value => !value),
      },
      h('span', { className: 'cost' }, h('span', { className: 'label' }, zh ? '本轮 ' : 'Turn '), cost, partial ? '*' : ''),
      h('span', { className: 'separator', 'aria-hidden': true }, '·'),
      h('span', { className: 'balance' }, h('span', { className: 'label' }, zh ? '余额 ' : 'Balance '), balanceLabel, stale ? '*' : ''),
      running && !turn?.priced ? h('span', { 'aria-hidden': true }, '…') : null),
      open ? h(HistoryPanel, { trigger, close, language, zh, currency, reading, loading, refresh, projection, local, completedAt: completed?.endedAt }) : null)
    }

    function apply(ctx) {
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = css
        document.head.appendChild(style)
        return () => style.remove()
      })
      ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
        name: 'conversation.composer.dock', id: 'balance-meter', order: 2,
      }, props => h(Meter, { ...props, key: props.sessionId, locale: ctx.locale })))
    }

    return { name: 'balance-meter-client', inject: ['slots', 'locale'], apply }
  },
})
