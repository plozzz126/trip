import { describe, expect, it } from 'vitest'
import { archiveYears, yearsAgo } from './history.js'

describe('архив прошлых лет', () => {
  it('29 февраля → 28 февраля, если год не високосный', () => {
    expect(yearsAgo('2028-02-29', 1)).toBe('2027-02-28')
    expect(yearsAgo('2028-02-29', 4)).toBe('2024-02-29')
    expect(yearsAgo('2027-03-01', 1)).toBe('2026-03-01')
  })
  it('поездка дальше чем через год — отступаем больше лет', () => {
    expect(archiveYears(['2027-03-01', '2027-03-05'], '2026-12-23')).toBe(1)
    expect(archiveYears(['2028-03-01'], '2026-12-23')).toBe(2)
  })
})
