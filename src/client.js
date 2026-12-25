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
        max-height: min(560px, calc(100dvh - 80px)); overflow: auto;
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

    function summarize(rows) {
      return rows.reduce((sum, row) => ({
        CNY: sum.CNY + row.CNY, USD: sum.USD + row.USD,
        input: sum.input + row.input, cache: sum.cache + row.cache, output: sum.output + row.output,
        priced: sum.priced + row.priced, unpriced: sum.unpriced + row.unpriced,
      }), { CNY: 0, USD: 0, input: 0, cache: 0, output: 0, priced: 0, unpriced: 0 })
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
          setPosition({ left, bottom: Math.max(12, window.innerHeight - rect.top + 8) })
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
      const totals = useMemo(() => summarize(rows), [rows])
      const wallet = reading?.wallets?.find(item => item.currency === currency)
      const number = value => value.toLocaleString(language)
      const displayCost = row => row.priced ? `≈${money(row[currency], currency, true)}${row.unpriced ? '*' : ''}` : '—'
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
      h('div', { className: 'summary' },
        h('span', { className: 'subtle' }, zh ? '累计模型费用' : 'Estimated model cost'), h('strong', null, displayCost(totals)),
        h('span', { className: 'subtle' }, zh ? '请求 Token' : 'Total tokens'), h('strong', null, number(totals.input + totals.cache + totals.output)),
        h('span', { className: 'subtle' }, zh ? '未缓存输入' : 'Uncached input'), h('strong', null, number(totals.input)),
        h('span', { className: 'subtle' }, zh ? '缓存读取' : 'Cache read'), h('strong', null, number(totals.cache)),
        h('span', { className: 'subtle' }, zh ? '输出' : 'Output'), h('strong', null, number(totals.output))),
      historyStatus === 'loading' ? h('p', { className: 'subtle' }, zh ? '正在读取历史…' : 'Loading history…') : null,
      historyStatus === 'error' ? h('div', { className: 'row' }, h('span', null, zh ? '读取历史失败' : 'History unavailable'), button(zh ? '重试' : 'Retry', reload)) : null,
      scope === 'all' && all.data?.skipped > 0 ? h('p', { className: 'subtle' }, zh ? `有 ${all.data.skipped} 个会话暂无法读取` : `${all.data.skipped} sessions could not be read`) : null,
      rows.length === 0 && historyStatus === 'ready' ? h('p', { className: 'subtle' }, zh ? '暂无已完成的对话记录' : 'No completed turns yet') : null,
      h('div', { className: 'history' }, rows.slice(0, limit).map(row => h('div', { className: 'entry', key: `${row.sessionId ?? 'current'}-${row.turn}-${row.endedAt}` },
        h('div', { className: 'row' }, h('span', { className: 'entry-title', title: row.title || undefined }, scope === 'all' ? `${row.title || (zh ? '未命名会话' : 'Untitled chat')} · ${zh ? `第 ${row.turn} 轮` : `Turn ${row.turn}`}` : zh ? `第 ${row.turn} 轮` : `Turn ${row.turn}`), h('span', { className: 'entry-cost' }, displayCost(row))),
        h('div', { className: 'metadata subtle' }, h('span', null, time(row.endedAt)), h('span', null, `${number(row.input + row.cache + row.output)} tok`))))),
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
