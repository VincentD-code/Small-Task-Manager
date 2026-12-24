import { describe, expect, it } from 'vitest'
import { SCENE_IDS, DEFAULT_SCENE } from '../engine/pixel/scenery'
import type { AchievementContext } from './achievements'
import { DEFAULT_SCENE_ID, evaluateSceneUnlocks, sanitizeSceneUnlocks, SCENE_LADDER, sceneName, sceneStatuses } from './scene-unlocks'

const ctx = (over: Partial<AchievementContext> = {}): AchievementContext => ({
  fruits: [], seasonsArchived: 0, bestStage: 0, bestStreak: 0, speciesUnlocked: 1, speciesTotal: 10, ...over,
})
const on = (day: number, difficulty = 3) => ({ difficulty, completedAt: new Date(2026, 10, day, 12).toISOString() })

describe('background ladder', () => {
  it('lists exactly the scenes the engine can paint, the meadow first', () => {
    expect(SCENE_LADDER[0].scene).toBe(DEFAULT_SCENE_ID)
    expect(DEFAULT_SCENE).toBe(DEFAULT_SCENE_ID)
    expect(SCENE_LADDER.map((m) => m.scene).sort()).toEqual([...SCENE_IDS].sort())
    expect(new Set(SCENE_LADDER.map((m) => m.name)).size).toBe(SCENE_LADDER.length)
  })

  it('starts with the meadow and unlocks by count, days, busy days and difficulty', () => {
    expect(evaluateSceneUnlocks(ctx())).toEqual(['meadow'])
    expect(evaluateSceneUnlocks(ctx({ fruits: [on(1), on(1), on(1)] }))).toEqual(['meadow', 'beach'])
    // Four days in a row, then a gap and a fifth day.
    const week = [on(1), on(2), on(3), on(4), on(9)]
    expect(evaluateSceneUnlocks(ctx({ fruits: week }))).toEqual(['meadow', 'lakeside', 'autumn', 'snowfield'])
    expect(evaluateSceneUnlocks(ctx({ fruits: [1, 3, 5, 7, 9].map((d) => on(d, 10)) }))).toContain('volcano')
    expect(evaluateSceneUnlocks(ctx({ bestStage: 10 }))).toEqual(['meadow', 'misty_pines', 'alpine', 'sky_isles'])
  })

  it('every background can be reached', () => {
    const fruits = Array.from({ length: 400 }, (_, i) => on(1 + Math.floor(i / 8), 10))
    expect(evaluateSceneUnlocks(ctx({ fruits, seasonsArchived: 3, bestStage: 10, speciesUnlocked: 10 }))).toHaveLength(SCENE_LADDER.length)
  })

  it('shows progress for locked ones, and keeps an earned one unlocked when history shrinks', () => {
    const s = sceneStatuses(ctx({ fruits: [on(1), on(1)] }), new Set(['meadow', 'moon']))
    expect(s.find((x) => x.scene === 'lakeside')).toMatchObject({ unlocked: false, value: 2, goal: 5 })
    expect(s.find((x) => x.scene === 'moon')).toMatchObject({ unlocked: true })
  })

  it('repairs saved unlock lists', () => {
    expect(sanitizeSceneUnlocks(null)).toEqual(['meadow'])
    expect(sanitizeSceneUnlocks(['moon', 'x', 'lakeside', 'lakeside'])).toEqual(['meadow', 'lakeside', 'moon'])
    expect(sceneName('nowhere')).toBe('Meadow')
  })
})
