import { createHash } from 'node:crypto'

const balanceUrl = 'https://api.deepseek.com/user/balance'
const supportedCurrencies = new Set(['CNY', 'USD'])

function amount(value) {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') return null
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

function apiWallets(data) {
  const wallets = []
  for (const item of data?.balance_infos ?? []) {
    const total = amount(item.total_balance)
    if (!supportedCurrencies.has(item.currency) || total === null) continue
    wallets.push({
      currency: item.currency,
      total,
      granted: amount(item.granted_balance),
      toppedUp: amount(item.topped_up_balance),
    })
  }
  return wallets
}

function accountWallets(data) {
  const wallets = new Map()
  for (const [kind, items] of [['toppedUp', data.value], ['granted', data.bonusWallets]]) {
    for (const item of items ?? []) {
      const value = amount(item.balance)
      if (!supportedCurrencies.has(item.currency) || value === null) continue
      const wallet = wallets.get(item.currency) ?? { currency: item.currency, total: 0, toppedUp: 0, granted: 0 }
      wallet[kind] += value
      wallet.total += value
      wallets.set(item.currency, wallet)
    }
  }
  return Array.from(wallets.values())
}

async function readApiBalance(key, fetcher) {
  const response = await fetcher(balanceUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
    redirect: 'error',
  })
  if (response.status === 401 || response.status === 403) return { status: 'unavailable', reason: 'unauthorized' }
  if (!response.ok) throw new Error('balance request failed')
  const data = await response.json()
  const wallets = apiWallets(data)
  if (wallets.length === 0) throw new Error('balance response has no wallets')
  return { status: 'ready', wallets, available: typeof data.is_available === 'boolean' ? data.is_available : null }
}

async function readAccountBalance(account) {
  const data = await account.getBalance({
    version: process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || '0.3.0-rc.5',
    locale: 'zh-CN',
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  })
  if (data === null) return { status: 'unconfigured', reason: 'signed-out' }
  if (data.status !== 'ready') throw new Error('account balance request failed')
  const wallets = accountWallets(data)
  if (wallets.length === 0) throw new Error('account response has no wallets')
  return { status: 'ready', wallets, available: null }
}

// A source change retires that source's in-flight response and cached wallet.
// The secret is resolved per call and never leaves the Host.
export class BalanceReader {
  constructor(ctx, fetcher = fetch) {
    this.ctx = ctx
    this.fetcher = fetcher
    this.entries = new Map()
    this.accountGeneration = 0
  }

  invalidate(source) {
    this.entries.delete(source)
    if (source === 'account') this.accountGeneration++
  }

  async read(source, force = false) {
    try {
      let credential
      if (source !== 'account') credential = await this.ctx.credentials.resolve('DEEPSEEK_API_KEY')
      if (source === 'auto') source = credential?.value ? 'api' : 'account'
      if (source === 'api') {
        if (!credential?.value) {
          this.invalidate('api')
          return { status: 'unconfigured', source, reason: 'no-key' }
        }
        const identity = createHash('sha256').update(credential.value).digest('hex')
        return await this.query(source, identity, force, () => readApiBalance(credential.value, this.fetcher))
      }
      const account = this.ctx.get('deepseekAccount')
      if (!account || (await account.getState()).status !== 'credential-stored') {
        this.invalidate('account')
        return { status: 'unconfigured', source: 'account', reason: 'signed-out' }
      }
      return await this.query('account', String(this.accountGeneration), force, () => readAccountBalance(account))
    } catch {
      return { status: 'unavailable', source, reason: 'request-failed' }
    }
  }

  async query(source, identity, force, load) {
    let entry = this.entries.get(source)
    if (!entry || entry.identity !== identity) {
      entry = { identity, reading: null, inFlight: null, attemptedAt: 0 }
      this.entries.set(source, entry)
    }
    if (entry.inFlight) return entry.inFlight
    const age = Date.now() - entry.attemptedAt
    if (entry.reading && age < (force ? 2000 : 30_000)) return entry.reading

    entry.attemptedAt = Date.now()
    entry.inFlight = (async () => {
      let result
      try {
        const reading = await load()
        result = { ...reading, source, ...(reading.status === 'ready' ? { updatedAt: Date.now() } : {}) }
      } catch {
        result = entry.reading?.wallets
          ? { ...entry.reading, status: 'stale', reason: 'request-failed' }
          : { status: 'unavailable', source, reason: 'request-failed' }
      }
      if (this.entries.get(source) !== entry) return { status: 'unavailable', source, reason: 'credential-changed' }
      entry.reading = result
      return result
    })().finally(() => { entry.inFlight = null })
    return await entry.inFlight
  }
}
