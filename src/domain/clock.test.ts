import { expect, it } from 'vitest'
import { hourOfDay, shortTime, timeOfDay } from './clock'

it('writes times in 24 or 12 hours', () => {
  const at = (h: number, m: number) => new Date(2026, 11, 28, h, m)
  expect([at(15, 46), at(0, 5), at(9, 0)].map((d) => timeOfDay(d, true))).toEqual(['15:46', '00:05', '09:00'])
  expect([at(15, 46), at(0, 5)].map((d) => shortTime(d, false))).toEqual(['3:46', '12:05'])
  expect(timeOfDay(at(15, 46), false)).toMatch(/^3:46\sPM$/)
  expect([0, 9, 12, 15].map((h) => hourOfDay(h, true))).toEqual(['00:00', '09:00', '12:00', '15:00'])
  expect([0, 9, 12, 15].map((h) => hourOfDay(h, false))).toEqual(['12 AM', '9 AM', '12 PM', '3 PM'])
})
