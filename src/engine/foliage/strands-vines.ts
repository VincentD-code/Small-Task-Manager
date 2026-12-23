/** Hanging strands (willow) and sagging vines between branch points. */
import { nodeHash } from '../growth/rng'
import { GROUND_Y } from '../growth/types'

export interface StrandMark {
  tipId: number
  x: number
  y: number
  len: number
  sway: number
}

/** Cap on hanging strands per tree (willow signature, not a curtain). */
export const MAX_STRANDS = 60

/**
 * Pure derivation of weeping strands — hanging chains from branch tips.
 * Deterministic in (nodeId, seed); willow at stage 4+ only. No save change:
 * shared by the Pixi renderer and the 2D thumbnails.
 */
export function deriveStrands(
  nodes: { id: number; x: number; y: number; isTip: boolean }[],
  seed: number,
  growthStage: number,
  species: string,
): StrandMark[] {
  if (species !== 'willow' || growthStage < 4 || nodes.length <= 1) return []
  const marks: StrandMark[] = []
  for (const n of nodes) {
    if (!n.isTip || n.y >= GROUND_Y - 4) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    const h = nodeHash(n.id, seed)
    if (h >= 0.55) continue
    marks.push({
      tipId: n.id,
      x: n.x,
      y: n.y,
      len: 8 + nodeHash(n.id + 7919, seed) * 10,
      sway: (nodeHash(n.id + 104729, seed) - 0.5) * 8,
    })
    if (marks.length >= MAX_STRANDS) break
  }
  return marks
}

/** Sagging vine between two branch points (TIC-80 draw_cable style). */
export interface VineMark {
  tipId: number
  x1: number
  y1: number
  x2: number
  y2: number
  sag: number
}

/** Hard cap: vines are accents, never a curtain. */
export const MAX_VINES = 16

/**
 * Pure derivation of sagging vines — never persisted. Picks deterministic
 * pairs of branch vertices and hangs a sagging cable between them (clean-room
 * take on the TIC-80 vine idea). All species at stage 4+, low density;
 * willow keeps its signature vertical strands separately. Deterministic in
 * (seed); same tree always yields the same vines.
 */
export function deriveVines(
  nodes: { id: number; parentId: number | null; x: number; y: number; isTip?: boolean; order?: number }[],
  seed: number,
  growthStage: number,
): VineMark[] {
  if (growthStage < 4 || nodes.length < 8) return []
  const verts = nodes.filter(
    (n) => Number.isFinite(n.x) && Number.isFinite(n.y) && n.y < GROUND_Y - 4 && n.parentId !== null,
  )
  if (verts.length < 2) return []
  const want = Math.min(MAX_VINES, 2 + Math.floor(nodes.length / 30))
  const marks: VineMark[] = []
  for (let attempt = 0; attempt < want * 8 && marks.length < want; attempt++) {
    if (nodeHash(seed * 7 + attempt * 13, seed + attempt) >= 0.35) continue
    const a = verts[Math.floor(nodeHash(attempt * 31 + 1, seed) * verts.length)]!
    const b = verts[Math.floor(nodeHash(attempt * 37 + 5, seed + 7919) * verts.length)]!
    if (a.id === b.id) continue
    const dist = Math.hypot(a.x - b.x, a.y - b.y)
    if (!(dist > 4) || dist > 30) continue
    marks.push({
      tipId: a.id,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      sag: 3 + nodeHash(attempt * 41 + 9, seed + 104729) * 6,
    })
  }
  return marks
}
