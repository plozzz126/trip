const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayYear = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' })
const moment = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export const formatNumber = (v) => number.format(v)
export const formatDay = (iso) => day.format(new Date(iso))
export const formatWeekday = (iso) => weekday.format(new Date(iso))
export const formatRange = (start, end) =>
  start === end ? dayYear.format(new Date(start)) : dayYear.formatRange(new Date(start), new Date(end))
export const formatMoment = (ms) => moment.format(ms)

/** Название праздника без служебной пометки Nager.Date. */
export const holidayName = (name) => name.replace(/\s*\(Tentative Date\)/i, '')
export const isTentative = (name) => /tentative/i.test(name)
