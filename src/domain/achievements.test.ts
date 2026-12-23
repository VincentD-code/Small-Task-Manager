import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, achievementContextFrom, achievementStatuses, evaluateAchievements, upcomingDueDays, type AchievementContext } from './achievements'

const base: AchievementContext = { fruits: [], seasonsArchived: 0, bestStage: 0, bestStreak: 0, speciesUnlocked: 1, speciesTotal: 10 }
const f = (difficulty: number, iso = '2026-12-01T10:00:00.000Z') => ({ difficulty, completedAt: iso })
const has = (c: Partial<AchievementContext>, id: string) => evaluateAchievements({ ...base, ...c }).includes(id)

describe('achievements', () => {
  it('ids are unique and a fresh player has none', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
    expect(evaluateAchievements(base)).toEqual([])
  })

  it('fruit-count, difficulty and spectrum thresholds', () => {
    expect(has({ fruits: [f(3)] }, 'first-fruit')).toBe(true)
    expect(has({ fruits: Array.from({ length: 9 }, () => f(3)) }, 'orchard-keeper')).toBe(false)
    expect(has({ fruits: Array.from({ length: 10 }, () => f(3)) }, 'orchard-keeper')).toBe(true)
    expect(has({ fruits: [f(9)] }, 'radiant')).toBe(false)
    expect(has({ fruits: [f(10)] }, 'radiant')).toBe(true)
    const all = Array.from({ length: 10 }, (_, i) => f(i + 1))
    expect(has({ fruits: all.slice(1) }, 'full-spectrum')).toBe(false)
    expect(has({ fruits: all }, 'full-spectrum')).toBe(true)
  })

  it('per-day and active-day counts use distinct local days', () => {
    const sameDay = Array.from({ length: 5 }, (_, i) => f(2, new Date(2026, 0, 5, 8 + i).toISOString()))
    expect(has({ fruits: sameDay }, 'busy-bee')).toBe(true)
    expect(has({ fruits: sameDay.slice(1) }, 'busy-bee')).toBe(false)
    const days = Array.from({ length: 30 }, (_, i) => f(2, new Date(2026, 0, 1 + i, 12).toISOString()))
    expect(has({ fruits: days }, 'devoted')).toBe(true)
    expect(has({ fruits: [...days.slice(1), f(2, 'garbage')] }, 'devoted')).toBe(false)
  })

  it('streak, stage, season and species thresholds', () => {
    expect(has({ bestStreak: 7 }, 'week-strong')).toBe(true)
    expect(has({ bestStreak: 29 }, 'unbroken')).toBe(false)
    expect(has({ bestStage: 10 }, 'world-tree')).toBe(true)
    expect(has({ seasonsArchived: 5 }, 'grove-tender')).toBe(true)
    expect(has({ speciesUnlocked: 5 }, 'botanist')).toBe(true)
    expect(has({ speciesUnlocked: 9 }, 'arboretum')).toBe(false)
    expect(has({ speciesUnlocked: 10 }, 'arboretum')).toBe(true)
  })

  it('statuses keep persisted unlocks even if progress regressed', () => {
    const st = achievementStatuses({ ...base, bestStreak: 1 }, { 'week-strong': '2026-01-01T00:00:00.000Z' })
    const ws = st.find((s) => s.id === 'week-strong')!
    expect(ws).toMatchObject({ unlockedAt: '2026-01-01T00:00:00.000Z', value: 7 })
    expect(st.find((s) => s.id === 'habit-forming')).toMatchObject({ unlockedAt: null, value: 1, goal: 3 })
  })

  it('context merges archive and current season', () => {
    const ctx = achievementContextFrom({
      currentFruits: [f(1)],
      archive: [{ finalGrowthStage: 10, fruits: [f(5), f(6)] }, { finalGrowthStage: 3 }],
      generation: 4,
      currentStage: 2,
      tasks: [{ streakCount: 2 }, { streakCount: 8 }, { streakCount: NaN }],
      speciesUnlocked: 3,
      speciesTotal: 10,
    })
    expect(ctx).toMatchObject({ seasonsArchived: 4, bestStage: 10, bestStreak: 8 })
    expect(ctx.fruits).toHaveLength(3)
  })

  it('consistency: runs of consecutive days (gaps break a run)', () => {
    const day = (d: number) => f(2, new Date(2026, 0, d, 12).toISOString())
    const five = [1, 2, 3, 4, 5].map(day)
    expect(has({ fruits: five }, 'five-day-run')).toBe(true)
    expect(has({ fruits: [1, 2, 4, 5, 6].map(day) }, 'five-day-run')).toBe(false)
    expect(has({ fruits: [...five, day(5)] }, 'five-day-run')).toBe(true) // same day twice counts once
    expect(has({ fruits: Array.from({ length: 14 }, (_, i) => day(10 + i)) }, 'fortnight')).toBe(true)
  })

  it('planning: tasks due on 5 of the next 7 days; a full focus', () => {
    const due = (k: string, isCompleted = false) => ({ dueDate: `${k}T00:00:00`, isCompleted })
    const today = '2026-12-23'
    const tasks = ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-27', '2026-12-29', '2026-12-30', '2026-12-22'].map((k) => due(k))
    expect(upcomingDueDays(tasks, today)).toBe(5) // 30th is day 8, the 22nd is past
    expect(upcomingDueDays([due('2026-12-24', true)], today)).toBe(0)
    expect(has({ upcomingDueDays: 5 }, 'week-planner')).toBe(true)
    expect(has({ upcomingDueDays: 4 }, 'week-planner')).toBe(false)
    expect(has({ fullFocusDone: true }, 'focused')).toBe(true)
  })
})
