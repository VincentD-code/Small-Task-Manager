/** Leaf clusters along branches (recursive golden-angle leaflets). */
import { nodeHash } from '../growth/rng'
import { getSpeciesCanopy, leafFamilyFor } from '../growth/species'
import { GROUND_Y } from '../growth/types'

export interface LeafClusterMark {
  tipId: number
  /** Leaflet center (world units); petiole spans tip → base. */
  x: number
  y: number
  /** Facing angle in radians. */
  angle: number
  /** Leaflet length/width (world units). */
  len: number
  wid: number
  /** Per-leaflet shade multiplier (0.85-1.15) for canopy depth. */
  shade: number
  order: number
  /** Depth layer: 0 = background canopy, 1 = foreground (TIC-80 style). */
  layer: 0 | 1
}

/** Hard cap: clusters are decorative; never let them dominate the frame. */
export const MAX_LEAF_MARKS = 1100

/** Along-branch fill: how many ancestors behind each tip may sprout leaves. */
export const LEAF_CULL_DIST = 3

/** Per-anchor leaf emission chance (TIC-80 leaf-density style). */
export const LEAF_DENSITY = 0.8

/** Branches below this depth ratio grow sparse (Godot leaves_start_ratio). */
export const LEAVES_START_RATIO = 0.4

/**
 * Foliage density ramp by growth stage: seedlings read airy, the crown
 * fills from stage 2 and reaches full density at stage 4+. Pure for
 * testing. Every stage visibly rewards the tasks that grew it.
 */
export function foliageRamp(growthStage: number): number {
  if (growthStage < 1) return 0
  if (growthStage < 2) return 0.55
  if (growthStage < 3) return 0.8
  if (growthStage < 4) return 0.9
  return 1
}

/**
 * Sapling leaf scale (review I-V6): young trees carry fewer, larger leaves
 * so each species' leaf shape and colour reads before the crown forms.
 */
export function saplingLeafScale(growthStage: number): number {
  if (growthStage < 1) return 1
  if (growthStage < 2) return 1.7
  if (growthStage < 3) return 1.35
  return 1
}

/**
 * Pure derivation of leaf clusters — never persisted. Each eligible tip
 * grows 3-6 leaflets arranged by golden-angle phyllotaxis around the tip,
 * plus along-branch fill: walking up to LEAF_CULL_DIST ancestors behind
 * each tip (TIC-80 leaf-cull style) so branches read full instead of bare.
 * Outer growth (depth ratio above LEAVES_START_RATIO, Godot-style) gets
 * full density; inner wood stays airy. Split into back/front layers for
 * canopy depth. Deterministic in (nodeId, seed). Shared by the Pixi
 * renderer and the 2D thumbnails.
 */
export function deriveLeafClusters(
  nodes: { id: number; parentId: number | null; x: number; y: number; isTip?: boolean; order?: number }[],
  seed: number,
  growthStage: number,
  species: string,
): LeafClusterMark[] {
  if (growthStage < 1 || nodes.length <= 1) return []
  const family = leafFamilyFor(species)
  const leafSize = getSpeciesCanopy(species).leafSize ?? 1
  const ramp = foliageRamp(growthStage)
  const sapling = saplingLeafScale(growthStage)
  const byId = new Map<number, (typeof nodes)[number]>()
  const hasChild = new Set<number>()
  for (const n of nodes) {
    byId.set(n.id, n)
    if (n.parentId !== null) hasChild.add(n.parentId)
  }
  // Depth per node (root = 0), memoized parent walk.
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
  const pushLeaflets = (
    marks: LeafClusterMark[],
    anchor: (typeof nodes)[number],
    order: number,
    count: number,
    sizeMult: number,
  ): void => {
    const baseAngle = nodeHash(anchor.id * 7 + 3, seed) * Math.PI * 2
    const sizeScale = (family === 'needle' ? 1.25 : 1) * (order >= 3 ? 0.85 : 1) * sizeMult * leafSize * sapling
    for (let k = 0; k < count; k++) {
      const angle = baseAngle + k * 2.39996 + (nodeHash(anchor.id * 13 + k, seed) - 0.5) * 0.5
      const len = (2.2 + nodeHash(anchor.id * 29 + k, seed) * 1.6) * sizeScale
      const wid = family === 'needle' ? len * 0.28 : family === 'lance' ? len * 0.45 : len * 0.7
      // Petiole gap: leaflet center sits past the anchor along its facing.
      const gap = 0.8 + len * 0.45
      marks.push({
        tipId: anchor.id,
        x: anchor.x + Math.cos(angle) * gap,
        y: anchor.y + Math.sin(angle) * gap,
        angle,
        len,
        wid,
        shade: 0.85 + nodeHash(anchor.id * 57 + k, seed) * 0.3,
        order,
        layer: nodeHash(anchor.id * 131 + k, seed) < 0.5 ? 0 : 1,
      })
      if (marks.length >= MAX_LEAF_MARKS) return
    }
  };
  const marks: LeafClusterMark[] = []
  for (const n of nodes) {
    if (n.isTip === false || hasChild.has(n.id)) continue
    if (!(n.y < GROUND_Y - 4)) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    const order = Number.isInteger(n.order) ? (n.order as number) : 2
    // Tip cluster (fullest).
    const tipCount = 3 + Math.floor(nodeHash(n.id * 3 + 1, seed) * 4)
    pushLeaflets(marks, n, order, tipCount, 1)
    if (marks.length >= MAX_LEAF_MARKS) return marks
    // Along-branch fill: walk ancestors behind the tip.
    let cur = n
    for (let d = 1; d <= LEAF_CULL_DIST; d++) {
      if (cur.parentId === null) break
      const parent = byId.get(cur.parentId)
      if (!parent) break
      cur = parent
      if (!(cur.y < GROUND_Y - 4)) continue
      if (!Number.isFinite(cur.x) || !Number.isFinite(cur.y)) continue
      const ratio = depthOf(cur.id) / maxDepth
      const density = LEAF_DENSITY * 0.75 * (ratio >= LEAVES_START_RATIO ? 1 : 0.45) * ramp
      if (nodeHash(cur.id * 7919 + d, seed) >= density) continue
      const anchorOrder = Number.isInteger(cur.order) ? (cur.order as number) : order
      const count = 2 + Math.floor(nodeHash(cur.id * 3 + d, seed) * 3)
      pushLeaflets(marks, cur, anchorOrder, count, 0.9)
      if (marks.length >= MAX_LEAF_MARKS) return marks
    }
  }
  return marks
}
