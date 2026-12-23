import type { Task } from './types'
import { addDays, localDayKey } from './dates'
import { spectrumFor } from './difficulty-spectrum'
import { weekStart, type StatFruit } from './stats'

/** Reflections: one line per week, keyed by the week's Monday day key. */
export const MAX_REFLECTION_CHARS = 200
export const MAX_REFLECTIONS = 520 // ten years of weeks

export interface WeeklyReview {
  /** Monday of this week (local day key). */
  weekKey: string
  lastWeekKey: string
  fruits: number
  points: number
  lastWeekFruits: number
  activeDays: number
  hardest: { taskName: string; difficulty: number } | null
  /** Tasks whose streak (2+ days) was extended this week. */
  streaksKept: number
  bestStreak: { taskName: string; days: number } | null
}

/** The week so far (Monday to now), with last week for comparison. */
export function weeklyReview(fruits: readonly StatFruit[], tasks: readonly Task[], now: number): WeeklyReview {
  const start = weekStart(now)
  const weekKey = localDayKey(start)
  const lastWeekKey = addDays(weekKey, -7)
  const lastStart = weekStart(start - 1)
  const thisWeek: StatFruit[] = []
  let lastWeekFruits = 0
  for (const f of fruits) {
    const t = Date.parse(f.completedAt)
    if (!Number.isFinite(t)) continue
    if (t >= start && t <= now) thisWeek.push(f)
    else if (t >= lastStart && t < start) lastWeekFruits++
  }
  let hardest: WeeklyReview['hardest'] = null
  for (const f of thisWeek) {
    if (!hardest || f.difficulty > hardest.difficulty) hardest = { taskName: f.taskName, difficulty: f.difficulty }
  }
  const kept = tasks.filter((t) => t.streakCount > 1 && t.lastStreakDay !== null && t.lastStreakDay >= weekKey)
  const best = kept.reduce<Task | null>((b, t) => (!b || t.streakCount > b.streakCount ? t : b), null)
  return {
    weekKey,
    lastWeekKey,
    fruits: thisWeek.length,
    points: thisWeek.reduce((sum, f) => sum + spectrumFor(f.difficulty).growth, 0),
    lastWeekFruits,
    activeDays: new Set(thisWeek.map((f) => localDayKey(Date.parse(f.completedAt)))).size,
    hardest,
    streaksKept: kept.length,
    bestStreak: best ? { taskName: best.name, days: best.streakCount } : null,
  }
}

/** Keep reflections bounded: trimmed one-liners, newest weeks kept. */
export function sanitizeReflections(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'string' && v.trim() !== '')
    .map(([k, v]) => [k, cleanReflection(v as string)] as const)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, MAX_REFLECTIONS)
  return Object.fromEntries(entries)
}

export function cleanReflection(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_REFLECTION_CHARS)
}
