import { MAX_TRIP_DAYS, tripDates } from './trip.js'

/** Текст ошибки для дат из формы или null, если всё в порядке. Проверка — через tripDates. */
export function datesError(start, end, today) {
  if (!tripDates(start, start)) return 'Укажите дату начала.'
  if (!tripDates(end, end)) return 'Укажите дату конца.'
  if (start < today) return 'Дата начала уже прошла.'
  const dates = tripDates(start, end)
  if (dates === null) return `Поездка длиннее ${MAX_TRIP_DAYS} дней. Выберите даты поближе.`
  if (dates.length === 0) return 'Конец поездки раньше начала.'
  return null
}
