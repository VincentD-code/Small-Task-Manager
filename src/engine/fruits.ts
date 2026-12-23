import type { Difficulty, TaskFruit, TreeStage } from '../domain/types'
import { hueToHex, spectrumFor } from '../domain/difficulty-spectrum'
import { GROUND_Y, TRUNK_X } from './tree-growth'
import { viewTransform } from './render/style'

/**
 * A completed task hanging from the tree. One fruit per completion —
 * repeating tasks grow a new fruit every cycle. Fruits survive task
 * deletion (the garden remembers) but un-completing removes the latest
 * fruit for that task (honest state).
 */
export type { TaskFruit } from '../domain/types'

export interface FruitMark {
  fruitId: string
  /** Host branch tip (for reveal-gating + sway phase). */
  tipId: number
  x: number
  y: number
  color: number
  size: number
  shape: 'dot' | 'leaf' | 'diamond' | 'star'
  glow: boolean
}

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
export function growthPointsFor(fruits: Pick<TaskFruit, 'difficulty'>[], carry = 0): number {
  let total = clampCarry(carry)
  for (const f of fruits) total += spectrumFor(f.difficulty).growth
  return total
}

/**
 * Canopy stage for completed fruits (monotonic; the tree never shrinks):
 * the highest stage whose quadratic threshold the points reach, capped
 * at World Tree.
 */
export function targetStageForFruits(fruits: Pick<TaskFruit, 'difficulty'>[], carry = 0): TreeStage {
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
export function pointsToNextStage(fruits: Pick<TaskFruit, 'difficulty'>[], carry = 0): number {
  const stage = targetStageForFruits(fruits, carry)
  if (stage >= MAX_TREE_STAGE) return 0
  return Math.max(0, pointsForStage(stage + 1) - growthPointsFor(fruits, carry))
}

/**
 * Easiest difficulty whose single completion covers `points` (null when even
 * a D10 falls short — several hard tasks needed). Powers the progress hint.
 */
export function minDifficultyForPoints(points: number): Difficulty | null {
  if (!Number.isFinite(points) || points <= 0) return 1
  for (let d = 1; d <= 10; d++) {
    if (spectrumFor(d as Difficulty).growth >= points) return d as Difficulty
  }
  return null
}

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Pure derivation of fruit positions — never persisted. Each fruit is
 * assigned round-robin to an eligible branch tip (above the ground fringe,
 * ordered by completion time), then offset along a golden-angle spiral so
 * same-tip fruits fan out instead of stacking. Deterministic in fruit id.
 * Shared by the Pixi renderer and the 2D archive thumbnails.
 */
export function deriveFruitMarks(
  nodes: { id: number; x: number; y: number; isTip?: boolean; parentId?: number | null }[],
  seed: number,
  fruits: Pick<TaskFruit, 'id' | 'difficulty'>[],
): FruitMark[] {
  if (fruits.length === 0) return []
  const ordered = [...fruits].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const markFor = (
    fruit: (typeof ordered)[number],
    i: number,
    tip: { id: number; x: number; y: number },
    per: number,
  ): FruitMark => {
    const h1 = hashStr(fruit.id) ^ (seed >>> 0)
    const angle = ((h1 % 628) / 100) + (Math.floor(i / per) % 8) * 0.785398
    const ring = Math.floor(i / per)
    const gap = 1.2 + ring * 1.6
    const spec = spectrumFor(fruit.difficulty)
    // Clamp into the world: fringe tips + ring gaps must not push fruits
    // under the soil or off the canvas edges.
    const x = Math.min(100, Math.max(0, tip.x + Math.cos(angle) * gap))
    const y = Math.min(GROUND_Y - 1, Math.max(0, tip.y + Math.sin(angle) * gap * 0.7))
    return {
      fruitId: fruit.id,
      tipId: tip.id,
      x,
      y,
      color: hueToHex(spec.hue),
      size: spec.size,
      shape: spec.shape,
      glow: spec.glow,
    }
  }
  const tips = nodes.filter(
    (n) => n.isTip !== false && Number.isFinite(n.x) && Number.isFinite(n.y) && n.y < GROUND_Y - 4,
  )
  if (tips.length > 0) {
    return ordered.map((fruit, i) => markFor(fruit, i, tips[i % tips.length], tips.length))
  }
  // Seed (or tipless) tree: hang fruits around the trunk top so the very
  // first completion is visible — a planted promise, not an empty screen.
  const trunkTip = { id: nodes[0]?.id ?? 0, x: TRUNK_X, y: GROUND_Y - 16 }
  return ordered.map((fruit, i) => markFor(fruit, i, trunkTip, 8))
}

/**
 * Fruit under a point on the canvas (CSS pixels relative to its top-left),
 * plus that fruit's own position on screen for anchoring a label. Shared by
 * tap-to-inspect and hover labels so both agree. Null on a miss.
 */
export function fruitAtScreenPoint(
  marks: FruitMark[],
  px: number,
  py: number,
  width: number,
  height: number,
): { mark: FruitMark; x: number; y: number } | null {
  if (marks.length === 0 || !(width > 0) || !(height > 0)) return null
  const t = viewTransform(width, height)
  const mark = nearestFruitMark(marks, (px - t.ox) / t.s, (py - t.oy) / t.s)
  return mark ? { mark, x: mark.x * t.s + t.ox, y: mark.y * t.s + t.oy } : null
}

/**
 * Nearest fruit to a world-space point (for tap-to-inspect). Hit radius is
 * the fruit's own size plus a flat padding so swaying fruits and touch
 * pointers stay tappable against the rest pose. Pure; screen→world mapping
 * lives with the caller (viewTransform inverse). Returns null on a miss.
 */
export function nearestFruitMark(
  marks: FruitMark[],
  worldX: number,
  worldY: number,
  scale = 1,
): FruitMark | null {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return null
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1
  let best: FruitMark | null = null
  let bestDist = Infinity
  for (const m of marks) {
    const radius = (m.size + 1.4) * s
    const d = Math.hypot(m.x - worldX, m.y - worldY)
    if (d <= radius && d < bestDist) {
      best = m
      bestDist = d
    }
  }
  return best
}
