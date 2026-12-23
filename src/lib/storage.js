// localStorage может быть недоступен или содержать мусор — приложение от этого не падает.
import { decodeTrip, encodeTrip, initialTrips, tripsReducer } from './trip.js'

const TRIPS_KEY = 'trip.trips'
const RECENT_KEY = 'trip.recent'
const MAX_RECENT = 5

function readList(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function writeList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // приватный режим или переполнение — живём без сохранения
  }
}

/** Одна страна и одно начало — одна поездка, поэтому id составной. */
export const tripId = (trip) => `${trip.country}-${trip.start}`

/** Сохранённые поездки. Каждая запись проходит те же проверки, что адрес и reducer: испорченные отбрасываются. */
export function loadTrips() {
  return readList(TRIPS_KEY)
    .map((t) => t && typeof t === 'object' && decodeTrip(encodeTrip(t)))
    .filter(Boolean)
    .reduce((state, trip) => tripsReducer(state, { type: 'ADD', trip: { id: tripId(trip), ...trip } }), initialTrips)
}

export const saveTrips = (state) => writeList(TRIPS_KEY, state.trips)

/** Последние открытые поездки — строки адреса, новые сверху. */
export const loadRecent = () => readList(RECENT_KEY).map(decodeSafe).filter(Boolean)
const decodeSafe = (s) => (typeof s === 'string' ? decodeTrip(s) : null)

export function addRecent(trip) {
  const others = loadRecent().filter((t) => tripId(t) !== tripId(trip))
  writeList(RECENT_KEY, [trip, ...others].slice(0, MAX_RECENT).map(encodeTrip))
}
