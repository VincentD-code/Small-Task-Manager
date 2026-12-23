/**
 * Fruits on the pixel tree. Each fruit is anchored once, by its id, to a
 * branch that had fully grown when its task was completed (the growth
 * reached after it, in completion order), so it never moves as the tree
 * keeps growing, and it swings with that branch in the wind. Pure.
 */
import type { Difficulty, TaskFruit } from '../../domain/types'
import { hueToHex, spectrumFor } from '../../domain/difficulty-spectrum'
import { growthPointsFor } from '../fruits'
import { GROW_SPAN, type PixelSkeleton } from './skeleton'

/** Most fruits drawn on one tree (a season can hold far more tasks). */
export const MAX_PIXEL_FRUITS = 300

export interface PixelFruit {
  fruitId: string
  /** Segment whose end it hangs from. */
  seg: number
  difficulty: Difficulty
  color: number
  /** Radius in tree px. */
  size: number
}

function hashId(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
  return (h ^ (h >>> 13)) >>> 0
}

type FruitLike = Pick<TaskFruit, 'id' | 'difficulty' | 'completedAt'>

/**
 * Where every fruit hangs. Candidates are branch ends that carry leaves
 * (falling back to any branch for a sapling), in birth order; a fruit picks
 * among those fully grown by the growth reached after it.
 */
export function pixelFruitAnchors(skel: PixelSkeleton, fruits: readonly FruitLike[], carry = 0): PixelFruit[] {
  const ordered = fruits
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f.completedAt.localeCompare(b.f.completedAt) || a.i - b.i)
    .map(({ f }) => f)
  const leafy = [...new Set(skel.clumps.map((c) => c.seg))]
  const pool = (leafy.length > 0 ? leafy : skel.segments.map((s) => s.id))
    .map((id) => skel.segments[id])
    .filter((s) => s && s.depth >= (leafy.length > 0 ? 1 : 0))
    .sort((a, b) => a.birth - b.birth || a.id - b.id)
  const trunk = skel.segments.map((s) => s.id)
  const out: PixelFruit[] = []
  const taken: FruitLike[] = []
  for (const f of ordered) {
    taken.push(f)
    if (out.length >= MAX_PIXEL_FRUITS) continue
    const reached = growthPointsFor(taken, carry)
    // Binary search: how many candidates had fully grown by then.
    let lo = 0
    let hi = pool.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (pool[mid].birth + GROW_SPAN <= reached) lo = mid + 1
      else hi = mid
    }
    const h = hashId(f.id)
    let seg: number
    if (lo > 0) seg = pool[h % lo].id
    else {
      // Nothing leafy yet (a seedling): hang from the newest grown wood.
      const grown = trunk.filter((id) => skel.segments[id].birth + GROW_SPAN <= reached)
      seg = grown.length > 0 ? grown[grown.length - 1] : 0
    }
    const spec = spectrumFor(f.difficulty)
    out.push({ fruitId: f.id, seg, difficulty: f.difficulty, color: hueToHex(spec.hue), size: 1.3 + f.difficulty * 0.17 })
  }
  return out
}
