import { describe, expect, it } from 'vitest'
import one from './fixtures/forecast-one.json'
import two from './fixtures/forecast-two.json'
import {
  buildForecastUrl,
  dayScore,
  formatSun,
  haversineKm,
  initialPlaces,
  MAX_PLACES,
  nextWeekend,
  normalizeResponse,
  placeKey,
  placesReducer,
  rankPlaces,
  scoreParts,
  toDays,
  verdict,
  weekendScore,
} from './weekend.js'

// fixtures — настоящие ответы Open-Meteo на выходные 5–6 декабря 2026:
// forecast-one.json — Алматы (один объект), forecast-two.json — Алматы и Бишкек (массив)
const WEEKEND = ['2026-12-05', '2026-12-06']
const almaty = { name: 'Алматы', lat: 43.25, lon: 76.92 }
const bishkek = { name: 'Бишкек', lat: 42.87, lon: 74.59 }

describe('nextWeekend', () => {
  it('пн–пт → суббота и воскресенье этой недели', () => {
    expect(nextWeekend('2026-12-02')).toEqual(['2026-12-05', '2026-12-06']) // среда
    expect(nextWeekend('2026-11-30')).toEqual(['2026-12-05', '2026-12-06']) // понедельник
    expect(nextWeekend('2026-12-04')).toEqual(['2026-12-05', '2026-12-06']) // пятница
  })

  it('суббота → сегодня и завтра, воскресенье → только сегодня', () => {
    expect(nextWeekend('2026-12-05')).toEqual(['2026-12-05', '2026-12-06'])
    expect(nextWeekend('2026-12-06')).toEqual(['2026-12-06'])
  })

  it('переход через месяц и год', () => {
    expect(nextWeekend('2026-12-31')).toEqual(['2027-01-02', '2027-01-03'])
    expect(nextWeekend('2027-02-26')).toEqual(['2027-02-27', '2027-02-28'])
  })

  it('неверная дата → []', () => {
    expect(nextWeekend('завтра')).toEqual([])
  })
})

describe('buildForecastUrl', () => {
  it('адрес как в ТЗ: координаты через запятую в порядке мест, daily в нужном порядке', () => {
    expect(buildForecastUrl([almaty, bishkek], '2026-12-05', '2026-12-06')).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=43.25,42.87&longitude=76.92,74.59' +
        '&daily=temperature_2m_max,precipitation_probability_max,sunshine_duration,wind_speed_10m_max' +
        '&timezone=Asia/Almaty&start_date=2026-12-05&end_date=2026-12-06',
    )
  })

  it('параметры читаются через URL', () => {
    const url = new URL(buildForecastUrl([bishkek], '2026-12-06', '2026-12-06'))
    expect(url.searchParams.get('latitude')).toBe('42.87')
    expect(url.searchParams.get('timezone')).toBe('Asia/Almaty')
    expect(url.searchParams.get('end_date')).toBe('2026-12-06')
  })

  it('нет мест → null', () => {
    expect(buildForecastUrl([], '2026-12-05', '2026-12-06')).toBeNull()
  })
})

describe('normalizeResponse и toDays', () => {
  it('объект → [объект], массив → он же, null → []', () => {
    expect(normalizeResponse(one)).toEqual([one])
    expect(normalizeResponse(two)).toBe(two)
    expect(normalizeResponse(null)).toEqual([])
  })

  it('дни из настоящего ответа', () => {
    expect(toDays(one, WEEKEND)).toEqual([
      { date: '2026-12-05', tmax: -6.6, rainProb: 46, sunSec: 1424.52, windMax: 6.9 },
      { date: '2026-12-06', tmax: -2, rainProb: 62, sunSec: 11335.48, windMax: 5.1 },
    ])
  })

  it('порядок как в dates, даты без данных пропускаются', () => {
    expect(toDays(two[1], ['2026-12-06', '2026-12-25', '2026-12-05']).map((d) => d.date)).toEqual(['2026-12-06', '2026-12-05'])
  })

  it('отсутствующее значение → null', () => {
    const loc = { daily: { time: ['2026-12-05'], temperature_2m_max: [null], precipitation_probability_max: [10] } }
    expect(toDays(loc, ['2026-12-05'])).toEqual([{ date: '2026-12-05', tmax: null, rainProb: 10, sunSec: null, windMax: null }])
    expect(toDays({}, WEEKEND)).toEqual([])
  })
})

describe('dayScore', () => {
  it('пример из ТЗ: 24 °C, 20 %, 7,5 ч солнца, 15 км/ч, город → 89', () => {
    expect(dayScore({ tmax: 24, rainProb: 20, sunSec: 27000, windMax: 15 }, 'city')).toBe(89)
  })

  it('температура: границы диапазона включаются, за градус вне — минус 4, не меньше 0', () => {
    const t = (tmax, profile) => scoreParts({ tmax }, profile).temp
    expect(t(12, 'mountains')).toBe(40)
    expect(t(22, 'mountains')).toBe(40)
    expect(t(25, 'mountains')).toBe(28)
    expect(t(9.5, 'mountains')).toBe(30)
    expect(t(-6.6, 'mountains')).toBe(0)
    expect(t(26, 'beach')).toBe(40)
    expect(t(17, 'city')).toBe(36)
  })

  it('осадки, солнце (потолок 20), ветер (линейно между 20 и 50)', () => {
    expect(scoreParts({ rainProb: 0 }).rain).toBe(30)
    expect(scoreParts({ rainProb: 100 }).rain).toBe(0)
    expect(scoreParts({ sunSec: 3600 * 4 }).sun).toBe(8)
    expect(scoreParts({ sunSec: 3600 * 14 }).sun).toBe(20)
    expect(scoreParts({ windMax: 20 }).wind).toBe(10)
    expect(scoreParts({ windMax: 35 }).wind).toBe(5)
    expect(scoreParts({ windMax: 50 }).wind).toBe(0)
  })

  it('null в показателе — 0 в своей части, без падения', () => {
    expect(dayScore({ tmax: null, rainProb: null, sunSec: null, windMax: null }, 'city')).toBe(0)
    expect(dayScore({ tmax: 20, rainProb: null, sunSec: null, windMax: null }, 'city')).toBe(40)
  })

  it('настоящие дни: Алматы 27 и 28, Бишкек (0 секунд солнца) 19', () => {
    const [sat, sun] = toDays(one, WEEKEND)
    expect(dayScore(sat, 'mountains')).toBe(27)
    expect(dayScore(sun, 'mountains')).toBe(28)
    expect(dayScore(toDays(two[1], WEEKEND)[0], 'mountains')).toBe(19)
  })

  it('профиль меняет оценку: тот же день в горах и на пляже', () => {
    const day = { tmax: 20, rainProb: 0, sunSec: 36000, windMax: 10 }
    expect(dayScore(day, 'mountains')).toBe(100)
    expect(dayScore(day, 'beach')).toBe(76) // 20 °C на 6° ниже пляжного диапазона: 40 − 24 = 16 + 30 + 20 + 10
  })
})

describe('weekendScore', () => {
  it('округлённое среднее dayScore', () => {
    expect(weekendScore(toDays(one, WEEKEND), 'mountains')).toBe(28) // (27 + 28) / 2 = 27,5
    expect(weekendScore(toDays(two[1], WEEKEND), 'mountains')).toBe(27) // (19 + 34) / 2 = 26,5
  })

  it('пустой список → 0', () => {
    expect(weekendScore([], 'city')).toBe(0)
  })
})

describe('haversineKm и verdict', () => {
  it('расстояния в целых километрах', () => {
    expect(haversineKm(almaty, bishkek)).toBe(194)
    expect(haversineKm(almaty, { lat: 53.08, lon: 70.31 })).toBe(1197) // Боровое
    expect(haversineKm(almaty, almaty)).toBe(0)
  })

  it('вердикт: пороги 75 и 50, «далеко» — больше 500 км при оценке ниже 75', () => {
    expect(verdict(74, 501)).toBe('Далеко ради такой погоды')
    expect(verdict(74, 500)).toBe('Можно')
    expect(verdict(75, 900)).toBe('Едем!')
    expect(verdict(50, 10)).toBe('Можно')
    expect(verdict(49, 10)).toBe('Лучше дома')
    expect(verdict(30, 800)).toBe('Далеко ради такой погоды')
  })
})

describe('rankPlaces и formatSun', () => {
  it('оценка ↓, затем расстояние ↑, затем название; новый массив только с { name, score, km }', () => {
    const input = [
      { name: 'Медеу', score: 70, km: 15, key: 'x' },
      { name: 'Чарын', score: 80, km: 195 },
      { name: 'Есик', score: 70, km: 45 },
      { name: 'Алматы', score: 70, km: 15 },
    ]
    const copy = structuredClone(input)
    expect(rankPlaces(input)).toEqual([
      { name: 'Чарын', score: 80, km: 195 },
      { name: 'Алматы', score: 70, km: 15 },
      { name: 'Медеу', score: 70, km: 15 },
      { name: 'Есик', score: 70, km: 45 },
    ])
    expect(input).toEqual(copy)
  })

  it('formatSun', () => {
    expect(formatSun(27000)).toBe('7 ч 30 мин')
    expect(formatSun(11335.48)).toBe('3 ч 9 мин')
    expect(formatSun(3599.9)).toBe('1 ч 0 мин')
    expect(formatSun(0)).toBe('0 ч 0 мин')
    expect(formatSun(null)).toBe('—')
    expect(formatSun('7')).toBe('—')
  })
})

describe('места: placeKey и placesReducer', () => {
  const medeu = { name: 'Медеу', lat: 43.15722, lon: 77.05889 }

  it('ключ — "lat,lon" с двумя знаками', () => {
    expect(placeKey(medeu)).toBe('43.16,77.06')
    expect(placeKey(almaty)).toBe('43.25,76.92')
  })

  it('начальное состояние: дом — Алматы (вариант 1), мест нет', () => {
    expect(placeKey(initialPlaces.home)).toBe('43.25,76.92')
    expect(initialPlaces.places).toEqual([])
  })

  it('ADD без повторов по ключу и не больше 10', () => {
    const s1 = placesReducer(initialPlaces, { type: 'ADD', place: medeu })
    expect(s1.places).toEqual([medeu])
    expect(placesReducer(s1, { type: 'ADD', place: { ...medeu, name: 'Медео', lat: 43.1601 } })).toBe(s1)
    let s = initialPlaces
    for (let i = 0; i < 12; i++) s = placesReducer(s, { type: 'ADD', place: { name: `P${i}`, lat: 40 + i, lon: 70 } })
    expect(s.places).toHaveLength(MAX_PLACES)
  })

  it('REMOVE по ключу, неизвестный ключ — тот же объект', () => {
    const s1 = placesReducer(initialPlaces, { type: 'ADD', place: medeu })
    expect(placesReducer(s1, { type: 'REMOVE', key: '43.16,77.06' }).places).toEqual([])
    expect(placesReducer(s1, { type: 'REMOVE', key: '1.00,1.00' })).toBe(s1)
  })

  it('SET_HOME меняет дом; тот же дом и неизвестное действие — тот же объект; state не изменяется', () => {
    const s = placesReducer(initialPlaces, { type: 'SET_HOME', place: bishkek })
    expect(s.home).toEqual(bishkek)
    expect(initialPlaces.home.name).toBe('Алматы')
    expect(placesReducer(s, { type: 'SET_HOME', place: { ...bishkek } })).toBe(s)
    expect(placesReducer(s, { type: 'WHAT' })).toBe(s)
    expect(placesReducer(s, { type: 'ADD', place: { name: 'без координат' } })).toBe(s)
  })
})
