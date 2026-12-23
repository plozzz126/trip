import { expect, it } from 'vitest'
import { datesError } from './validate.js'

it('datesError объясняет, что не так с датами', () => {
  const t = '2026-12-23'
  expect(datesError('', '2027-01-01', t)).toContain('начала')
  expect(datesError('2027-01-01', '', t)).toContain('конца')
  expect(datesError('2026-12-22', '2026-12-24', t)).toContain('прошла')
  expect(datesError('2027-01-01', '2027-01-31', t)).toContain('30 дней')
  expect(datesError('2027-01-05', '2027-01-01', t)).toContain('раньше начала')
  expect(datesError('2026-12-23', '2026-12-23', t)).toBeNull()
})
