/**
 * Time-lapse planning (review I-V2): replay a season from the seed to its
 * last fruit. Growth is seeded and advances one stage at a time, so
 * regrowing from `createNewTree(species, seed)` reproduces the real tree;
 * fruits join in completion order. Pure and capped.
 */
import type { TaskFruit } from '../domain/types'
import { advanceTreeToStage, createNewTree, type GrowthNode } from './tree-growth'
import { growthPointsFor, targetStageForFruits } from './fruits'

/** Most frames a time-lapse holds, however many fruits the season had. */
export const MAX_TIMELAPSE_FRAMES = 120

export interface TimelapseFrame {
  /** Tree stage shown in this frame. */
  stage: number
  /** How many fruits (in completion order) are on the tree. */
  fruitCount: number
  /** Completion time of the newest fruit, or null for the opening frame. */
  at: string | null
}

type FruitLike = Pick<TaskFruit, 'id' | 'difficulty' | 'completedAt'>

/** Fruits in completion order (stable for equal times). */
export function fruitsInOrder<T extends FruitLike>(fruits: readonly T[]): T[] {
  return fruits
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f.completedAt.localeCompare(b.f.completedAt) || a.i - b.i)
    .map(({ f }) => f)
}

/**
 * One frame per fruit (plus the opening one), stages never above
 * `finalStage`, and the last frame always shows the season as it ended.
 * Over the cap, frames are sampled evenly but every stage change is kept.
 */
export function planTimelapse(fruits: readonly FruitLike[], finalStage: number, carry = 0): TimelapseFrame[] {
  const ordered = fruitsInOrder(fruits)
  const cap = Math.max(0, Math.min(10, Math.floor(finalStage) || 0))
  const all: TimelapseFrame[] = [{ stage: Math.min(cap, targetStageForFruits([], carry)), fruitCount: 0, at: null }]
  for (let i = 0; i < ordered.length; i++) {
    all.push({ stage: Math.min(cap, targetStageForFruits(ordered.slice(0, i + 1), carry)), fruitCount: i + 1, at: ordered[i].completedAt })
  }
  all[all.length - 1] = { ...all[all.length - 1], stage: cap }
  if (all.length <= MAX_TIMELAPSE_FRAMES) return all

  const keep = new Set<number>([0, all.length - 1])
  for (let i = 1; i < all.length; i++) if (all[i].stage !== all[i - 1].stage) keep.add(i)
  const room = MAX_TIMELAPSE_FRAMES - keep.size
  if (room > 0) {
    const step = (all.length - 1) / (room + 1)
    for (let k = 1; k <= room; k++) keep.add(Math.round(k * step))
  }
  // slice: stage changes are at most 10, so the cap holds; this guards it.
  return [...keep].sort((a, b) => a - b).slice(0, MAX_TIMELAPSE_FRAMES).map((i) => all[i])
}

/**
 * Growth points for each frame (pixel tree): the points reached after the
 * frame's fruits, never above the season's final points, which the last
 * frame always shows.
 */
export function framePoints(frames: readonly TimelapseFrame[], ordered: readonly FruitLike[], finalPoints: number, carry = 0): number[] {
  const final = Math.max(0, Math.min(100, finalPoints))
  return frames.map((f, i) =>
    i === frames.length - 1 ? final : Math.min(final, growthPointsFor([...ordered.slice(0, f.fruitCount)], carry)),
  )
}

/** The tree's nodes at every stage 0..finalStage, regrown from its seed. */
export function nodesByStage(species: string, seed: number, finalStage: number): GrowthNode[][] {
  const cap = Math.max(0, Math.min(10, Math.floor(finalStage) || 0))
  let tree = createNewTree(species, seed)
  const out: GrowthNode[][] = [tree.nodes]
  for (let s = 1; s <= cap; s++) {
    tree = advanceTreeToStage(tree, s).state
    out.push(tree.nodes)
  }
  return out
}
