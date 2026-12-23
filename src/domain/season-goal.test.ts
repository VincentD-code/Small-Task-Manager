import { describe, expect, it } from 'vitest'
import { goalCountdown, sanitizeSeasonGoal, seasonTitle } from './season-goal'

describe('season goals', () => {
  it('sanitizes to a trimmed name and a valid end day, or nothing', () => {
    expect(sanitizeSeasonGoal({ name: '  Exam   block GEE ', endDay: '2027-02-12' })).toEqual({ name: 'Exam block GEE', endDay: '2027-02-12' })
    expect(sanitizeSeasonGoal({ name: 'x'.repeat(99), endDay: 'soon' })).toEqual({ name: 'x'.repeat(60), endDay: null })
    expect(sanitizeSeasonGoal({ name: ' ', endDay: null })).toBeNull()
    expect(sanitizeSeasonGoal('nope')).toBeNull()
  })

  it('titles and counts down', () => {
    expect(seasonTitle(2, { name: 'Exams', endDay: null })).toBe('Season 3 · Exams')
    expect(seasonTitle(0, null)).toBe('Season 1')
    const g = (endDay: string) => ({ name: '', endDay })
    expect(goalCountdown(g('2026-12-28'), '2026-12-23')).toBe('ends in 5 days')
    expect(goalCountdown(g('2026-12-24'), '2026-12-23')).toBe('ends tomorrow')
    expect(goalCountdown(g('2026-12-23'), '2026-12-23')).toBe('ends today')
    expect(goalCountdown(g('2026-12-20'), '2026-12-23')).toBe('ended 3 days ago')
    expect(goalCountdown(null, '2026-12-23')).toBeNull()
  })
})
