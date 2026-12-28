import { describe, expect, it } from 'vitest'
import { dayShare, greeting, weekShare } from './time-rings'

describe('time rings', () => {
  it('fills through the local day and the week from Monday', () => {
    expect(dayShare(new Date(2026, 11, 28, 0, 0))).toBe(0)
    expect(dayShare(new Date(2026, 11, 28, 12, 0))).toBe(0.5)
    expect(weekShare(new Date(2026, 11, 28, 0, 0))).toBe(0) // a Monday
    expect(weekShare(new Date(2027, 0, 3, 23, 59))).toBeGreaterThan(0.99) // Sunday
  })
  it('greets by the hour', () => {
    expect([3, 9, 14, 21].map((h) => greeting(new Date(2026, 11, 28, h)))).toEqual(['Still up?', 'Good morning', 'Good afternoon', 'Good evening'])
  })
})
