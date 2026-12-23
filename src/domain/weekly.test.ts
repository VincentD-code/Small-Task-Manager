import { describe, expect, it } from 'vitest'
import { cleanReflection, sanitizeReflections, weeklyReview } from './weekly'
import type { Task } from './types'

// Wednesday 23 Dec 2026, 15:00 local: the week began Monday 21 Dec.
const now = new Date(2026, 11, 23, 15).getTime()
const at = (d: number, h = 12) => new Date(2026, 11, d, h).toISOString()
const fruit = (name: string, difficulty: number, iso: string) => ({ id: `${name}:${iso}`, taskId: name, taskName: name, difficulty, completedAt: iso })
const task = (name: string, streakCount: number, lastStreakDay: string | null) => ({ name, streakCount, lastStreakDay }) as Task

describe('weekly review', () => {
  it('sums this week, compares last week, names the hardest and the streaks kept', () => {
    const r = weeklyReview(
      [fruit('Laundry', 2, at(21)), fruit('Taxes', 8, at(22)), fruit('Dishes', 1, at(22)), fruit('Old', 5, at(16)), fruit('Older', 5, at(9))],
      [task('Stretch', 6, '2026-12-23'), task('Read', 3, '2026-12-21'), task('Lapsed', 9, '2026-12-18'), task('New', 1, '2026-12-23')],
      now,
    )
    expect(r).toMatchObject({
      weekKey: '2026-12-21', lastWeekKey: '2026-12-14',
      fruits: 3, lastWeekFruits: 1, activeDays: 2,
      hardest: { taskName: 'Taxes', difficulty: 8 },
      streaksKept: 2, bestStreak: { taskName: 'Stretch', days: 6 },
    })
    expect(r.points).toBeGreaterThan(0)
  })

  it('is empty-safe', () => {
    expect(weeklyReview([], [], now)).toMatchObject({ fruits: 0, hardest: null, bestStreak: null, streaksKept: 0 })
  })

  it('keeps reflections as bounded one-liners', () => {
    expect(cleanReflection('  calm\n week  ')).toBe('calm week')
    expect(cleanReflection('x'.repeat(500))).toHaveLength(200)
    expect(sanitizeReflections({ '2026-12-21': ' good ', bad: 'x', '2026-12-14': '', '2026-12-07': 5 })).toEqual({ '2026-12-21': 'good' })
    expect(sanitizeReflections([])).toEqual({})
  })
})
