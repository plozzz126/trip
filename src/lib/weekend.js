// Контракт МП8 «Куда поехать на выходные». Только чистые функции: без fetch, state и JSX.
// День — объект { date, tmax, rainProb, sunSec, windMax }.
import { HOME_PLACE } from '../config.js'

// ---------- правила (на защите меняются здесь и в тестах) ----------
export const PROFILES = {
  city: { min: 18, max: 26 },
  mountains: { min: 12, max: 22 },
  beach: { min: 26, max: 34 },
}
export const TEMP_POINTS = 40 // температура внутри диапазона
export const TEMP_PENALTY = 4 // минус за каждый градус вне диапазона
export const RAIN_POINTS = 30
export const SUN_POINTS_PER_HOUR = 2
export const SUN_POINTS = 20 // потолок за солнце
export const WIND_POINTS = 10
export const WIND_CALM = 20 // км/ч: не больше — полные баллы
export const WIND_STORM = 50 // км/ч: не меньше — 0 баллов
export const FAR_KM = 500
export const GO_SCORE = 75
export const OK_SCORE = 50
export const MAX_PLACES = 10

export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
export const DAILY_VARS = 'temperature_2m_max,precipitation_probability_max,sunshine_duration,wind_speed_10m_max'
export const TIMEZONE = 'Asia/Almaty'

// веса частей формулы по умолчанию = максимальные баллы из таблицы контракта
export const DEFAULT_WEIGHTS = { temp: TEMP_POINTS, rain: RAIN_POINTS, sun: SUN_POINTS, wind: WIND_POINTS }

const DAY_MS = 86_400_000
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const isoUTC = (ms) => new Date(ms).toISOString().slice(0, 10)

function parseISO(dateISO) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateISO))
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(ms) ? null : ms
}

/** Ближайшие выходные. Считается в UTC, поэтому часовой пояс компьютера не влияет. */
export function nextWeekend(todayISO) {
  const today = parseISO(todayISO)
  if (today === null) return []
  const dow = new Date(today).getUTCDay() // 0 — воскресенье, 6 — суббота
  if (dow === 0) return [isoUTC(today)]
  const saturday = today + (6 - dow) * DAY_MS
  return [isoUTC(saturday), isoUTC(saturday + DAY_MS)]
}

/**
 * Один адрес прогноза на все места: координаты через запятую в порядке мест.
 * timezone — для МП11: сутки столицы считаются по её времени ('auto'), по умолчанию всё как в МП8.
 */
export function buildForecastUrl(places, startISO, endISO, timezone = TIMEZONE) {
  if (!Array.isArray(places) || places.length === 0) return null
  const latitude = places.map((p) => p.lat).join(',')
  const longitude = places.map((p) => p.lon).join(',')
  return (
    `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&daily=${DAILY_VARS}&timezone=${timezone}&start_date=${startISO}&end_date=${endISO}`
  )
}

/** Ответ для одного места — объект, для нескольких — массив. Приводим к массиву. */
export function normalizeResponse(json) {
  if (Array.isArray(json)) return json
  if (json !== null && typeof json === 'object') return [json]
  return []
}

/** Дни из location.daily для дат из dates (в порядке dates). Нет даты — пропуск, нет значения — null. */
export function toDays(location, dates) {
  const daily = location?.daily
  if (!daily || !Array.isArray(daily.time) || !Array.isArray(dates)) return []
  const pick = (name, i) => (isNum(daily[name]?.[i]) ? daily[name][i] : null)
  const days = []
  for (const date of dates) {
    const i = daily.time.indexOf(date)
    if (i < 0) continue
    days.push({
      date,
      tmax: pick('temperature_2m_max', i),
      rainProb: pick('precipitation_probability_max', i),
      sunSec: pick('sunshine_duration', i),
      windMax: pick('wind_speed_10m_max', i),
    })
  }
  return days
}

/**
 * Профиль: строка ('city' | 'mountains' | 'beach') или свой профиль { min, max, weights }.
 * Возвращает { min, max, weights } или null, если диапазон неизвестен.
 */
export function resolveProfile(profile) {
  if (typeof profile === 'string') return PROFILES[profile] ? { ...PROFILES[profile], weights: DEFAULT_WEIGHTS } : null
  if (profile && isNum(profile.min) && isNum(profile.max)) return { min: profile.min, max: profile.max, weights: { ...DEFAULT_WEIGHTS, ...profile.weights } }
  return null
}

/**
 * Баллы каждой части формулы (без округления). Отсутствующее значение даёт 0 в своей части.
 * Части считаются буквально по таблице контракта, а свой профиль только масштабирует их весом:
 * при весах по умолчанию множитель равен ровно 1 и результат совпадает с контрактом до бита.
 */
export function scoreParts(day, profile) {
  const p = resolveProfile(profile)
  const w = p?.weights ?? DEFAULT_WEIGHTS
  const parts = { temp: 0, rain: 0, sun: 0, wind: 0 }
  if (!day) return parts

  if (p && isNum(day.tmax)) {
    const outside = day.tmax < p.min ? p.min - day.tmax : day.tmax > p.max ? day.tmax - p.max : 0
    parts.temp = Math.max(0, TEMP_POINTS - TEMP_PENALTY * outside)
  }
  if (isNum(day.rainProb)) {
    parts.rain = Math.min(RAIN_POINTS, Math.max(0, RAIN_POINTS * (1 - day.rainProb / 100)))
  }
  if (isNum(day.sunSec)) {
    parts.sun = Math.min(SUN_POINTS, Math.max(0, SUN_POINTS_PER_HOUR * (day.sunSec / 3600)))
  }
  if (isNum(day.windMax)) {
    parts.wind =
      day.windMax <= WIND_CALM ? WIND_POINTS : day.windMax >= WIND_STORM ? 0 : (WIND_POINTS * (WIND_STORM - day.windMax)) / (WIND_STORM - WIND_CALM)
  }

  if (w !== DEFAULT_WEIGHTS) {
    parts.temp *= w.temp / TEMP_POINTS
    parts.rain *= w.rain / RAIN_POINTS
    parts.sun *= w.sun / SUN_POINTS
    parts.wind *= w.wind / WIND_POINTS
  }
  return parts
}

/** Оценка дня 0–100, округлённая Math.round. */
export function dayScore(day, profile) {
  const { temp, rain, sun, wind } = scoreParts(day, profile)
  return Math.round(temp + rain + sun + wind)
}

/** Округлённое среднее dayScore по дням. Пустой список → 0. */
export function weekendScore(days, profile) {
  if (!Array.isArray(days) || days.length === 0) return 0
  const sum = days.reduce((s, d) => s + dayScore(d, profile), 0)
  return Math.round(sum / days.length)
}

/** Расстояние по формуле гаверсинуса, R = 6371 км, целое число км. */
export function haversineKm(a, b) {
  const R = 6371
  const rad = (deg) => (deg * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))))
}

/** Вердикт по оценке и расстоянию. */
export function verdict(score, km) {
  if (km > FAR_KM && score < GO_SCORE) return 'Далеко ради такой погоды'
  if (score >= GO_SCORE) return 'Едем!'
  if (score >= OK_SCORE) return 'Можно'
  return 'Лучше дома'
}

/** Порядок рейтинга: оценка по убыванию, затем расстояние по возрастанию, затем название. */
export function compareResults(a, b) {
  if (a.score !== b.score) return b.score - a.score
  const ka = isNum(a.km) ? a.km : Infinity
  const kb = isNum(b.km) ? b.km : Infinity
  if (ka !== kb) return ka < kb ? -1 : 1
  return String(a.name).localeCompare(String(b.name), 'ru')
}

/** Новый массив { name, score, km } в порядке рейтинга. Исходный массив не меняется. */
export function rankPlaces(results) {
  return (results ?? []).map(({ name, score, km }) => ({ name, score, km })).sort(compareResults)
}

/** «7 ч 30 мин»; не число → «—». */
export function formatSun(seconds) {
  if (!isNum(seconds)) return '—'
  const minutes = Math.round(seconds / 60)
  return `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`
}

// ---------- места ----------
/** Ключ места — "lat,lon" с двумя знаками после запятой. */
export function placeKey(place) {
  return `${Number(place.lat).toFixed(2)},${Number(place.lon).toFixed(2)}`
}

const isPlace = (p) => p !== null && typeof p === 'object' && isNum(p.lat) && isNum(p.lon)

export const initialPlaces = Object.freeze({ home: HOME_PLACE, places: Object.freeze([]) })

/** Места и дом меняются только через действия. Игнор — тот же объект, state не изменяется. */
export function placesReducer(state, action) {
  switch (action?.type) {
    case 'ADD': {
      const place = action.place
      if (!isPlace(place) || state.places.length >= MAX_PLACES) return state
      const key = placeKey(place)
      if (state.places.some((p) => placeKey(p) === key)) return state
      return { ...state, places: [...state.places, place] }
    }
    case 'REMOVE': {
      const places = state.places.filter((p) => placeKey(p) !== action.key)
      return places.length === state.places.length ? state : { ...state, places }
    }
    case 'SET_HOME': {
      const place = action.place
      if (!isPlace(place)) return state
      if (state.home && placeKey(state.home) === placeKey(place)) return state
      return { ...state, home: place }
    }
    default:
      return state
  }
}
