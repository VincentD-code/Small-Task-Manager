/**
 * Renderer switches, set by the app layer (platform/flags.ts →
 * applyRenderPrefs) instead of read from storage inside paint code, so the
 * engine stays pure (review E14). Defaults match a fresh install.
 */

/** Foliage layer solo for debugging (GenTree "Separated" mode as a lens). */
export type LayerSolo = 'all' | 'blobs' | 'back' | 'front' | 'vines' | 'strands' | 'adornments' | 'fruits'

/** Cycle order for the Dev tab solo button. */
export const LAYER_SOLO_ORDER: LayerSolo[] = ['all', 'blobs', 'back', 'front', 'vines', 'strands', 'adornments', 'fruits']

export type LightDir = 'left' | 'right'

/** +1 when light comes from the right, -1 from the left. */
export function lightSignFor(dir: LightDir): 1 | -1 {
  return dir === 'right' ? 1 : -1
}

export interface RenderOptions {
  /** Per-leaf foliage sway (off falls back to static). */
  wind: boolean
  /** Particle layer (ambient motes and bursts). */
  particles: boolean
  /** Tapered branch strips instead of plain strokes. */
  branchMesh: boolean
  layerSolo: LayerSolo
  lightSign: 1 | -1
  /** Live view only (I-G7): 0 fresh … 1 fully drooping, from overdue tasks. */
  wilt: number
}

const DEFAULTS: RenderOptions = { wind: true, particles: true, branchMesh: true, layerSolo: 'all', lightSign: -1, wilt: 0 }
let current: RenderOptions = { ...DEFAULTS }

export function getRenderOptions(): Readonly<RenderOptions> {
  return current
}

export function setRenderOptions(patch: Partial<RenderOptions>): void {
  current = { ...current, ...patch }
}

/** Back to defaults (tests). */
export function resetRenderOptions(): void {
  current = { ...DEFAULTS }
}
