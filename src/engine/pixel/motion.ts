/**
 * Small motion on top of the swaying branches: fruits that hang like
 * pendulums and pop in when they root, leaves that come loose in gusts (or
 * when the tree is shaken), and sparks for the hardest fruits. Pure state
 * and steps, seeded and capped; visual only, never saved. Tree space: root at
 * (0, 0), y up, px at the 200 px reference.
 */
import type { SeededRandom } from '../rng'
import type { PixelFruit } from './fruits'
import type { PixelPose } from './pose'
import type { PixelRecipe } from './recipes'
import type { PixelSkeleton } from './skeleton'
import { gustAt, windAt, type WindState } from './wind'

// ── Fruits ──

export interface FruitMotion {
  fruitId: string
  /** Swing angle from straight down (rad) and its speed. */
  swing: number
  swingV: number
  /** Seconds since it rooted; negative = still to come, Infinity = long there. */
  age: number
  /** Last pivot x and its speed, to feel the branch move. */
  px: number
  pvx: number
}

/** How long a fruit takes to pop in (s). */
export const POP_SECONDS = 0.7
/** Newly rooted fruits appear one after another, but all within this (s). */
const MAX_STAGGER = 1.2
const MAX_SWING = 1.1

/** Size of a fruit `age` seconds after rooting: overshoots once, settles at 1. */
export function popScale(age: number): number {
  if (age < 0) return 0
  if (age >= POP_SECONDS) return 1
  const k = age / POP_SECONDS
  return 1 - Math.exp(-5 * k) * Math.cos(k * 7.5) * (1 - k)
}

/**
 * Motion for the anchored fruits, in the same order. Fruits already in
 * `prev` keep moving; the others root after `delay` seconds when `known`
 * says they are new, or simply hang there.
 */
export function fruitMotions(
  anchors: readonly PixelFruit[],
  prev: readonly FruitMotion[],
  known: (id: string) => boolean,
  delay = 0,
): FruitMotion[] {
  const old = new Map(prev.map((m) => [m.fruitId, m]))
  const fresh = anchors.filter((a) => !old.has(a.fruitId) && !known(a.fruitId)).length
  const gap = fresh > 1 ? Math.min(0.15, MAX_STAGGER / (fresh - 1)) : 0
  let n = 0
  return anchors.map((a) => {
    const kept = old.get(a.fruitId)
    if (kept) return kept
    const age = known(a.fruitId) ? Infinity : -(delay + gap * n++)
    return { fruitId: a.fruitId, swing: 0, swingV: 0, age, px: NaN, pvx: 0 }
  })
}

/** Advance every fruit by `dt`; returns the indexes that rooted just now. */
export function stepFruits(motions: FruitMotion[], anchors: readonly PixelFruit[], pose: PixelPose, t: number, strength: number, dt: number): number[] {
  const rooted: number[] = []
  if (!(dt > 0)) return rooted
  for (let i = 0; i < motions.length; i++) {
    const m = motions[i]
    const a = anchors[i]
    if (!a) continue
    if (m.age < POP_SECONDS) {
      const before = m.age
      m.age += dt
      if (before <= 0 && m.age > 0) rooted.push(i)
    } else m.age = Infinity
    if (pose.grown[a.seg] === 0) {
      m.px = NaN
      continue
    }
    const x = pose.x1[a.seg]
    const v = Number.isFinite(m.px) ? (x - m.px) / dt : 0
    // The pivot's acceleration swings the fruit the other way; heavier
    // fruits are slower and catch less wind.
    const accel = Math.max(-400, Math.min(400, (v - m.pvx) / dt))
    m.px = x
    m.pvx = v
    const w2 = 60 / (0.6 + a.size * 0.4)
    m.swingV += (-w2 * Math.sin(m.swing) - 2.2 * m.swingV - accel * 0.06 + (windAt(x, t, strength) * 6) / a.size) * dt
    m.swing = Math.max(-MAX_SWING, Math.min(MAX_SWING, m.swing + m.swingV * dt))
  }
  return rooted
}

/** A fruit lands on its branch: push it (and, less and less, what carries it) down. */
export function kickBranch(wind: WindState, skel: PixelSkeleton, seg: number, amount: number): void {
  let id = seg
  let k = amount
  for (let n = 0; n < 10 && id >= 0; n++) {
    const s = skel.segments[id]
    if (!s) return
    wind.omega[id] += (s.abs < 0 ? -1 : 1) * k
    k *= 0.8
    id = s.parent
  }
}

// ── Falling leaves and sparks ──

/** Hard cap on loose particles (leaves + sparks). */
export const MAX_TREE_PARTICLES = 90
/** How far in front of the trunk's foot loose leaves can land (tree px). */
export const LEAF_LANDING = 16

export interface TreeParticle {
  kind: 'leaf' | 'spark'
  x: number
  y: number
  vx: number
  vy: number
  /** Flutter phase. */
  phase: number
  /** Seconds left. */
  life: number
  color: number
}

/** Loosen up to `count` leaves from open clumps. */
export function shedLeaves(out: TreeParticle[], skel: PixelSkeleton, pose: PixelPose, recipe: PixelRecipe, rng: SeededRandom, count: number): void {
  if (skel.clumps.length === 0) return
  for (let n = 0; n < count && out.length < MAX_TREE_PARTICLES; n++) {
    const c = skel.clumps[Math.floor(rng.next() * skel.clumps.length)]
    if (pose.clumpOpen[c.id] < 0.6) continue
    out.push({
      kind: 'leaf',
      x: pose.x1[c.seg] + (rng.next() - 0.5) * c.size,
      y: pose.y1[c.seg] - rng.next() * c.size * 0.5,
      vx: 0,
      vy: -2,
      phase: rng.next() * 6.283,
      life: 14,
      color: recipe.leaf.shades[1 + Math.floor(rng.next() * 3)],
    })
  }
}

/** Chance per second that a leaf comes loose: rare in a breeze, several in a gust. */
export function shedRate(recipe: PixelRecipe, t: number, strength: number): number {
  return strength <= 0 ? 0 : strength * (recipe.shed ?? 1) * (0.12 + 2.2 * gustAt(0, t))
}

/** Sparks where a fruit rooted. */
export function burstSparks(out: TreeParticle[], x: number, y: number, colors: readonly number[], rng: SeededRandom, count = 14): void {
  for (let n = 0; n < count && out.length < MAX_TREE_PARTICLES; n++) {
    const a = (n / count) * 6.283 + rng.next() * 0.4
    const v = 16 + rng.next() * 22
    out.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 8, phase: 0, life: 0.5 + rng.next() * 0.5, color: colors[n % colors.length] })
  }
}

/** Where a leaf comes to rest: its own spot in front of the tree. */
export function landingY(p: Pick<TreeParticle, 'phase'>): number {
  return -(p.phase / 6.283) * LEAF_LANDING
}

/**
 * Advance particles by `dt` in place. Leaves drift and flutter with the wind,
 * then rest on the ground for a while, some nearer the viewer than others.
 */
export function stepParticles(ps: TreeParticle[], t: number, strength: number, dt: number): void {
  let keep = 0
  for (const p of ps) {
    p.life -= dt
    if (p.kind === 'spark') {
      p.vy -= 60 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
    } else if (p.y > landingY(p)) {
      const w = windAt(p.x, t, strength)
      p.vx += (w * 14 + Math.sin(t * 3.1 + p.phase) * 9 - p.vx) * 1.8 * dt
      p.vy += (-13 + Math.cos(t * 6.2 + p.phase) * 5 - p.vy) * 2.5 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (p.y <= landingY(p)) {
        p.y = landingY(p)
        p.life = Math.min(p.life, 5)
      }
    }
    if (p.life > 0 && p.y > -40) ps[keep++] = p
  }
  ps.length = keep
}
