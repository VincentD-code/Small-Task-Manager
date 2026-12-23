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

/** Horizontal wind at tree-space x and time t (strength 0 = calm). */
export function windAt(x: number, t: number, strength: number): number {
  const breeze = 0.55 + 0.25 * Math.sin(t * 0.6 + x * 0.015) + 0.12 * Math.sin(t * 1.7 + x * 0.04)
  // A gust rolls across from the left every ~12 s.
  const phase = t * 0.5 - x * 0.012
  const gust = Math.pow(Math.max(0, Math.sin(phase)), 6) * 1.4
  return strength * (breeze + gust)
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
