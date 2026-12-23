/** Blossoms, berries and samaras attached to branch nodes. */
import { nodeHash } from '../growth/rng'
import { getSpeciesCanopy } from '../growth/species'
import { GROUND_Y } from '../growth/types'
import type { AdornmentKind, SpeciesAdornment } from '../growth/types'

export interface AdornmentMark {
  /** Anchor tip node id — drives per-mark wind phase so blossoms/berries don't pulse in lockstep. */
  tipId: number
  x: number
  y: number
  kind: Exclude<AdornmentKind, 'none'>
  color: number
}

/** Hard cap: adornments are decorative; never let them dominate the frame. */
export const MAX_ADORNMENTS = 240


/**
 * Pure derivation of flower/fruit marks — never persisted. Deterministic in
 * (nodeId, seed): same tree always yields the same blossoms/berries. Tips
 * only, above the ground fringe, none before stage 4, ramping to full density
 * at stage 8+. Shared by the Pixi renderer and the 2D archive thumbnails.
 */
export function deriveAdornments(
  nodes: { id: number; parentId: number | null; x: number; y: number }[],
  seed: number,
  growthStage: number,
  species: string,
  override?: SpeciesAdornment,
): AdornmentMark[] {
  if (growthStage < 4 || nodes.length <= 1) return []
  const base = override ?? getSpeciesCanopy(species).adornment
  if (!base || base.kind === 'none' || !(base.density > 0)) return []
  // Density ramps in with maturity: half at stage 4-5, full at 6+ (most
  // species exhaust their points around stage 5-7 and never see stage 8).
  const ramp = growthStage >= 6 ? 1 : 0.5
  const density = Math.min(1, base.density * ramp)
  const hasChild = new Set<number>()
  for (const n of nodes) {
    if (n.parentId !== null) hasChild.add(n.parentId)
  }
  const marks: AdornmentMark[] = []
  for (const n of nodes) {
    if (hasChild.has(n.id)) continue
    if (!(n.y < GROUND_Y - 4)) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    if (nodeHash(n.id, seed) >= density) continue
    marks.push({ tipId: n.id, x: n.x, y: n.y, kind: base.kind as Exclude<AdornmentKind, 'none'>, color: base.color })
    if (marks.length >= MAX_ADORNMENTS) break
  }
  return marks
}
