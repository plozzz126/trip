// Праздники Nager.Date: запрос на каждый год поездки, кеш 24 часа.
import { DAY, cached } from './cache.js'
import { getJson } from './http.js'

const loadYear = (cca2, year) =>
  cached(`holidays:${cca2}:${year}`, DAY, () => getJson(`https://date.nager.at/api/v3/PublicHolidays/${year}/${cca2}`, 'Праздники'))

/** data: список праздников или null, если страны нет в Nager.Date (404 или пустой ответ 204). */
export async function loadHolidays(country, dates) {
  const years = [...new Set(dates.map((d) => d.slice(0, 4)))]
  const parts = await Promise.all(years.map((year) => loadYear(country.cca2, year)))
  const known = parts.filter((p) => Array.isArray(p.data))
  return {
    data: known.length ? known.flatMap((p) => p.data) : null,
    savedAt: Math.min(...parts.map((p) => p.savedAt)),
    stale: parts.some((p) => p.stale),
  }
}
