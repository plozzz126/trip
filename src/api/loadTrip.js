// Всё для страницы поездки. Независимые запросы стартуют одновременно, зависимые — цепочкой внутри своего блока.
import { loadHolidays } from './holidays.js'
import { loadWeather } from './meteo.js'
import { loadRates } from './rates.js'
import { loadWiki } from './wiki.js'

const LOADERS = {
  weather: loadWeather, // столица → координаты → прогноз и архив
  holidays: loadHolidays,
  rates: loadRates,
  wiki: loadWiki,
}

export const BLOCKS = Object.keys(LOADERS)

/** Сегодня по UTC: по этой же дате Open-Meteo считает допустимый диапазон прогноза. */
export const todayUTC = () => new Date().toISOString().slice(0, 10)

/** Один блок: { status: 'ok', data, savedAt, stale } или { status: 'error', message, canRetry }. Никогда не бросает. */
export async function loadBlock(name, country, dates, today = todayUTC()) {
  try {
    return { status: 'ok', ...(await LOADERS[name](country, dates, today)) }
  } catch (err) {
    // 404 — данных просто нет: повторный запрос ничего не изменит
    return { status: 'error', message: err.message, canRetry: err.status !== 404 }
  }
}

/** Все блоки поездки. onBlock(name, block) вызывается сразу, как только блок готов, — медленный не держит остальных. */
export async function loadTrip(country, dates, { names = BLOCKS, onBlock, today } = {}) {
  const settled = await Promise.allSettled(
    names.map(async (name) => {
      const block = await loadBlock(name, country, dates, today)
      onBlock?.(name, block)
      return block
    }),
  )
  return Object.fromEntries(names.map((name, i) => [name, settled[i].value]))
}
