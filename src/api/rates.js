// Курсы к тенге: { date, kzt: { try, usd, … } } — сколько стоит 1 ₸. Кеш 24 часа.
import { DAY, cached } from './cache.js'
import { ApiError, getJson } from './http.js'

const URL_RATES = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/kzt.json'

export function loadRates() {
  return cached('rates', DAY, async () => {
    const json = await getJson(URL_RATES, 'Курсы валют')
    if (!json?.kzt) throw new ApiError('Курсы валют: в ответе нет курсов.', 404)
    return { date: json.date, rates: json.kzt }
  })
}
