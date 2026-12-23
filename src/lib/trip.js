// Контракт МП11 «Планировщик поездки». Только чистые функции: без fetch, state и JSX.
// Даты — строки «ГГГГ-ММ-ДД», расчёт в UTC. Курсы — «код строчными → сколько стоит 1 ₸».

// ---------- правила (на защите меняются здесь и в тестах) ----------
export const MAX_TRIP_DAYS = 30
export const MAX_TRIPS = 10
export const FORECAST_DAYS = 15 // прогноз есть на сегодня + 15 дней

const DAY_MS = 86_400_000
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const round2 = (v) => Math.round(v * 100) / 100
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const isoUTC = (ms) => new Date(ms).toISOString().slice(0, 10)

/** «ГГГГ-ММ-ДД» → миллисекунды UTC; неверный формат или несуществующий день → null. */
function parseISO(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const ms = Date.parse(`${date}T00:00:00Z`)
  // 30 февраля Date молча превращает в 2 марта — сверяем с исходной строкой
  return Number.isNaN(ms) || isoUTC(ms) !== date ? null : ms
}

/** Дата через n дней. */
export function addDays(date, n) {
  return isoUTC(parseISO(date) + n * DAY_MS)
}

/** Все даты поездки включительно. Конец раньше начала → []; неверная дата или больше 30 дней → null. */
export function tripDates(start, end) {
  const from = parseISO(start)
  const to = parseISO(end)
  if (from === null || to === null) return null
  if (to < from) return []
  const count = (to - from) / DAY_MS + 1
  if (count > MAX_TRIP_DAYS) return null
  return Array.from({ length: count }, (_, i) => isoUTC(from + i * DAY_MS))
}

/** Валюта страны: своя (код начинается с cca2), иначе первая по алфавиту, иначе null. */
export function currencyOf(country) {
  const codes = Object.keys(country?.currencies ?? {})
    .map((code) => code.toUpperCase())
    .sort(byText)
  return codes.find((code) => code.startsWith(country.cca2)) ?? codes[0] ?? null
}

/** Сумма в тенге: курс — «сколько стоит 1 ₸», поэтому делим. Нет курса или кода → null. */
export function toKzt(amount, code, rates) {
  if (!isNum(amount) || typeof code !== 'string') return null
  if (code.toUpperCase() === 'KZT') return amount
  const rate = rates?.[code.toLowerCase()]
  return isNum(rate) && rate > 0 ? round2(amount / rate) : null
}

/** Бюджет поездки в местной валюте и в тенге. Неверные данные или нет курса → null. */
export function tripBudget({ dailyLocal, days, code, rates, extraKzt = 0 }) {
  if (!isNum(dailyLocal) || dailyLocal < 0) return null
  if (!Number.isInteger(days) || days < 0) return null
  if (!isNum(extraKzt) || extraKzt < 0) return null
  const totalLocal = round2(dailyLocal * days)
  const kzt = toKzt(totalLocal, code, rates)
  return kzt === null ? null : { totalLocal, totalKzt: round2(kzt + extraKzt) }
}

/** Столица из ответа геокодинга: PPLC нужной страны, иначе первое место этой страны, иначе null. */
export function pickCapital(results, cca2) {
  if (!Array.isArray(results)) return null
  const same = results.filter((r) => r?.country_code === cca2)
  const place = same.find((r) => r.feature_code === 'PPLC') ?? same[0]
  return place ? { name: place.name, lat: place.latitude, lon: place.longitude } : null
}

/** Праздники { date, name } на даты поездки: по дате, при повторе даты остаётся первая запись. */
export function holidaysInTrip(holidays, dates) {
  if (!Array.isArray(holidays) || !Array.isArray(dates)) return []
  const wanted = new Set(dates)
  const byDate = new Map()
  for (const h of holidays) {
    if (wanted.has(h?.date) && !byDate.has(h.date)) byDate.set(h.date, { date: h.date, name: h.name })
  }
  return [...byDate.values()].sort((a, b) => byText(a.date, b.date))
}

/** Дни с прогнозом (сегодня … сегодня + 15) и дни позже. Прошедшие дни не попадают никуда. */
export function splitByForecast(dates, today) {
  const list = Array.isArray(dates) ? dates : []
  const last = addDays(today, FORECAST_DAYS)
  return {
    forecast: list.filter((d) => d >= today && d <= last),
    beyond: list.filter((d) => d > last),
  }
}

/** Русское склонение: 1 граница, 2 границы, 5 границ, 11 границ, 21 граница. */
export function pluralRu(n, [one, few, many]) {
  const abs = Math.abs(n)
  if (!Number.isInteger(abs)) return few // «2,5 границы»
  const tens = abs % 100
  const units = abs % 10
  if (tens >= 11 && tens <= 14) return many
  if (units === 1) return one
  return units >= 2 && units <= 4 ? few : many
}

/** Подпись к маршруту по результату shortestPath из МП7. */
export function routeLabel(path) {
  if (!path?.length) return 'Только самолётом'
  if (path.length === 1) return 'Вы уже здесь'
  const n = path.length - 1
  return `По суше: ${n} ${pluralRu(n, ['граница', 'границы', 'границ'])}`
}

// ---------- сохранённые поездки ----------
export const initialTrips = Object.freeze({ trips: Object.freeze([]) })

/** Поездки меняются только через действия. Игнор — тот же объект, state не изменяется. */
export function tripsReducer(state, action) {
  switch (action?.type) {
    case 'ADD': {
      const { trip } = action
      if (!trip || !tripDates(trip.start, trip.end)?.length) return state
      if (state.trips.length >= MAX_TRIPS) return state
      if (state.trips.some((t) => t.id === trip.id || (t.country === trip.country && t.start === trip.start))) return state
      return { ...state, trips: [...state.trips, trip].sort((a, b) => byText(a.start, b.start)) }
    }
    case 'REMOVE': {
      const trips = state.trips.filter((t) => t.id !== action.id)
      return trips.length === state.trips.length ? state : { ...state, trips }
    }
    case 'SET_DAILY': {
      const { id, daily } = action
      if (!isNum(daily) || daily < 0 || !state.trips.some((t) => t.id === id)) return state
      return { ...state, trips: state.trips.map((t) => (t.id === id ? { ...t, daily } : t)) }
    }
    default:
      return state
  }
}

// ---------- поездка в адресе ----------
export function encodeTrip({ country, start, end, daily }) {
  return `?${new URLSearchParams({ c: country, s: start, e: end, d: daily ?? 0 })}`
}

/** Адрес → { country, start, end, daily }. Неверная страна или даты → null, неверная сумма → 0. */
export function decodeTrip(search) {
  const q = new URLSearchParams(search ?? '')
  const country = q.get('c') ?? ''
  const start = q.get('s')
  const end = q.get('e')
  if (!/^[A-Z]{3}$/.test(country) || !tripDates(start, end)?.length) return null
  const daily = Number(q.get('d'))
  return { country, start, end, daily: isNum(daily) && daily >= 0 ? daily : 0 }
}
