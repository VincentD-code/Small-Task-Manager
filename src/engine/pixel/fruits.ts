/**
 * Fruits on the pixel tree. Each fruit is anchored once, by its id, to a
 * branch that had fully grown when its task was completed (the growth
 * reached after it, in completion order), so it never moves as the tree
 * keeps growing, and it swings with that branch in the wind. Pure.
 */
import type { Difficulty, TaskFruit } from '../../domain/types'
import { hueToHex, spectrumFor } from '../../domain/difficulty-spectrum'
import { growthPointsFor } from '../fruits'
import { GROW_SPAN, type PixelSegment, type PixelSkeleton } from './skeleton'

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

/** The bud of a focus session (at most one per tree). */
export interface PixelBud {
  /** Id its fruit will have. */
  id: string
  difficulty: Difficulty
  /** 0–1: how far it has swollen. */
  share: number
}

/** Pale, so a young bud stands out from the leaves. */
const BUD_COLOR = 0xeaf7b0

function hashId(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
  return (h ^ (h >>> 13)) >>> 0
}

type FruitLike = Pick<TaskFruit, 'id' | 'difficulty' | 'completedAt'>

type Pool = readonly PixelSegment[]

/**
 * Where fruits may hang: branch ends that carry leaves (falling back to any
 * branch for a sapling), in birth order.
 */
function fruitPool(skel: PixelSkeleton): Pool {
  const leafy = [...new Set(skel.clumps.map((c) => c.seg))]
  return (leafy.length > 0 ? leafy : skel.segments.map((s) => s.id))
    .map((id) => skel.segments[id])
    .filter((s) => s && s.depth >= (leafy.length > 0 ? 1 : 0))
    .sort((a, b) => a.birth - b.birth || a.id - b.id)
}

/** The segment fruit `id` hangs from: one fully grown at `reached` points. */
function anchorSeg(skel: PixelSkeleton, pool: Pool, id: string, reached: number): number {
  // Binary search: how many candidates had fully grown by then.
  let lo = 0
  let hi = pool.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (pool[mid].birth + GROW_SPAN <= reached) lo = mid + 1
    else hi = mid
  }
  if (lo > 0) return pool[hashId(id) % lo].id
  // Nothing leafy yet (a seedling): hang from the newest grown wood.
  return skel.segments.findLast((s) => s.birth + GROW_SPAN <= reached)?.id ?? 0
}

function hang(f: Pick<TaskFruit, 'id' | 'difficulty'>, seg: number): PixelFruit {
  const spec = spectrumFor(f.difficulty)
  return { fruitId: f.id, seg, difficulty: f.difficulty, color: hueToHex(spec.hue), size: 1.3 + f.difficulty * 0.17 }
}

/** Every fruit on its branch, fixed by the growth reached after it (completion order). */
export function pixelFruitAnchors(skel: PixelSkeleton, fruits: readonly FruitLike[], carry = 0): PixelFruit[] {
  const ordered = fruits
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f.completedAt.localeCompare(b.f.completedAt) || a.i - b.i)
    .map(({ f }) => f)
    .slice(0, MAX_PIXEL_FRUITS)
  const pool = fruitPool(skel)
  let reached = growthPointsFor([], carry)
  return ordered.map((f) => {
    reached += spectrumFor(f.difficulty).growth
    return hang(f, anchorSeg(skel, pool, f.id, reached))
  })
}

/** Tries before settling for a spot the fruit may leave again. */
const MAX_BUD_TRIES = 60

/**
 * An id for a new bud (`base`, or `base~n`) whose fruit will root on a
 * branch that has grown already, so bud and fruit hang in the same place.
 */
export function budIdFor(skel: PixelSkeleton, base: string, difficulty: Difficulty, earned: number, shown: number): string {
  const pool = fruitPool(skel)
  const reached = earned + spectrumFor(difficulty).growth
  for (let n = 0; n < MAX_BUD_TRIES; n++) {
    const id = n === 0 ? base : `${base}~${n}`
    if (skel.segments[anchorSeg(skel, pool, id, reached)].birth + GROW_SPAN <= shown) return id
  }
  return base
}

/**
 * The bud as a fruit to draw: small and pale at first, then swelling into
 * its fruit's size and colour. `earned` is what the season's fruits are
 * worth now, `shown` how far the tree has grown. It hangs where the fruit
 * will root; if that branch has yet to grow, on one that has.
 */
export function pixelBud(skel: PixelSkeleton, bud: PixelBud, earned: number, shown: number): PixelFruit {
  const pool = fruitPool(skel)
  const later = anchorSeg(skel, pool, bud.id, earned + spectrumFor(bud.difficulty).growth)
  const seg = skel.segments[later].birth + GROW_SPAN <= shown ? later : anchorSeg(skel, pool, bud.id, shown)
  const ripe = hang(bud, seg)
  const k = Math.max(0, Math.min(1, bud.share))
  const channel = (shift: number) => {
    const from = (BUD_COLOR >> shift) & 255
    return Math.round(from + (((ripe.color >> shift) & 255) - from) * k * k) << shift
  }
  return { ...ripe, size: ripe.size * (0.6 + 0.4 * k), color: channel(16) | channel(8) | channel(0) }
}
