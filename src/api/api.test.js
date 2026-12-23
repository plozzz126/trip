// Правило «бережных запросов»: сколько запросов уходит и что бывает при 404, 204 и без сети.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import countries from '../lib/fixtures/countries-sample.json'
import forecast from '../lib/fixtures/forecast-ankara.json'
import geo from '../lib/fixtures/geo-ankara.json'
import holidays from '../lib/fixtures/holidays-tr-2027.json'
import rates from '../lib/fixtures/rates-kzt.json'

const TUR = countries.find((c) => c.cca3 === 'TUR')
const today = '2026-12-23'
const dates = ['2027-01-01', '2027-01-02']
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => (body === undefined ? JSON.parse('') : body) })

let urls, routes, api, cache
const count = (part) => urls.filter((u) => u.includes(part)).length

function fakeStorage() {
  const store = {}
  Object.defineProperties(store, {
    getItem: { value: (k) => store[k] ?? null },
    setItem: { value: (k, v) => { store[k] = v } },
    removeItem: { value: (k) => { delete store[k] } },
  })
  return store
}

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ now: Date.parse(`${today}T10:00:00Z`), toFake: ['Date'] })
  vi.stubGlobal('localStorage', fakeStorage())
  urls = []
  routes = {
    'geocoding-api.open-meteo.com': () => json(geo),
    'api.open-meteo.com': () => json(forecast),
    'archive-api.open-meteo.com': () => json({ daily: { time: ['2026-01-20'], temperature_2m_max: [3.5] } }),
    'date.nager.at': () => json(holidays),
    'cdn.jsdelivr.net': () => json(rates),
    'ru.wikipedia.org': () => json({ type: 'standard', title: 'Турция', extract: 'Государство' }),
  }
  vi.stubGlobal('fetch', async (url) => {
    urls.push(url)
    return routes[new URL(url).host]()
  })
  api = await import('./loadTrip.js')
  cache = await import('./cache.js')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('loadTrip', () => {
  it('собирает все блоки; прогноз запрашивается по времени столицы', async () => {
    const r = await api.loadTrip(TUR, dates, { today })
    expect(Object.values(r).map((b) => b.status)).toEqual(['ok', 'ok', 'ok', 'ok'])
    expect(r.weather.data.capital.name).toBe('Ankara')
    expect(r.weather.data.days.map((d) => d.tmax)).toEqual([10, 12.1])
    expect(urls.find((u) => u.includes('/forecast'))).toContain('timezone=auto')
  })

  it('независимые запросы уходят одновременно, прогноз ждёт геокодинг', async () => {
    const all = api.loadTrip(TUR, dates, { today })
    expect(urls).toHaveLength(4)
    expect(count('/forecast')).toBe(0)
    await all
    expect(urls).toHaveLength(5)
  })

  it('повторное открытие и двойной вызов — 0 лишних запросов', async () => {
    await Promise.all([api.loadTrip(TUR, dates, { today }), api.loadTrip(TUR, dates, { today })])
    await api.loadTrip(TUR, dates, { today })
    expect(urls).toHaveLength(5)
  })

  it('через 31 минуту обновляется только прогноз', async () => {
    await api.loadTrip(TUR, dates, { today })
    vi.setSystemTime(Date.now() + 31 * cache.MINUTE)
    await api.loadTrip(TUR, dates, { today })
    expect(count('/forecast')).toBe(2)
    expect(urls).toHaveLength(6)
  })

  it('поломка одного сервиса не трогает остальные, а блоки приходят по одному', async () => {
    routes['date.nager.at'] = () => json({}, 500)
    routes['cdn.jsdelivr.net'] = () => { throw new TypeError('Failed to fetch') }
    const seen = []
    const r = await api.loadTrip(TUR, dates, { today, onBlock: (name) => seen.push(name) })
    expect(r.holidays).toEqual({ status: 'error', message: 'Праздники: ошибка сервера 500.', canRetry: true })
    expect(r.rates.message).toContain('нет связи')
    expect([r.weather.status, r.wiki.status]).toEqual(['ok', 'ok'])
    expect(seen.sort()).toEqual(['holidays', 'rates', 'weather', 'wiki'])
  })

  it('праздников нет: и 404, и пустой ответ 204 → data null, а не ошибка', async () => {
    for (const status of [404, 204]) {
      routes['date.nager.at'] = () => json(undefined, status)
      const r = await api.loadBlock('holidays', { ...TUR, cca2: `X${status}` }, dates, today)
      expect(r).toMatchObject({ status: 'ok', data: null })
    }
  })

  it('поездка через Новый год — праздники за два года', async () => {
    await api.loadBlock('holidays', TUR, ['2026-12-31', '2027-01-01'], today)
    expect(count('/2026/TR') + count('/2027/TR')).toBe(2)
  })

  it('без сети отдаётся старый кеш с пометкой stale и временем', async () => {
    await api.loadTrip(TUR, dates, { today })
    vi.setSystemTime(Date.now() + 2 * cache.DAY)
    for (const k of Object.keys(routes)) routes[k] = () => { throw new TypeError('Failed to fetch') }
    const r = await api.loadTrip(TUR, dates, { today })
    for (const b of Object.values(r)) expect(b).toMatchObject({ status: 'ok', stale: true, savedAt: Date.parse(`${today}T10:00:00Z`) })
  })

  it('дальние дни: прогноза не просим, берём архив прошлого года', async () => {
    const r = await api.loadBlock('weather', TUR, ['2027-01-20'], today)
    expect(count('/forecast')).toBe(0)
    expect(urls.find((u) => u.includes('archive-api'))).toContain('start_date=2026-01-20')
    expect(r.data.archive).toEqual({ years: 1, temps: { '2027-01-20': 3.5 } })
  })

  it('архив недоступен — прогноз всё равно показан', async () => {
    routes['archive-api.open-meteo.com'] = () => json({}, 500)
    const r = await api.loadBlock('weather', TUR, ['2027-01-07', '2027-01-08'], today)
    expect(r).toMatchObject({ status: 'ok', data: { archive: null, archiveError: 'Архив погоды: ошибка сервера 500.' } })
    expect(r.data.days).toHaveLength(1)
  })

  it('столицы нет в наборе стран → понятная ошибка без запросов', async () => {
    const r = await api.loadBlock('weather', { ...TUR, capital: [] }, dates, today)
    expect(r).toMatchObject({ status: 'error', canRetry: false })
    expect(urls).toHaveLength(0)
  })
})
