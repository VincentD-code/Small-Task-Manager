/**
 * The tree at growth `P`: which segments are born, how far each has grown,
 * how thick it is (pipe model over what is visible, so the trunk thickens
 * as the crown fills), and where it sits once the wind's spring offsets are
 * added. Tree space: root at (0, 0), y up, px at the 200 px reference.
 * Pure; allocation-free when `out` is reused.
 */
import { CLUMP_SPAN, GROW_SPAN, type PixelSkeleton } from './skeleton'
import type { PixelRecipe } from './recipes'

export interface PixelPose {
  n: number
  /** 0 = not born, else grown fraction (0..1]. */
  grown: Float32Array
  radius: Float32Array
  /** Current angle from straight up (rest + spring + droop). */
  angle: Float32Array
  x0: Float32Array
  y0: Float32Array
  x1: Float32Array
  y1: Float32Array
  /** A growing tip: born, nothing visible beyond it, more to come. */
  growingTip: Uint8Array
  /** Leaf clumps: opened fraction (0 = bud not yet). */
  clumpOpen: Float32Array
}

export function createPose(skel: PixelSkeleton): PixelPose {
  const n = skel.segments.length
  return {
    n,
    grown: new Float32Array(n),
    radius: new Float32Array(n),
    angle: new Float32Array(n),
    x0: new Float32Array(n),
    y0: new Float32Array(n),
    x1: new Float32Array(n),
    y1: new Float32Array(n),
    growingTip: new Uint8Array(n),
    clumpOpen: new Float32Array(skel.clumps.length),
  }
}

/** Pipe-model exponent: radius ∝ tips^0.35 (a plain square root makes trunks too fat). */
export const PIPE_EXPONENT = 0.35

/** Limbs never dip below this height (tree px): they level out above the ground instead. */
export const LIMB_FLOOR = 7

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/**
 * Fill `out` for growth `points`. `sway` (optional) adds per-segment angle
 * offsets from the spring simulation; `droop` bends outer wood down (wilt).
 */
export function poseAt(
  skel: PixelSkeleton,
  recipe: PixelRecipe,
  points: number,
  out: PixelPose,
  sway?: Float32Array,
  droop = 0,
): PixelPose {
  const segs = skel.segments
  const P = Number.isFinite(points) ? Math.max(0, Math.min(100, points)) : 0
  const { grown, radius, angle, x0, y0, x1, y1, growingTip } = out
  // Growth fractions.
  for (let i = 0; i < out.n; i++) {
    const s = segs[i]
    grown[i] = P > s.birth ? Math.max(0.02, clamp01((P - s.birth) / GROW_SPAN)) : 0
    radius[i] = 0
    growingTip[i] = 0
  }
  // Pipe model: a segment carries what its visible children carry, and at
  // least its own share (how grown it is), so wood never thins when a twig
  // is born. Children always have larger ids than their parents, so one
  // pass from the end suffices (radius holds the children's sum until then).
  for (let i = out.n - 1; i >= 0; i--) {
    if (grown[i] === 0) continue
    const fromChildren = radius[i]
    if (fromChildren === 0 && segs[i].hasChildren) growingTip[i] = 1
    radius[i] = Math.max(fromChildren, grown[i])
    const p = segs[i].parent
    if (p >= 0) radius[p] += radius[i]
  }
  const swell = recipe.trunkSwell ?? 0
  const swellAt = recipe.trunkLength * 0.35
  const swellW = recipe.trunkLength * 0.3
  for (let i = 0; i < out.n; i++) {
    if (grown[i] === 0) continue
    let r = Math.max(0.5, Math.pow(radius[i], PIPE_EXPONENT) * recipe.thickness)
    if (segs[i].depth === 0) {
      // Trunk shape from the rest pose (fixed per segment, so growth stays monotonic).
      const h = segs[i].restY
      r *= 1 + swell * Math.exp(-(((h - swellAt) / swellW) ** 2))
    }
    radius[i] = r
  }
  // Forward kinematics from the root.
  for (let i = 0; i < out.n; i++) {
    if (grown[i] === 0) continue
    const s = segs[i]
    const p = s.parent
    const baseAngle = p >= 0 ? angle[p] : 0
    let a = baseAngle + s.rel + (sway ? sway[i] : 0)
    if (droop > 0 && s.depth > 0) a += (a === 0 ? 1 : Math.sign(a)) * droop * 0.06 * s.depth
    const sx = p >= 0 ? x1[p] : 0
    const sy = p >= 0 ? y1[p] : 0
    const len = s.length * grown[i]
    if (s.depth > 0) {
      const floor = Math.min(LIMB_FLOOR, sy)
      if (sy + Math.cos(a) * len < floor) a = (a < 0 ? -1 : 1) * Math.acos(Math.max(-1, Math.min(1, (floor - sy) / len)))
    }
    angle[i] = a
    x0[i] = sx
    y0[i] = sy
    x1[i] = sx + Math.sin(a) * len
    y1[i] = sy + Math.cos(a) * len
  }
  // Leaf clumps open after their branch arrives.
  for (const c of skel.clumps) out.clumpOpen[c.id] = grown[c.seg] > 0 ? clamp01((P - c.birth) / CLUMP_SPAN) : 0
  return out
}
