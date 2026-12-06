/**
 * Achievements: pure definitions evaluated over a history snapshot. The
 * achievement store keeps unlock dates monotonically (current task streaks
 * reset and the Grove drops seasons past 12, so progress alone can regress;
 * an earned achievement never does).
 */

export interface AchievementContext {
  /** Every visible fruit: current season + Grove archive. */
  fruits: readonly { difficulty: number; completedAt: string }[]
  seasonsArchived: number
  /** Best canopy stage over visible seasons (incl. current). */
  bestStage: number
  /** Best current streak across tasks. */
  bestStreak: number
  speciesUnlocked: number
  speciesTotal: number
}

export interface Achievement {
  id: string
  name: string
  description: string
  goal: number
  progress: (c: AchievementContext) => number
}

function localDay(iso: string): string | null {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function maxPerDay(c: AchievementContext): number {
  const per = new Map<string, number>()
  for (const f of c.fruits) {
    const k = localDay(f.completedAt)
    if (k) per.set(k, (per.get(k) ?? 0) + 1)
  }
  return Math.max(0, ...per.values())
}

function activeDays(c: AchievementContext): number {
  const days = new Set<string>()
  for (const f of c.fruits) {
    const k = localDay(f.completedAt)
    if (k) days.add(k)
  }
  return days.size
}

const distinctDifficulties = (c: AchievementContext) => new Set(c.fruits.map((f) => Math.round(f.difficulty))).size
const hardCount = (c: AchievementContext) => c.fruits.filter((f) => f.difficulty >= 10).length

/** Display order: roughly the order a player meets them. */
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first-fruit', name: 'First Fruit', description: 'Root your first fruit', goal: 1, progress: (c) => c.fruits.length },
  { id: 'taking-root', name: 'Taking Root', description: 'Reach canopy stage 3', goal: 3, progress: (c) => c.bestStage },
  { id: 'habit-forming', name: 'Habit Forming', description: 'Reach a 3-day streak on a task', goal: 3, progress: (c) => c.bestStreak },
  { id: 'orchard-keeper', name: 'Orchard Keeper', description: 'Root 10 fruits', goal: 10, progress: (c) => c.fruits.length },
  { id: 'busy-bee', name: 'Busy Bee', description: 'Root 5 fruits in one day', goal: 5, progress: maxPerDay },
  { id: 'radiant', name: 'Radiant', description: 'Complete a difficulty 10 task', goal: 1, progress: hardCount },
  { id: 'week-strong', name: 'Week Strong', description: 'Reach a 7-day streak on a task', goal: 7, progress: (c) => c.bestStreak },
  { id: 'turn-of-seasons', name: 'Turn of Seasons', description: 'Archive your first season', goal: 1, progress: (c) => c.seasonsArchived },
  { id: 'full-spectrum', name: 'Full Spectrum', description: 'Root a fruit of every difficulty, 1 to 10', goal: 10, progress: distinctDifficulties },
  { id: 'world-tree', name: 'World Tree', description: 'Grow a tree to canopy stage 10', goal: 10, progress: (c) => c.bestStage },
  { id: 'devoted', name: 'Devoted', description: 'Complete tasks on 30 different days', goal: 30, progress: activeDays },
  { id: 'hundredfold', name: 'Hundredfold', description: 'Root 100 fruits', goal: 100, progress: (c) => c.fruits.length },
  { id: 'botanist', name: 'Botanist', description: 'Unlock 5 tree species', goal: 5, progress: (c) => c.speciesUnlocked },
  { id: 'grove-tender', name: 'Grove Tender', description: 'Archive 5 seasons', goal: 5, progress: (c) => c.seasonsArchived },
  { id: 'unbroken', name: 'Unbroken', description: 'Reach a 30-day streak on a task', goal: 30, progress: (c) => c.bestStreak },
  { id: 'arboretum', name: 'Arboretum', description: 'Unlock every tree species', goal: 1, progress: (c) => (c.speciesTotal > 0 && c.speciesUnlocked >= c.speciesTotal ? 1 : 0) },
]

export const ACHIEVEMENT_IDS: ReadonlySet<string> = new Set(ACHIEVEMENTS.map((a) => a.id))

export function evaluateAchievements(c: AchievementContext): string[] {
  return ACHIEVEMENTS.filter((a) => a.progress(c) >= a.goal).map((a) => a.id)
}

export interface AchievementStatus {
  id: string
  name: string
  description: string
  /** ISO date of the unlock, or null while locked. */
  unlockedAt: string | null
  value: number
  goal: number
}

export function achievementStatuses(c: AchievementContext, unlocked: Readonly<Record<string, string>>): AchievementStatus[] {
  return ACHIEVEMENTS.map((a) => {
    const at = unlocked[a.id] ?? null
    return {
      id: a.id,
      name: a.name,
      description: a.description,
      unlockedAt: at,
      value: at ? a.goal : Math.min(a.goal, Math.max(0, Math.floor(a.progress(c)))),
      goal: a.goal,
    }
  })
}

export function achievementName(id: string): string {
  return ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id
}

/** Build the context from store state (pure; mirrors the stores' shapes). */
export function achievementContextFrom(input: {
  currentFruits: readonly { difficulty: number; completedAt: string }[]
  archive: readonly { finalGrowthStage: number; fruits?: readonly { difficulty: number; completedAt: string }[] }[]
  generation: number
  currentStage: number
  tasks: readonly { streakCount: number }[]
  speciesUnlocked: number
  speciesTotal: number
}): AchievementContext {
  return {
    fruits: [...input.archive.flatMap((a) => a.fruits ?? []), ...input.currentFruits],
    seasonsArchived: Math.max(input.generation, input.archive.length),
    bestStage: Math.max(input.currentStage, ...input.archive.map((a) => a.finalGrowthStage), 0),
    bestStreak: Math.max(0, ...input.tasks.map((t) => (Number.isFinite(t.streakCount) ? t.streakCount : 0))),
    speciesUnlocked: input.speciesUnlocked,
    speciesTotal: input.speciesTotal,
  }
}
