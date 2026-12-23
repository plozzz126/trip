// Open-Meteo: столица → координаты → прогноз, а для дальних дней — температура прошлых лет.
import { archiveYears, yearsAgo } from '../lib/history.js'
import { pickCapital, splitByForecast } from '../lib/trip.js'
import { buildForecastUrl, normalizeResponse, toDays } from '../lib/weekend.js'
import { DAY, MINUTE, cached } from './cache.js'
import { ApiError, getJson } from './http.js'

const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive'

function loadCapital(country) {
  const name = country.capital?.[0]
  if (!name) throw new ApiError('В наборе стран не указана столица, поэтому погоду показать нельзя.', 404)
  return cached(`capital:${country.cca3}`, 30 * DAY, async () => {
    const json = await getJson(`${GEO_URL}?name=${encodeURIComponent(name)}&count=10`, 'Геокодинг')
    const capital = pickCapital(json?.results, country.cca2)
    if (!capital) throw new ApiError(`Геокодинг не нашёл столицу «${name}», поэтому погоду показать нельзя.`, 404)
    return capital
  })
}

// Ключ кеша — поездка, а не адрес запроса: так прогноз находится и без интернета на следующий день
const loadForecast = (key, capital, dates) =>
  cached(`forecast:${key}`, 30 * MINUTE, async () => {
    const url = buildForecastUrl([capital], dates[0], dates.at(-1), 'auto')
    const [location] = normalizeResponse(await getJson(url, 'Прогноз погоды'))
    // на последний день прогноза температура бывает null — такой день оценивать нельзя
    return toDays(location, dates).filter((d) => d.tmax !== null)
  })

const loadArchive = (key, capital, dates, today) =>
  cached(`archive:${key}`, DAY, async () => {
    const years = archiveYears(dates, today)
    const url =
      `${ARCHIVE_URL}?latitude=${capital.lat}&longitude=${capital.lon}&daily=temperature_2m_max&timezone=auto` +
      `&start_date=${yearsAgo(dates[0], years)}&end_date=${yearsAgo(dates.at(-1), years)}`
    const daily = (await getJson(url, 'Архив погоды'))?.daily
    const temps = {}
    for (const date of dates) temps[date] = daily?.temperature_2m_max?.[daily.time.indexOf(yearsAgo(date, years))] ?? null
    return { years, temps }
  })

/** data: { capital, days, archive, archiveError }. Ошибка архива не мешает показать прогноз. */
export async function loadWeather(country, dates, today) {
  const capital = await loadCapital(country)
  const { forecast, beyond } = splitByForecast(dates, today)
  const key = `${country.cca3}:${dates[0]}:${dates.at(-1)}`
  const [days, archive] = await Promise.allSettled([
    forecast.length ? loadForecast(key, capital.data, forecast) : null,
    beyond.length ? loadArchive(key, capital.data, beyond, today) : null,
  ])
  if (days.status === 'rejected') throw days.reason
  const main = days.value ?? archive.value ?? capital
  return {
    data: {
      capital: capital.data,
      days: days.value?.data ?? [],
      archive: archive.value?.data ?? null,
      archiveError: archive.reason?.message ?? null,
    },
    savedAt: main.savedAt,
    stale: Boolean(days.value?.stale || archive.value?.stale),
  }
}
