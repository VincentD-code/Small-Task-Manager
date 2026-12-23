/** Soft canopy blobs (volume filler and the top puff). */
import { nodeHash } from '../growth/rng'
import { LEAVES_START_RATIO, foliageRamp } from './leaves'
import { GROVE_SPECIES, getSpeciesCanopy } from '../growth/species'
import { GROUND_Y } from '../growth/types'

/** Soft canopy volume blob (renders under leaflets in the back layer). */
export interface CanopyBlobMark {
  tipId: number
  x: number
  y: number
  rx: number
  ry: number
  shade: number
}

/** Hard cap: blobs are filler; the leaflets carry the detail. */
export const MAX_CANOPY_BLOBS = 140

/** Top-puff fill tries around the trunk crown (TIC-80 fleaves style). */
export const CANOPY_FILL_COUNT = 36

export const CANOPY_FILL_RADIUS = 11

/** A blob farther than this from any branch node is culled as detached. */
export const BLOB_MAX_NODE_DIST = 6

/**
 * Pure derivation of canopy volume — never persisted. One noise-style blob
 * per outer tip (Godot leaves_radius style) plus a guaranteed top puff of
 * tries around the trunk crown so the canopy never reads empty even when
 * the skeleton stalls. Deterministic in (nodeId, seed).
 */
export function deriveCanopyBlobs(
  nodes: { id: number; parentId: number | null; x: number; y: number; isTip?: boolean; order?: number }[],
  seed: number,
  growthStage: number,
  species = GROVE_SPECIES,
): CanopyBlobMark[] {
  if (growthStage < 2 || nodes.length <= 1) return []
  const canopy = getSpeciesCanopy(species)
  const clusterSize = canopy.clusterSize ?? 1
  const fillDensity = canopy.fillDensity ?? 1
  if (!(fillDensity > 0)) return []
  const ramp = foliageRamp(growthStage)
  const byId = new Map<number, (typeof nodes)[number]>()
  const hasChild = new Set<number>()
  for (const n of nodes) {
    byId.set(n.id, n)
    if (n.parentId !== null) hasChild.add(n.parentId)
  }
  const depthCache = new Map<number, number>()
  const depthOf = (id: number): number => {
    const hit = depthCache.get(id)
    if (hit !== undefined) return hit
    let d = 0
    let cur = byId.get(id)
    const seen = new Set<number>()
    while (cur && cur.parentId !== null && !seen.has(cur.id)) {
      seen.add(cur.id)
      const parent = byId.get(cur.parentId)
      if (!parent) break
      d++
      cur = parent
      if (d > nodes.length) break
    }
    depthCache.set(id, d)
    return d
  }
  let maxDepth = 1
  for (const n of nodes) maxDepth = Math.max(maxDepth, depthOf(n.id))
  const marks: CanopyBlobMark[] = []
  for (const n of nodes) {
    if (n.isTip === false || hasChild.has(n.id)) continue
    if (!(n.y < GROUND_Y - 4)) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    if (depthOf(n.id) / maxDepth < LEAVES_START_RATIO) continue
    if (nodeHash(n.id * 911, seed) >= Math.min(1, 0.45 * fillDensity * ramp)) continue
    const rx = (2.6 + nodeHash(n.id * 17, seed) * 2.1) * clusterSize
    marks.push({
      tipId: n.id,
      x: n.x + (nodeHash(n.id * 23, seed) - 0.5) * 3,
      y: n.y + (nodeHash(n.id * 37, seed) - 0.5) * 3,
      rx,
      ry: rx * 0.72,
      shade: 0.72 + nodeHash(n.id * 61, seed) * 0.2,
    })
    if (marks.length >= MAX_CANOPY_BLOBS) return marks
  }
  // Top puff: guaranteed crown volume around the crown centroid (never
  // floating past grown wood). Radius tightens on young trees so the puff
  // can't detach from a small crown.
  const tips = nodes.filter(
    (n) => !(n.isTip === false || hasChild.has(n.id)) && n.y < GROUND_Y - 4
      && Number.isFinite(n.x) && Number.isFinite(n.y),
  )
  if (tips.length > 0) {
    let cx = 0
    let cy = 0
    for (const t of tips) {
      cx += t.x
      cy += t.y
    }
    cx /= tips.length
    cy /= tips.length
    const anchor = tips.reduce((a, b) =>
      Math.hypot(a.x - cx, a.y - cy) <= Math.hypot(b.x - cx, b.y - cy) ? a : b,
    )
    const radius = CANOPY_FILL_RADIUS * (0.5 + 0.5 * ramp)
    const tries = Math.round(CANOPY_FILL_COUNT * fillDensity * (0.5 + 0.5 * ramp))
    for (let i = 0; i < tries && marks.length < MAX_CANOPY_BLOBS; i++) {
      if (nodeHash(anchor.id * 101 + i, seed) >= Math.min(1, 0.6 * fillDensity)) continue
      const a = nodeHash(anchor.id * 103 + i * 2, seed) * Math.PI * 2
      const r = Math.sqrt(nodeHash(anchor.id * 107 + i * 3, seed)) * radius
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r * 0.7
      if (!(y < GROUND_Y - 4)) continue
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      const rx = (2.2 + nodeHash(anchor.id * 109 + i, seed) * 1.8) * clusterSize
      marks.push({ tipId: anchor.id, x, y, rx, ry: rx * 0.72, shade: 0.7 + nodeHash(anchor.id * 113 + i, seed) * 0.2 })
    }
  }
  // Detached-blob cull: nothing may hover past grown wood. Runs once per
  // derivation (not per frame), so the brute-force pass is cheap.
  const kept = marks.filter((m) => {
    let nearest = Infinity
    for (const n of nodes) {
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
      const dx = Math.abs(n.x - m.x)
      if (dx > nearest) continue
      const d = Math.hypot(n.x - m.x, n.y - m.y)
      if (d < nearest) nearest = d
    }
    return nearest <= BLOB_MAX_NODE_DIST
  })
  marks.length = 0
  marks.push(...kept.slice(0, MAX_CANOPY_BLOBS))
  return marks
}
