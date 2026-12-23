import { describe, expect, it } from 'vitest'
import countries from './fixtures/countries-sample.json'
import holidays from './fixtures/holidays-tr-2027.json'
import ratesJson from './fixtures/rates-kzt.json'
import { compareTrips, rankDestinations, summarizeTrip } from './compare.js'

const TUR = countries.find((c) => c.cca3 === 'TUR')
const day = (date, tmax) => ({ date, tmax, rainProb: 0, sunSec: 36000, windMax: 10 })
const ok = (data) => ({ status: 'ok', data })
const base = { days: 5, scoredDays: 5, score: 80, tmax: 20, holidays: 1, totalKzt: 1000 }

describe('summarizeTrip', () => {
  const dates = ['2027-03-12', '2027-03-13']
  it('считает погоду, праздники и бюджет', () => {
    const blocks = { weather: ok({ days: [day(dates[0], 20), day(dates[1], 15)] }), holidays: ok(holidays), rates: ok({ rates: ratesJson.kzt }) }
    expect(summarizeTrip({ country: TUR, dates, daily: 1500, blocks, profile: 'city' })).toEqual({
      days: 2, scoredDays: 2, score: 94, tmax: 18, holidays: 1, code: 'TRY', totalLocal: 3000, totalKzt: 26956.49,
    })
  })
  it('нет данных → null, а не 0', () => {
    const blocks = { weather: { status: 'error' }, holidays: ok(null) }
    expect(summarizeTrip({ country: TUR, dates, daily: 1500, blocks, profile: 'city' })).toMatchObject({ score: null, tmax: null, holidays: null, totalKzt: null })
  })
})

describe('compareTrips', () => {
  const better = (a, b) => Object.fromEntries(compareTrips({ ...base, ...a }, { ...base, ...b }).map((r) => [r.key, r.better]))
  it('погода — больше лучше, праздники и бюджет — меньше лучше', () => {
    expect(better({ score: 90, holidays: 2, totalKzt: 500 }, {})).toEqual({ days: null, score: 'a', tmax: null, holidays: 'b', totalKzt: 'a' })
  })
  it('поровну или нет данных — лучшей нет', () => {
    expect(better({}, {}).score).toBeNull()
    expect(better({ score: null }, {}).score).toBeNull()
  })
})

describe('rankDestinations', () => {
  const a = { ...base, id: 'A' }
  const b = { ...base, id: 'B', score: 40, holidays: 0, totalKzt: 500 }
  const ids = (w) => rankDestinations([a, b], w).map((r) => r.id)
  it('порядок зависит от весов', () => {
    expect(ids({ weather: 100, budget: 0, holidays: 0 })).toEqual(['A', 'B'])
    expect(ids({ weather: 0, budget: 100, holidays: 0 })).toEqual(['B', 'A'])
  })
  it('части и итог', () => {
    expect(rankDestinations([a, b], { weather: 50, budget: 30, holidays: 20 })).toEqual([
      { id: 'A', parts: { weather: 80, budget: 50, holidays: 80 }, total: 71 },
      { id: 'B', parts: { weather: 40, budget: 100, holidays: 100 }, total: 70 },
    ])
  })
  it('часть без данных не учитывается; считать нечего → null в конце', () => {
    expect(rankDestinations([{ ...a, score: null, holidays: null }])[0].total).toBe(100)
    const empty = { ...a, id: 'E', score: null, holidays: null, totalKzt: null }
    expect(rankDestinations([empty, a]).map((r) => [r.id, r.total === null])).toEqual([['A', false], ['E', true]])
    expect(rankDestinations([a], { weather: 0, budget: 0, holidays: 0 })[0].total).toBeNull()
  })
  it('нулевой бюджет не делит на ноль', () => {
    expect(rankDestinations([{ ...a, totalKzt: 0 }, b]).map((r) => r.parts.budget).sort()).toEqual([0, 100])
  })
})
