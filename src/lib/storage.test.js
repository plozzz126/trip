import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addRecent, loadRecent, loadTrips, saveTrips } from './storage.js'

const trip = { country: 'TUR', start: '2027-03-01', end: '2027-03-05', daily: 1500 }
let store
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v } })
})
afterEach(() => vi.unstubAllGlobals())

describe('хранилище', () => {
  it('сохраняет и читает поездки', () => {
    const state = { trips: [{ id: 'TUR-2027-03-01', ...trip }] }
    saveTrips(state)
    expect(loadTrips()).toEqual(state)
  })
  it('мусор и испорченные записи не роняют приложение', () => {
    for (const bad of ['{', 'null', '{"trips":1}', '[null, 5, {"country":"x"}]']) {
      store['trip.trips'] = store['trip.recent'] = bad
      expect(loadTrips()).toEqual({ trips: [] })
      expect(loadRecent()).toEqual([])
    }
  })
  it('localStorage недоступен → пустой список', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } })
    expect(loadTrips()).toEqual({ trips: [] })
    expect(() => addRecent(trip)).not.toThrow()
  })
  it('недавние: без повторов, новые сверху, не больше 5', () => {
    for (let i = 1; i <= 7; i++) addRecent({ ...trip, start: `2027-03-0${i}`, end: '2027-03-09' })
    addRecent({ ...trip, start: '2027-03-05', end: '2027-03-09', daily: 7 })
    expect(loadRecent().map((t) => t.start.slice(-1)).join('')).toBe('57643')
    expect(loadRecent()[0].daily).toBe(7)
  })
})
