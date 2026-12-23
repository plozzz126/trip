// Сравнение поездок (задача варианта 1) и рейтинг направлений. Чистые функции.
import { currencyOf, holidaysInTrip, tripBudget } from './trip.js'
import { weekendScore } from './weekend.js'

export const DEFAULT_WEIGHTS = { weather: 50, budget: 30, holidays: 20 }

/**
 * Итоги поездки по загруженным блокам: { days, scoredDays, score, tmax, holidays, code, totalLocal, totalKzt }.
 * Чего нет (ошибка, нет прогноза, курса или страны в Nager.Date) — то null, а не ноль.
 */
export function summarizeTrip({ country, dates, daily, blocks, profile }) {
  const forecast = blocks.weather?.data?.days ?? []
  const holidays = blocks.holidays?.data
  const code = currencyOf(country)
  const budget = tripBudget({ dailyLocal: daily, days: dates.length, code, rates: blocks.rates?.data?.rates })
  return {
    days: dates.length,
    scoredDays: forecast.length,
    score: forecast.length ? weekendScore(forecast, profile) : null,
    tmax: forecast.length ? Math.round(forecast.reduce((sum, d) => sum + d.tmax, 0) / forecast.length) : null,
    holidays: Array.isArray(holidays) ? holidaysInTrip(holidays, dates).length : null,
    code,
    totalLocal: budget?.totalLocal ?? null,
    totalKzt: budget?.totalKzt ?? null,
  }
}

const ROWS = [
  { key: 'days', label: 'Дней' },
  { key: 'score', label: 'Оценка погоды', best: Math.max },
  { key: 'tmax', label: 'Средняя t° днём' },
  { key: 'holidays', label: 'Праздничных дней', best: Math.min },
  { key: 'totalKzt', label: 'Бюджет, ₸', best: Math.min },
]

/** Две поездки рядом: [{ key, label, a, b, better: 'a' | 'b' | null }]. Нет данных или поровну — лучшей нет. */
export function compareTrips(a, b) {
  return ROWS.map(({ key, label, best }) => {
    const known = a[key] !== null && b[key] !== null
    const better = best && known && a[key] !== b[key] ? (best(a[key], b[key]) === a[key] ? 'a' : 'b') : null
    return { key, label, a: a[key], b: b[key], better }
  })
}

/**
 * Рейтинг направлений на одни даты: [{ id, parts: { weather, budget, holidays }, total }] по убыванию total.
 * Каждая часть 0–100: погода — dayScore; бюджет — самый дешёвый 100, вдвое дороже 50; праздники — доля обычных дней.
 * Части без данных не учитываются, их вес делится между остальными. Нечего считать → total null, такие в конце.
 */
export function rankDestinations(items, weights = DEFAULT_WEIGHTS) {
  const budgets = items.map((i) => i.totalKzt).filter((v) => v !== null)
  const cheapest = Math.min(...budgets)
  return items
    .map(({ id, days, score, holidays, totalKzt }) => {
      const parts = {
        weather: score,
        budget: totalKzt === null ? null : totalKzt === 0 ? 100 : Math.round((cheapest / totalKzt) * 100),
        holidays: holidays === null ? null : Math.round((1 - holidays / days) * 100),
      }
      const used = Object.keys(parts).filter((k) => parts[k] !== null && weights[k] > 0)
      const sum = used.reduce((s, k) => s + weights[k], 0)
      const total = sum ? Math.round(used.reduce((s, k) => s + parts[k] * weights[k], 0) / sum) : null
      return { id, parts, total }
    })
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1))
}
