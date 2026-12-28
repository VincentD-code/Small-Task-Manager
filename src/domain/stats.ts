/**
 * Pure statistics over fruit history (current season + Grove archive).
 * No store access: callers pass state in, tests pass fixtures.
 * History covers every season: current, Grove and older (pastSeasons).
 */

import { localDayKey } from './dates'
import { fruitGrowth } from './growth'

export interface StatFruit {
  id: string
  taskId: string
  taskName: string
  difficulty: number
  completedAt: string
  minutes?: number
  grownEarlier?: number
}

export interface StatSeason {
  generation: number
  species: string
  stage: number
  fruits: readonly StatFruit[]
  /** ms epoch; null for the current (still open) season. */
  archivedAt: number | null
  /** Season goal name (I-G3), if any. */
  name?: string
}

const DAY_MS = 86_400_000

function timeOf(f: StatFruit): number {
  const t = Date.parse(f.completedAt)
  return Number.isFinite(t) ? t : NaN
}

/** Local-time Monday 00:00 of the week containing `t`. */
export function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  const dow = (d.getDay() + 6) % 7 // Monday = 0
  d.setDate(d.getDate() - dow)
  return d.getTime()
}

export interface WeekBucket {
  /** Local Monday 00:00, ms epoch. */
  start: number
  fruits: number
  points: number
}

/** The last `weeks` calendar weeks (oldest first), including the current one. */
export function fruitsPerWeek(fruits: readonly StatFruit[], now: number, weeks = 12): WeekBucket[] {
  const current = weekStart(now)
  const buckets: WeekBucket[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    // Step by calendar date (not 7*DAY_MS) so DST shifts never skew buckets.
    const d = new Date(current)
    d.setDate(d.getDate() - i * 7)
    buckets.push({ start: d.getTime(), fruits: 0, points: 0 })
  }
  const index = new Map(buckets.map((b, i) => [b.start, i]))
  for (const f of fruits) {
    const t = timeOf(f)
    if (!Number.isFinite(t) || t > now + DAY_MS) continue
    const i = index.get(weekStart(t))
    if (i === undefined) continue
    buckets[i].fruits += 1
    buckets[i].points += fruitGrowth(f)
  }
  return buckets
}

/** Count per difficulty 1–10 (index 0 = difficulty 1). */
export function difficultyHistogram(fruits: readonly StatFruit[]): number[] {
  const out = Array.from({ length: 10 }, () => 0)
  for (const f of fruits) {
    const d = Math.min(10, Math.max(1, Math.round(f.difficulty)))
    out[d - 1] += 1
  }
  return out
}

/** Hardest completions: one row per task (its hardest, latest completion). */
export function hardestTasks(fruits: readonly StatFruit[], limit = 5): StatFruit[] {
  const best = new Map<string, StatFruit>()
  for (const f of fruits) {
    const prev = best.get(f.taskId)
    if (!prev || f.difficulty > prev.difficulty || (f.difficulty === prev.difficulty && timeOf(f) > timeOf(prev))) {
      best.set(f.taskId, f)
    }
  }
  return [...best.values()]
    .sort((a, b) => b.difficulty - a.difficulty || (timeOf(b) || 0) - (timeOf(a) || 0))
    .slice(0, limit)
}

const growthOf = (fruits: readonly StatFruit[]) => fruits.reduce((a, f) => a + fruitGrowth(f), 0)
const averageDifficulty = (fruits: readonly StatFruit[]) => (fruits.length > 0 ? fruits.reduce((a, f) => a + f.difficulty, 0) / fruits.length : null)

export interface SeasonSummaryRow {
  generation: number
  species: string
  stage: number
  fruits: number
  points: number
  avgDifficulty: number | null
  hardest: StatFruit | null
  current: boolean
  archivedAt: number | null
  name: string
}

export function seasonSummaries(seasons: readonly StatSeason[]): SeasonSummaryRow[] {
  return seasons.map((s) => {
    return {
      generation: s.generation,
      species: s.species,
      stage: s.stage,
      fruits: s.fruits.length,
      points: growthOf(s.fruits),
      avgDifficulty: averageDifficulty(s.fruits),
      hardest: hardestTasks(s.fruits, 1)[0] ?? null,
      current: s.archivedAt === null,
      archivedAt: s.archivedAt,
      name: s.name ?? '',
    }
  })
}

export interface Totals {
  fruits: number
  points: number
  avgDifficulty: number | null
  seasons: number
  worldTrees: number
  /** Distinct local days with at least one completion. */
  activeDays: number
}

export function totals(seasons: readonly StatSeason[], seasonsArchived: number): Totals {
  const all = seasons.flatMap((s) => s.fruits)
  const days = new Set<string>()
  for (const f of all) {
    const t = timeOf(f)
    if (!Number.isFinite(t)) continue
    days.add(localDayKey(t))
  }
  return {
    fruits: all.length,
    points: growthOf(all),
    avgDifficulty: averageDifficulty(all),
    seasons: Math.max(seasonsArchived, seasons.filter((s) => s.archivedAt !== null).length),
    worldTrees: seasons.filter((s) => s.stage >= 10).length,
    activeDays: days.size,
  }
}

/** Archive (newest first, as stored) + current season → oldest-first seasons. */
export function seasonsFrom(
  archive: readonly { generation: number; species: string; finalGrowthStage: number; fruits?: readonly StatFruit[]; archivedAt: number; goal?: { name: string } | null }[],
  current: { generation: number; species: string; stage: number; fruits: readonly StatFruit[]; name?: string },
): StatSeason[] {
  const past = [...archive]
    .sort((a, b) => a.archivedAt - b.archivedAt)
    .map((a) => ({ generation: a.generation, species: a.species, stage: a.finalGrowthStage, fruits: a.fruits ?? [], archivedAt: a.archivedAt, name: a.goal?.name ?? '' }))
  return [...past, { ...current, archivedAt: null }]
}
