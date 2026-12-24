/**
 * Backgrounds unlocked through milestones, like the tree species: pure rules
 * over the same history snapshot the achievements use. The tree store keeps
 * the union of everything ever unlocked, so a background is never lost when
 * a fruit is undone or an old season ages out. The pictures live in
 * `engine/pixel/scenery/scenes.ts` (a test keeps the ids in step).
 */
import { activeDays, longestDayRun, maxPerDay, type AchievementContext } from './achievements'

export interface SceneMilestone {
  scene: string
  name: string
  /** Human-readable goal, shown on locked backgrounds. */
  milestone: string
  goal: number
  progress: (c: AchievementContext) => number
}

export const DEFAULT_SCENE_ID = 'meadow'

const harderThan = (c: AchievementContext, difficulty: number) => c.fruits.filter((f) => f.difficulty >= difficulty).length

/** Ordered roughly by effort; this is also the picker order. */
export const SCENE_LADDER: readonly SceneMilestone[] = [
  { scene: 'meadow', name: 'Meadow', milestone: 'Where every tree starts', goal: 0, progress: () => 0 },
  { scene: 'lakeside', name: 'Lakeside', milestone: 'Root 5 fruits', goal: 5, progress: (c) => c.fruits.length },
  { scene: 'beach', name: 'Palm Beach', milestone: 'Finish 3 tasks in one day', goal: 3, progress: maxPerDay },
  { scene: 'autumn', name: 'Autumn Woods', milestone: 'Complete tasks on 5 different days', goal: 5, progress: activeDays },
  { scene: 'misty_pines', name: 'Misty Pines', milestone: 'Reach canopy stage 4', goal: 4, progress: (c) => c.bestStage },
  { scene: 'snowfield', name: 'Snowfield', milestone: 'Complete tasks 4 days in a row', goal: 4, progress: longestDayRun },
  { scene: 'desert', name: 'Desert', milestone: 'Root 25 fruits', goal: 25, progress: (c) => c.fruits.length },
  { scene: 'alpine', name: 'Alpine Valley', milestone: 'Reach canopy stage 7', goal: 7, progress: (c) => c.bestStage },
  { scene: 'torii', name: 'Blossom Shrine', milestone: 'Archive your first season', goal: 1, progress: (c) => c.seasonsArchived },
  { scene: 'bamboo', name: 'Bamboo Grove', milestone: 'Complete tasks on 15 different days', goal: 15, progress: activeDays },
  { scene: 'city', name: 'City Park', milestone: 'Finish 8 tasks in one day', goal: 8, progress: maxPerDay },
  { scene: 'savanna', name: 'Savanna', milestone: 'Unlock 4 tree species', goal: 4, progress: (c) => c.speciesUnlocked },
  { scene: 'mushrooms', name: 'Mushroom Hollow', milestone: 'Finish 10 tasks of difficulty 7 or more', goal: 10, progress: (c) => harderThan(c, 7) },
  { scene: 'sky_isles', name: 'Sky Isles', milestone: 'Grow a World Tree (stage 10)', goal: 10, progress: (c) => c.bestStage },
  { scene: 'ruins', name: 'Old Ruins', milestone: 'Archive 3 seasons', goal: 3, progress: (c) => c.seasonsArchived },
  { scene: 'volcano', name: 'Volcano', milestone: 'Finish 5 tasks of difficulty 10', goal: 5, progress: (c) => harderThan(c, 10) },
  { scene: 'crystal_cave', name: 'Crystal Cave', milestone: 'Complete tasks on 45 different days', goal: 45, progress: activeDays },
  { scene: 'moon', name: 'The Moon', milestone: 'Root 200 fruits', goal: 200, progress: (c) => c.fruits.length },
]

const KNOWN: ReadonlySet<string> = new Set(SCENE_LADDER.map((m) => m.scene))

export function sceneName(id: string): string {
  return SCENE_LADDER.find((m) => m.scene === id)?.name ?? SCENE_LADDER[0].name
}

/** Backgrounds whose milestone is met by this history (the meadow always). */
export function evaluateSceneUnlocks(c: AchievementContext): string[] {
  return SCENE_LADDER.filter((m) => m.progress(c) >= m.goal).map((m) => m.scene)
}

export interface SceneStatus {
  scene: string
  name: string
  milestone: string
  unlocked: boolean
  /** Clamped to goal, for "3 / 25" displays. */
  value: number
  goal: number
}

export function sceneStatuses(c: AchievementContext, unlocked: ReadonlySet<string>): SceneStatus[] {
  return SCENE_LADDER.map((m) => {
    const met = m.progress(c)
    const isUnlocked = unlocked.has(m.scene) || met >= m.goal
    return { scene: m.scene, name: m.name, milestone: m.milestone, unlocked: isUnlocked, value: isUnlocked ? m.goal : Math.max(0, Math.floor(met)), goal: m.goal }
  })
}

/** Repair a saved background id. */
export function sanitizeScene(raw: unknown): string {
  return typeof raw === 'string' && KNOWN.has(raw) ? raw : DEFAULT_SCENE_ID
}

/** Repair a saved unlock list: known ids only, in ladder order, meadow always. */
export function sanitizeSceneUnlocks(raw: unknown): string[] {
  const ids = new Set(Array.isArray(raw) ? raw : [])
  return SCENE_LADDER.map((m) => m.scene).filter((id) => id === DEFAULT_SCENE_ID || ids.has(id))
}
