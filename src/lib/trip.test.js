import { describe, expect, it } from 'vitest'
import countries from './fixtures/countries-sample.json'
import geo from './fixtures/geo-ankara.json'
import holidays from './fixtures/holidays-tr-2027.json'
import ratesJson from './fixtures/rates-kzt.json'
import { buildGraph, shortestPath } from './borders.js'
import mini from './fixtures/mini.json'
import {
  MAX_TRIP_DAYS, MAX_TRIPS, currencyOf, decodeTrip, encodeTrip, holidaysInTrip, initialTrips, pickCapital,
  pluralRu, routeLabel, splitByForecast, toKzt, tripBudget, tripDates, tripsReducer,
} from './trip.js'

const rates = ratesJson.kzt
const byCode = (code) => countries.find((c) => c.cca3 === code)
const deepFreeze = (o) => {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v))
  return Object.freeze(o)
}

describe('tripDates', () => {
  it('даты включительно, один день — одна дата', () => {
    expect(tripDates('2027-03-01', '2027-03-03')).toEqual(['2027-03-01', '2027-03-02', '2027-03-03'])
    expect(tripDates('2027-03-01', '2027-03-01')).toEqual(['2027-03-01'])
  })
  it('переход через год и 29 февраля', () => {
    expect(tripDates('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01'])
    expect(tripDates('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01'])
  })
  it('конец раньше начала → []', () => expect(tripDates('2027-03-02', '2027-03-01')).toEqual([]))
  it('30 дней можно, 31 — null', () => {
    expect(MAX_TRIP_DAYS).toBe(30)
    expect(tripDates('2027-01-01', '2027-01-30')).toHaveLength(30)
    expect(tripDates('2027-01-01', '2027-01-31')).toBeNull()
  })
  it('неверный формат и несуществующие даты → null, даже если конец раньше начала', () => {
    for (const bad of ['2027-02-30', '2027-02-29', '2027-13-01', '2027-3-1', '01.03.2027', '', null, undefined, 20270301]) {
      expect(tripDates(bad, '2027-03-01')).toBeNull()
      expect(tripDates('2027-03-01', bad)).toBeNull()
    }
  })
})

describe('currencyOf', () => {
  it('Турция → TRY', () => expect(currencyOf(byCode('TUR'))).toBe('TRY'))
  it('Панама: PAB и USD → своя PAB', () => expect(currencyOf(byCode('PAN'))).toBe('PAB'))
  it('своей нет → первая по алфавиту из всех', () => {
    expect(currencyOf(byCode('PSE'))).toBe('EGP')
    expect(currencyOf({ cca2: 'XX', currencies: { USD: {}, EUR: {} } })).toBe('EUR')
  })
  it('несколько своих → первая по алфавиту (Куба: CUP и CUC)', () => {
    expect(currencyOf({ cca2: 'CU', currencies: { CUP: {}, CUC: {} } })).toBe('CUC')
  })
  it('валют нет → null', () => {
    expect(currencyOf(byCode('ATA'))).toBeNull()
    expect(currencyOf({ cca2: 'XX' })).toBeNull()
    expect(currencyOf(null)).toBeNull()
  })
})

describe('деньги', () => {
  it('toKzt делит на курс и округляет до 2 знаков', () => {
    expect(toKzt(1500, 'TRY', rates)).toBe(13478.24)
    expect(toKzt(10, 'usd', { usd: 0.002 })).toBe(5000)
  })
  it('KZT → та же сумма, даже без курсов', () => expect(toKzt(700, 'KZT', undefined)).toBe(700))
  it('нет курса, кода или курс нулевой → null', () => {
    expect(toKzt(1, 'ZWB', rates)).toBeNull()
    expect(toKzt(1, null, rates)).toBeNull()
    expect(toKzt(1, 'TRY', null)).toBeNull()
    expect(toKzt(1, 'TRY', { try: 0 })).toBeNull()
  })
  it('tripBudget: сумма × дни и дополнительные расходы в тенге', () => {
    expect(tripBudget({ dailyLocal: 100, days: 5, code: 'TRY', rates: { try: 0.1 } })).toEqual({ totalLocal: 500, totalKzt: 5000 })
    expect(tripBudget({ dailyLocal: 100, days: 5, code: 'TRY', rates: { try: 0.1 }, extraKzt: 250.5 }).totalKzt).toBe(5250.5)
    expect(tripBudget({ dailyLocal: 0.1, days: 3, code: 'KZT', rates: {} })).toEqual({ totalLocal: 0.3, totalKzt: 0.3 })
  })
  it('tripBudget: неверные данные → null', () => {
    const ok = { dailyLocal: 100, days: 5, code: 'TRY', rates }
    expect(tripBudget({ ...ok, dailyLocal: -1 })).toBeNull()
    expect(tripBudget({ ...ok, days: 2.5 })).toBeNull()
    expect(tripBudget({ ...ok, extraKzt: -1 })).toBeNull()
    expect(tripBudget({ ...ok, code: 'ZWB' })).toBeNull()
    expect(tripBudget({ ...ok, dailyLocal: 0 })).toEqual({ totalLocal: 0, totalKzt: 0 })
  })
})

describe('pickCapital', () => {
  it('Анкара — столица Турции, хотя в ответе есть Словения и Мадагаскар', () => {
    expect(pickCapital(geo.results, 'TR')).toEqual({ name: 'Ankara', lat: 39.91987, lon: 32.85427 })
  })
  it('PPLC важнее порядка; без PPLC — первое место страны', () => {
    const town = { name: 'A', latitude: 1, longitude: 2, country_code: 'FR', feature_code: 'PPL' }
    const capital = { name: 'B', latitude: 3, longitude: 4, country_code: 'FR', feature_code: 'PPLC' }
    const foreign = { ...capital, name: 'C', country_code: 'US' }
    expect(pickCapital([foreign, town, capital], 'FR').name).toBe('B')
    expect(pickCapital([foreign, town], 'FR').name).toBe('A')
  })
  it('ничего не подошло или results нет в ответе → null', () => {
    expect(pickCapital(geo.results, 'FR')).toBeNull()
    expect(pickCapital([], 'TR')).toBeNull()
    expect(pickCapital(undefined, 'TR')).toBeNull()
  })
})

describe('holidaysInTrip', () => {
  it('Рамазан-байрам в Турции; лишние поля отброшены', () => {
    const found = holidaysInTrip(holidays, tripDates('2027-03-11', '2027-03-15'))
    expect(found.map((h) => h.date)).toEqual(['2027-03-11', '2027-03-12'])
    expect(Object.keys(found[0])).toEqual(['date', 'name'])
  })
  it('19 мая в ответе два праздника — остаётся первый', () => {
    expect(holidaysInTrip(holidays, ['2027-05-19'])).toEqual([{ date: '2027-05-19', name: 'Atatürk Commemoration & Youth Day' }])
  })
  it('сортирует по дате; не массив → []', () => {
    const mixed = [{ date: '2027-01-02', name: 'b' }, { date: '2027-01-01', name: 'a' }]
    expect(holidaysInTrip(mixed, ['2027-01-01', '2027-01-02']).map((h) => h.name)).toEqual(['a', 'b'])
    expect(holidaysInTrip(null, ['2027-01-01'])).toEqual([])
    expect(holidaysInTrip(mixed, null)).toEqual([])
  })
})

describe('splitByForecast', () => {
  it('сегодня + 15 — ещё прогноз, + 16 — уже нет, вчера — нигде', () => {
    expect(splitByForecast(['2026-12-22', '2026-12-23', '2027-01-07', '2027-01-08'], '2026-12-23')).toEqual({
      forecast: ['2026-12-23', '2027-01-07'],
      beyond: ['2027-01-08'],
    })
  })
})

describe('русский язык и маршрут', () => {
  it('pluralRu', () => {
    const f = (n) => pluralRu(n, ['граница', 'границы', 'границ'])
    expect([1, 21, 101].map(f)).toEqual(Array(3).fill('граница'))
    expect([2, 3, 4, 22, 104].map(f)).toEqual(Array(5).fill('границы'))
    expect([0, 5, 11, 12, 14, 20, 111, 112].map(f)).toEqual(Array(8).fill('границ'))
  })
  it('routeLabel', () => {
    expect(routeLabel(null)).toBe('Только самолётом')
    expect(routeLabel(['KAZ'])).toBe('Вы уже здесь')
    expect(routeLabel(['KAZ', 'RUS'])).toBe('По суше: 1 граница')
    expect(routeLabel(['KAZ', 'RUS', 'POL', 'DEU', 'FRA'])).toBe('По суше: 4 границы')
  })
  it('работает с shortestPath из МП7', () => {
    const list = Array.isArray(mini) ? mini : mini.countries
    const graph = buildGraph(list)
    const code = [...graph.keys()][0]
    expect(routeLabel(shortestPath(graph, code, code))).toBe('Вы уже здесь')
    expect(routeLabel(shortestPath(graph, code, 'XXX'))).toBe('Только самолётом')
  })
})

describe('tripsReducer', () => {
  const trip = (id, country, start, end = start, daily = 100) => ({ id, country, start, end, daily })
  const add = (state, t) => tripsReducer(state, { type: 'ADD', trip: t })
  const one = deepFreeze(add(initialTrips, trip('1', 'TUR', '2027-03-05')))

  it('ADD сортирует по дате начала и не меняет исходный state', () => {
    const two = add(one, trip('2', 'GEO', '2027-03-01'))
    expect(two.trips.map((t) => t.id)).toEqual(['2', '1'])
    expect(one.trips).toHaveLength(1)
    expect(initialTrips).toEqual({ trips: [] })
  })
  it('ADD игнорирует повторы и неверные даты — тот же объект', () => {
    expect(add(one, trip('1', 'GEO', '2027-04-01'))).toBe(one)
    expect(add(one, trip('2', 'TUR', '2027-03-05', '2027-03-09'))).toBe(one)
    expect(add(one, trip('2', 'GEO', '2027-03-05', '2027-03-01'))).toBe(one)
    expect(add(one, trip('2', 'GEO', '2027-01-01', '2027-01-31'))).toBe(one)
    expect(add(one, undefined)).toBe(one)
    expect(add(one, trip('2', 'TUR', '2027-03-06')).trips).toHaveLength(2)
  })
  it('не больше 10 поездок', () => {
    let s = initialTrips
    for (let i = 0; i < 12; i++) s = add(s, trip(String(i), 'TUR', `2027-03-${10 + i}`))
    expect(MAX_TRIPS).toBe(10)
    expect(s.trips).toHaveLength(10)
  })
  it('REMOVE и SET_DAILY', () => {
    expect(tripsReducer(one, { type: 'REMOVE', id: '1' }).trips).toEqual([])
    expect(tripsReducer(one, { type: 'REMOVE', id: 'нет' })).toBe(one)
    expect(tripsReducer(one, { type: 'SET_DAILY', id: '1', daily: 0 }).trips[0].daily).toBe(0)
    expect(one.trips[0].daily).toBe(100)
    for (const daily of [-1, NaN, '5', undefined]) expect(tripsReducer(one, { type: 'SET_DAILY', id: '1', daily })).toBe(one)
    expect(tripsReducer(one, { type: 'SET_DAILY', id: 'нет', daily: 5 })).toBe(one)
    expect(tripsReducer(one, { type: '???' })).toBe(one)
  })
})

describe('encodeTrip / decodeTrip', () => {
  const trip = { country: 'TUR', start: '2027-03-01', end: '2027-03-05', daily: 1500 }
  it('туда и обратно, id в адрес не попадает', () => {
    expect(encodeTrip({ id: 'x', ...trip })).toBe('?c=TUR&s=2027-03-01&e=2027-03-05&d=1500')
    expect(decodeTrip(encodeTrip(trip))).toEqual(trip)
    expect(decodeTrip('c=TUR&s=2027-03-01&e=2027-03-05&d=1500')).toEqual(trip)
  })
  it('неверная страна или даты → null', () => {
    for (const bad of ['', '?c=tur&s=2027-03-01&e=2027-03-05', '?c=TURK&s=2027-03-01&e=2027-03-05', '?c=TUR&s=2027-02-30&e=2027-03-05',
      '?c=TUR&s=2027-03-05&e=2027-03-01', '?c=TUR&s=2027-01-01&e=2027-01-31', '?c=TUR']) expect(decodeTrip(bad)).toBeNull()
  })
  it('неверная сумма → 0', () => {
    for (const d of ['&d=-5', '&d=abc', '&d=Infinity', '&d=', '']) expect(decodeTrip(`?c=TUR&s=2027-03-01&e=2027-03-05${d}`).daily).toBe(0)
  })
})
