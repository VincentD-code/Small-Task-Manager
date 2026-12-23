/**
 * Pixel-tree generator (docs/briefs/pixel-tree-brief.md, "How it is
 * procedural"). Grows the full-size skeleton once from (recipe, seed):
 * limbs of short segments that wander, reach for the light and droop; buds
 * that break into side limbs; limbs that fork or stop; leaf clumps at tips
 * and along outer twigs. Every segment records when it grew; sorting by
 * that time and taking the running total of wood gives each segment and
 * clump a **birth value in growth points (0–100)**, which is what makes the
 * growth continuous. Pure, seeded and capped.
 */
import { SeededRandom } from '../growth/rng'
import type { PixelRecipe } from './recipes'

/** Segment length (px at the 200 px reference height). */
export const SEG_LEN = 3
/** Hard caps (derivation rule: every mark type has one). */
export const MAX_PIXEL_SEGMENTS = 1600
export const MAX_PIXEL_CLUMPS = 400
/** Points over which a newborn segment reaches full length. */
export const GROW_SPAN = 2.5
/** Points over which a leaf clump opens from bud to full. */
export const CLUMP_SPAN = 2

const MAX_ANGLE = Math.PI * 0.97

export interface PixelSegment {
  id: number
  /** Parent segment id, or -1 for the trunk's first segment. */
  parent: number
  depth: number
  /** Rest angle relative to the parent's (rad, 0 = straight on). */
  rel: number
  /** Rest angle from straight up (rad, + = right). */
  abs: number
  length: number
  /** Growth points at which it starts to grow. */
  birth: number
  /** True if any segment continues from or branches off this one. */
  hasChildren: boolean
  /** Height of its start in the full-grown rest pose (px), for trunk shape. */
  restY: number
}

export interface PixelClump {
  id: number
  /** Segment whose end it sits on. */
  seg: number
  /** Radius (px). */
  size: number
  birth: number
  /** Seeded 0..1 for shape variation. */
  shape: number
}

export interface PixelSkeleton {
  species: string
  seed: number
  segments: PixelSegment[]
  clumps: PixelClump[]
}

interface RawSeg {
  parent: number
  depth: number
  abs: number
  length: number
  t: number
}

interface RawClump {
  seg: number
  size: number
  t: number
  shape: number
}

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const clampAngle = (a: number) => Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, a))

export function generateSkeleton(recipe: PixelRecipe, seed: number): PixelSkeleton {
  const rng = new SeededRandom((seed ^ hashString(recipe.id)) >>> 0)
  const segs: RawSeg[] = []
  const clumps: RawClump[] = []
  const full = () => segs.length >= MAX_PIXEL_SEGMENTS

  // Clumps are thinned evenly to the cap at the end, never cut off by order.
  const addClump = (seg: number, size: number, t: number) => {
    clumps.push({ seg, size, t, shape: rng.next() })
  }
  // Breadth-first: limbs wait in a queue, so when the segment cap is reached
  // it trims the finest twigs everywhere instead of one whole side.
  const queue: { parent: number; angle: number; length: number; depth: number; t0: number; leader: boolean }[] = []
  const spawn = (parent: number, angle: number, length: number, depth: number, t0: number, leader: boolean) => {
    queue.push({ parent, angle, length, depth, t0, leader })
  }

  /**
   * Grow one limb from `parent`'s end: a chain of segments, buds breaking
   * into side limbs along it, then a fork or a stop at its end.
   */
  const limb = (parent: number, startAngle: number, length: number, depth: number, t0: number, isLeader: boolean): void => {
    if (full() || length < SEG_LEN * 0.8) {
      if (parent >= 0) addClump(parent, recipe.clumpSize * 0.8, t0)
      return
    }
    const n = Math.max(1, Math.round(length / SEG_LEN))
    const vigor = Math.pow(recipe.vigorDecay, depth)
    const droopScale = recipe.maxDepth > 0 ? depth / recipe.maxDepth : 0
    let a = startAngle
    let t = t0
    let prev = parent
    let side = rng.next() < 0.5 ? -1 : 1
    let lastTier = 0
    for (let j = 0; j < n && !full(); j++) {
      // Bend: seeded wander, reach for the light, droop on outer wood.
      a += (rng.next() - 0.5) * 2 * recipe.wander
      a -= a * recipe.upBias
      if (!(isLeader && depth === 0)) a += (a === 0 ? side : Math.sign(a)) * recipe.droop * droopScale
      a = clampAngle(a)
      const segLen = length / n
      t += segLen / vigor
      segs.push({ parent: prev, depth, abs: a, length: segLen, t })
      const id = segs.length - 1
      prev = id

      const h = (j + 1) / n
      // Leaves along outer twigs (only past leafStart along the limb).
      if (depth >= recipe.leafDepth && depth > 0 && h >= (recipe.leafStart ?? 0) && rng.next() < recipe.leafChance) addClump(id, recipe.clumpSize * (0.6 + rng.next() * 0.3), t)

      // Conifer tiers: a ring of side limbs at regular spacing up the leader.
      const tier = recipe.tierSpacing ?? 0
      if (isLeader && depth === 0 && tier > 0) {
        const along = (j + 1) * (length / n)
        if (depth < recipe.maxDepth && h >= recipe.branchStart && j < n - 1 && along - lastTier >= tier * (0.85 + rng.next() * 0.3)) {
          lastTier = along
          const ring = Math.max(2, recipe.whorl ?? 2)
          const tierLen = Math.max(SEG_LEN * 2, length * recipe.decay * Math.pow(1 - h, recipe.coneExp))
          for (let w = 0; w < ring; w++) {
            const s = w % 2 === 0 ? -1 : 1
            // Limbs 3+ point toward or away from the viewer: drawn steeper and shorter.
            const front = w >= 2
            const ang = a + s * (recipe.branchAngle * (front ? 0.55 : 1) + (rng.next() - 0.5) * 2 * recipe.angleJitter)
            spawn(id, ang, tierLen * (front ? 0.55 : 0.85 + rng.next() * 0.3), depth + 1, t + SEG_LEN * 1.5 / vigor, false)
          }
        }
        continue
      }

      // Buds break into side limbs past branchStart.
      if (depth < recipe.maxDepth && h >= recipe.branchStart && j < n - 1 && rng.next() < recipe.budChance) {
        side = -side
        const childAngle = a + side * (recipe.branchAngle + (rng.next() - 0.5) * 2 * recipe.angleJitter)
        const childLen = isLeader
          ? Math.max(SEG_LEN * 2, length * recipe.decay * Math.pow(1 - h, recipe.coneExp) * (0.8 + rng.next() * 0.4))
          : length * recipe.decay * (0.7 + rng.next() * 0.4) * (1 - 0.35 * h)
        spawn(id, childAngle, childLen, depth + 1, t + SEG_LEN * 1.5 / vigor, false)
      }
    }

    // End of the limb: fork in two, or stop with a leaf clump.
    const canFork = depth < recipe.maxDepth && !full()
    const mustFork = depth === 0 && !recipe.leader
    if (canFork && (mustFork || rng.next() < recipe.forkChance)) {
      const spread = recipe.branchAngle * 0.7
      const len = length * recipe.decay * (isLeader ? 0.5 : 1)
      for (const s of [-1, 1]) {
        spawn(prev, a + s * (spread + (rng.next() - 0.5) * 2 * recipe.angleJitter), len * (0.85 + rng.next() * 0.3), depth + 1, t, false)
      }
    } else if (prev >= 0) {
      addClump(prev, recipe.clumpSize * (0.85 + rng.next() * 0.3), t)
    }
  }

  const lean = (rng.next() < 0.5 ? -1 : 1) * recipe.trunkLean * (0.5 + rng.next() * 0.5)
  spawn(-1, lean, recipe.trunkLength, 0, 0, recipe.leader)
  for (let q = 0; q < queue.length; q++) {
    const l = queue[q]
    limb(l.parent, l.angle, l.length, l.depth, l.t0, l.leader)
  }
  // Even thinning: keep tip clumps first, then every k-th of the rest.
  let kept = clumps
  if (clumps.length > MAX_PIXEL_CLUMPS) {
    const step = clumps.length / MAX_PIXEL_CLUMPS
    kept = Array.from({ length: MAX_PIXEL_CLUMPS }, (_, i) => clumps[Math.floor(i * step)])
  }

  // Birth values: order by growth time, running total of wood length.
  const order = segs.map((_, i) => i).sort((x, y) => segs[x].t - segs[y].t || x - y)
  const total = segs.reduce((sum, s) => sum + s.length, 0) || 1
  const birth = new Float64Array(segs.length)
  let cum = 0
  for (const i of order) {
    birth[i] = (100 - GROW_SPAN) * Math.pow(cum / total, recipe.gamma)
    cum += segs[i].length
  }
  // A child is never born before its parent (ties in time can reorder).
  for (let i = 0; i < segs.length; i++) {
    const p = segs[i].parent
    if (p >= 0 && birth[i] < birth[p]) birth[i] = birth[p]
  }

  const hasChildren = new Array<boolean>(segs.length).fill(false)
  for (const s of segs) if (s.parent >= 0) hasChildren[s.parent] = true

  const restTop = new Float64Array(segs.length)
  const restY = new Float64Array(segs.length)
  for (let i = 0; i < segs.length; i++) {
    const p = segs[i].parent
    restY[i] = p >= 0 ? restTop[p] : 0
    restTop[i] = restY[i] + Math.cos(segs[i].abs) * segs[i].length
  }
  const segments: PixelSegment[] = segs.map((s, i) => ({
    id: i,
    parent: s.parent,
    depth: s.depth,
    abs: s.abs,
    rel: s.parent >= 0 ? s.abs - segs[s.parent].abs : s.abs,
    length: s.length,
    birth: birth[i],
    hasChildren: hasChildren[i],
    restY: restY[i],
  }))
  const out: PixelClump[] = kept.map((c, i) => ({
    id: i,
    seg: c.seg,
    size: c.size,
    birth: Math.min(100 - CLUMP_SPAN, birth[c.seg] + GROW_SPAN * 0.9),
    shape: c.shape,
  }))
  return { species: recipe.id, seed, segments, clumps: out }
}
