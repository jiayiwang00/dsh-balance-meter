// Official API prices per million tokens, expressed in each billing currency.
// https://api-docs.deepseek.com/zh-cn/quick_start/pricing/
// https://api-docs.deepseek.com/quick_start/pricing/
const peakPrices = {
  flash: { CNY: [2, 0.04, 8], USD: [0.3, 0.006, 1.2] },
  pro: { CNY: [9, 0.30, 27], USD: [1.32, 0.044, 3.96] },
}

const flashIds = new Set(['deepseek-flash', 'deepseek-v4-flash', 'deepseek-v4-flash-vision-exp'])
const officialProviders = new Set(['deepseek-official', 'deepseek-account'])

// Off-peak weekends and published Chinese public holiday periods. Adjusted
// working weekends are still off-peak under DeepSeek's published rule.
const holidays = [
  ['2026-09-25', '2026-09-27'], ['2026-10-01', '2026-10-07'],
  ['2027-01-01', '2027-01-03'], ['2027-02-05', '2027-02-13'],
  ['2027-04-03', '2027-04-05'], ['2027-05-01', '2027-05-05'],
  ['2027-06-09', '2027-06-09'], ['2027-09-15', '2027-09-15'],
  ['2027-10-01', '2027-10-07'],
]

export function isPeakTime(timestamp) {
  const beijing = new Date(timestamp + 8 * 60 * 60 * 1000)
  const day = beijing.getUTCDay()
  const date = beijing.toISOString().slice(0, 10)
  if (day === 0 || day === 6 || holidays.some(([start, end]) => start <= date && date <= end)) return false
  const hour = beijing.getUTCHours()
  return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18)
}

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0
}

export function estimateRequest({ provider, model, usage, timestamp }) {
  if (!officialProviders.has(provider) || !usage || !Number.isFinite(timestamp)) return null
  const family = flashIds.has(model) ? 'flash' : model === 'deepseek-v4-pro' ? 'pro' : null
  // The table uses the September 10, 2026 Flash rates and the August 17 Pro
  // rates; older requests require their own historical price schedules.
  const earliest = Date.parse(family === 'flash' ? '2026-09-10T12:00:00+08:00' : '2026-08-23T00:00:00+08:00')
  if (!family || timestamp < earliest || timestamp >= Date.parse('2028-01-01T00:00:00+08:00')) return null

  const { inputTokens, outputTokens, cacheReadTokens = 0, cacheWriteTokens = 0, totalTokens } = usage
  if (![inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens].every(validCount)) return null
  const uncached = inputTokens + cacheWriteTokens
  if (totalTokens !== undefined && totalTokens !== uncached + cacheReadTokens + outputTokens) return null

  const factor = isPeakTime(timestamp) ? 1 : 0.5
  const prices = peakPrices[family]
  const cost = currency => {
    const [inputPrice, hitPrice, outputPrice] = prices[currency]
    return (uncached * inputPrice + cacheReadTokens * hitPrice + outputTokens * outputPrice) * factor / 1e6
  }
  return { CNY: cost('CNY'), USD: cost('USD') }
}
