// «Так было год назад»: какие прошлые даты смотреть для дней, на которые прогноза ещё нет.
import { addDays } from './trip.js'

export const ARCHIVE_LAG_DAYS = 7 // архив Open-Meteo отстаёт от сегодня на несколько дней

/** Та же дата years лет назад; 29 февраля в обычном году → 28 февраля. */
export function yearsAgo(date, years) {
  const year = String(Number(date.slice(0, 4)) - years).padStart(4, '0')
  const same = year + date.slice(4)
  const isLeap = new Date(Date.UTC(Number(year), 1, 29)).getUTCMonth() === 1
  return date.endsWith('-02-29') && !isLeap ? `${year}-02-28` : same
}

/** На сколько лет назад отступить, чтобы все даты уже были в архиве. Для близкой поездки — 1. */
export function archiveYears(dates, today) {
  const limit = addDays(today, -ARCHIVE_LAG_DAYS)
  let years = 1
  while (yearsAgo(dates[dates.length - 1], years) > limit) years++
  return years
}
