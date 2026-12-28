/**
 * Pure repair helpers for anything loaded from storage or files. The stores
 * and the importer share these so the same input is repaired the same way
 * everywhere (review E11: there were five difficulty clamps).
 */
import type { Difficulty, TaskFruit } from './types'

/** Size cap for JSON files the user loads (backups and task imports). */
export const MAX_JSON_FILE_BYTES = 20 * 1024 * 1024

export function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
}

/** The objects in a list; anything else (or no list) is dropped. */
export function asRecords(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null && !Array.isArray(e)) : []
}

export function toFiniteNumber(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

/** Integer clamp with fallback for non-finite input. */
export function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return Math.min(max, Math.max(min, Math.floor(toFiniteNumber(v, fallback))))
}

/** Task difficulty: integer 1–10 (non-finite → 1). */
export function clampDifficulty(n: unknown): Difficulty {
  return clampInt(n, 1, 10, 1) as Difficulty
}

/** Most fruits kept per list (a season or one Grove entry). */
export const MAX_FRUITS_PER_LIST = 5000

/** v20: the time a fruit's task took, at most a week; left out when unknown. */
export function fruitMinutes(raw: unknown): { minutes?: number } {
  const minutes = typeof raw === 'number' ? clampInt(raw, 0, 10080, 0) : 0
  return minutes > 0 ? { minutes } : {}
}

/** v21: growth given to earlier seasons (a task is worth at most 30); left out when none. */
export function earlierGrowth(raw: unknown): { grownEarlier?: number } {
  const grownEarlier = typeof raw === 'number' ? clampInt(raw, 0, 30, 0) : 0
  return grownEarlier > 0 ? { grownEarlier } : {}
}

/** One fruit, or null when it has no id or task id. */
export function sanitizeFruit(raw: unknown): TaskFruit | null {
  const r = asRecord(raw)
  if (typeof r.id !== 'string' || !r.id) return null
  if (typeof r.taskId !== 'string' || !r.taskId) return null
  return {
    id: r.id,
    taskId: r.taskId,
    taskName: typeof r.taskName === 'string' ? r.taskName : 'Untitled',
    difficulty: clampDifficulty(r.difficulty),
    completedAt: typeof r.completedAt === 'string' ? r.completedAt : new Date().toISOString(),
    ...fruitMinutes(r.minutes),
    ...earlierGrowth(r.grownEarlier),
  }
}

/** A list of fruits: bad entries dropped, capped at MAX_FRUITS_PER_LIST. */
export function sanitizeFruits(raw: unknown): TaskFruit[] {
  if (!Array.isArray(raw)) return []
  return raw
    .slice(0, MAX_FRUITS_PER_LIST)
    .map(sanitizeFruit)
    .filter((f): f is TaskFruit => f !== null)
}
