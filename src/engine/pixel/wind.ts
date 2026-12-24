/**
 * Wind on the pixel tree: every segment is an angular spring toward its
 * rest angle (relative to its parent), so sway accumulates toward the tips.
 * Thick wood is stiff, thin twigs are loose; the recipe scales both. Wind is
 * a breeze plus gusts that roll across the stage. Visual only, never saved.
 */
import type { PixelSkeleton } from './skeleton'
import type { PixelPose } from './pose'
import type { PixelRecipe } from './recipes'

/** Fixed simulation step (s). */
export const WIND_DT = 1 / 60

export interface WindState {
  theta: Float32Array
  omega: Float32Array
  /** Simulated time (s). */
  t: number
}

export function createWind(skel: PixelSkeleton): WindState {
  return { theta: new Float32Array(skel.segments.length), omega: new Float32Array(skel.segments.length), t: 0 }
}

/** Seconds in which exactly one gust sets off. */
const GUST_SLOT = 9

function slotHash(k: number, salt: number): number {
  let h = Math.imul(k ^ Math.imul(salt, 0x9e3779b9), 2654435761) >>> 0
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/**
 * Gust strength (0..1.5) at x and t. Gusts come at uneven times with uneven
 * force and length, rise fast, die slowly, and roll in from the left.
 */
export function gustAt(x: number, t: number): number {
  const local = t - (x + 100) * 0.008
  const slot = Math.floor(local / GUST_SLOT)
  let g = 0
  for (let k = slot - 1; k <= slot; k++) {
    const start = (k + slotHash(k, 1) * 0.6) * GUST_SLOT
    const u = (local - start) / (2.5 + slotHash(k, 2) * 3)
    if (u > 0 && u < 1) g = Math.max(g, Math.sin(Math.PI * Math.sqrt(u)) ** 2 * (0.4 + slotHash(k, 3) * 1.1))
  }
  return g
}

/** Horizontal wind at tree-space x and time t (strength 0 = calm). */
export function windAt(x: number, t: number, strength: number): number {
  const breeze = 0.55 + 0.25 * Math.sin(t * 0.6 + x * 0.015) + 0.12 * Math.sin(t * 1.7 + x * 0.04)
  return strength * (breeze + gustAt(x, t))
}

/** Advance one fixed step. `impulse` adds a one-off push (e.g. a tap). */
export function stepWind(state: WindState, skel: PixelSkeleton, pose: PixelPose, recipe: PixelRecipe, strength: number, impulse = 0): void {
  const { theta, omega } = state
  const segs = skel.segments
  state.t += WIND_DT
  const t = state.t
  for (let i = 0; i < pose.n; i++) {
    if (pose.grown[i] === 0) {
      theta[i] = 0
      omega[i] = 0
      continue
    }
    const r = pose.radius[i]
    const k = 38 * recipe.stiffness * (0.35 + r * r)
    const c = 2 * Math.sqrt(k) * 0.35
    // Horizontal wind turns a branch most when it stands upright.
    const exposure = recipe.flex * (1 + segs[i].depth * 0.25) / (0.6 + r)
    const flutter = r < 1 ? 0.35 * Math.sin(t * 7.3 + i * 1.7) : 0
    const w = (windAt(pose.x1[i], t, strength) + flutter * strength + impulse * (i % 2 === 0 ? 1 : -0.6)) * Math.cos(pose.angle[i]) * exposure
    omega[i] += (w - k * theta[i] - c * omega[i]) * WIND_DT
    theta[i] += omega[i] * WIND_DT
  }
}
