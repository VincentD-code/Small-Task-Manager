/**
 * The growth curve: what completed tasks are worth and which stage that
 * reaches. Where fruits hang on the tree is `pixel/fruits.ts`. Pure.
 */
import type { Difficulty, TaskFruit, TreeStage } from '../domain/types'
import { fruitGrowth } from '../domain/growth'

/** Diminishing thresholds: canopy stage s needs s² cumulative growth points
 * (1, 4, 9, …, 100). Early stages fly — any first task completes the
 * Sprout — while World Tree costs 100 pts (~100 D1s, ~20 D5s, ~10 D10s). */
export const MAX_TREE_STAGE = 10

export function pointsForStage(stage: number): number {
  const s = Math.min(MAX_TREE_STAGE, Math.max(0, Math.floor(stage) || 0))
  return s * s
}

/**
 * Overflow (review I-G1): points past World Tree carry into the next
 * season as a head start, at most CARRY_CAP (stage 4), so a new season
 * still begins small and long plans never waste effort.
 */
export const CARRY_CAP = 16

export function clampCarry(points: unknown): number {
  const n = typeof points === 'number' && Number.isFinite(points) ? Math.floor(points) : 0
  return Math.max(0, Math.min(CARRY_CAP, n))
}

/** Head start for the next season from a season's total points. */
export function carryOver(seasonPoints: number): number {
  return clampCarry(seasonPoints - pointsForStage(MAX_TREE_STAGE))
}

/** Total canopy growth points across completed fruits, plus any carry. */
export function growthPointsFor(fruits: readonly Pick<TaskFruit, 'difficulty' | 'minutes'>[], carry = 0): number {
  let total = clampCarry(carry)
  for (const f of fruits) total += fruitGrowth(f)
  return total
}

/**
 * Canopy stage for completed fruits (monotonic; the tree never shrinks):
 * the highest stage whose quadratic threshold the points reach, capped
 * at World Tree.
 */
export function targetStageForFruits(fruits: readonly Pick<TaskFruit, 'difficulty' | 'minutes'>[], carry = 0): TreeStage {
  return stageForPoints(growthPointsFor(fruits, carry))
}

/** Canopy stage a number of growth points reaches (0–10). */
export function stageForPoints(points: number): TreeStage {
  if (!Number.isFinite(points) || points <= 0) return 0
  let stage = 0
  while (stage < MAX_TREE_STAGE && pointsForStage(stage + 1) <= points) stage++
  return stage as TreeStage
}

/**
 * Growth points still needed for the next canopy stage (0 at World Tree).
 * Powers the "X pts to stage N" progress text.
 */
export function pointsToNextStage(fruits: readonly Pick<TaskFruit, 'difficulty' | 'minutes'>[], carry = 0): number {
  const stage = targetStageForFruits(fruits, carry)
  if (stage >= MAX_TREE_STAGE) return 0
  return Math.max(0, pointsForStage(stage + 1) - growthPointsFor(fruits, carry))
}

/**
 * Easiest difficulty whose single completion of about an hour covers `points` (null when even
 * a D10 falls short — several hard tasks needed). Powers the progress hint.
 */
export function minDifficultyForPoints(points: number): Difficulty | null {
  if (!Number.isFinite(points) || points <= 0) return 1
  for (let d = 1; d <= 10; d++) {
    if (fruitGrowth({ difficulty: d }) >= points) return d as Difficulty
  }
  return null
}
