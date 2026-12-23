/**
 * Tapered curved branch strips (renderer spike, Phase 1 of the tree rewrite).
 *
 * Pure geometry, no Pixi dependency: a skeleton segment (grandparent →
 * parent → child) becomes a subdivided quad-bezier strip whose width tapers
 * base→tip (Weber & Penn nTaper=1 cone) with a root flare at the trunk base.
 * Deterministic — curvature derives from the turn angle, never RNG.
 */
import { readFlag } from '../platform/flags'

export interface StripVertex {
  x: number
  y: number
}

/** Subdivisions per skeleton segment (5 centerline points → 4 quads). */
export const STRIP_SUBDIVISIONS = 4

/** Trunk-base flare multiplier for segments leaving the root node. */
export const ROOT_FLARE = 1.35

/** LocalStorage escape hatch; hoisted so tests never touch storage. */
export const BRANCH_MESH_FLAG = 'task-tree-branch-mesh'
/** Pre-rebrand key; read once as fallback, then migrated away. */
const LEGACY_BRANCH_MESH_FLAG = 'spirit-bonsai-branch-mesh'

export function isBranchMeshEnabled(storage?: { getItem: (k: string) => string | null }): boolean {
  try {
    return readFlag(BRANCH_MESH_FLAG, LEGACY_BRANCH_MESH_FLAG, storage ?? undefined) !== 'off'
  } catch {
    return true
  }
}

function quadPoint(
  ax: number, ay: number,
  cx: number, cy: number,
  bx: number, by: number,
  t: number,
): StripVertex {
  const u = 1 - t
  return {
    x: u * u * ax + 2 * u * t * cx + t * t * bx,
    y: u * u * ay + 2 * u * t * cy + t * t * by,
  }
}

/**
 * Control point for the parent→child curve. Bends the strip toward the turn
 * bisector (grandparent→parent vs parent→child); straight when the branch
 * continues in the same direction or has no grandparent.
 */
export function curveControlPoint(
  gx: number | null, gy: number | null,
  px: number, py: number,
  cx: number, cy: number,
): StripVertex {
  const mx = (px + cx) / 2
  const my = (py + cy) / 2
  if (gx === null || gy === null) return { x: mx, y: my }
  const v1x = px - gx
  const v1y = py - gy
  const v2x = cx - px
  const v2y = cy - py
  const l1 = Math.hypot(v1x, v1y)
  const l2 = Math.hypot(v2x, v2y)
  if (!(l1 > 1e-9) || !(l2 > 1e-9)) return { x: mx, y: my }
  // Turn angle between incoming and outgoing directions.
  const cross = (v1x * v2y - v1y * v2x) / (l1 * l2)
  const bend = Math.max(-1, Math.min(1, cross))
  // Perpendicular to the outgoing direction, scaled by turn sharpness.
  // Stronger response (0.3) rounds visible kinks at branch joints.
  const nx = -v2y / l2
  const ny = v2x / l2
  const k = 0.3 * Math.hypot(cx - px, cy - py) * bend
  return { x: mx + nx * k, y: my + ny * k }
}

export interface StripOptions {
  /** Width at the parent end (world units, pre-scale). */
  baseWidth: number
  /** Width at the child end (world units, pre-scale). */
  tipWidth: number
  /** True for segments leaving the root: flare the base. */
  flared?: boolean
}

/** One centerline station of a multi-segment path (screen px). */
export interface PathStation {
  x: number
  y: number
  /** Full strip width at this station (screen px, pre-flare). */
  width: number
}

/**
 * One continuous polygon for a whole branch path (e.g. the trunk chain),
 * suitable for Graphics.poly(). Adjacent spans share edge vertices computed
 * from central-difference tangents across each joint, so chained segments
 * cannot crack or double-blend — the "merged triangles" fix. Widths
 * interpolate per station; the root flare decays across the first span.
 */
export function stripForPath(stations: PathStation[], flared = false): number[] {
  if (stations.length < 2) return []
  const centers: StripVertex[] = []
  const widths: number[] = []
  for (let i = 0; i < stations.length - 1; i++) {
    const p = stations[i]
    const c = stations[i + 1]
    const g = i > 0 ? stations[i - 1] : null
    const ctrl = curveControlPoint(g ? g.x : null, g ? g.y : null, p.x, p.y, c.x, c.y)
    for (let k = 0; k < STRIP_SUBDIVISIONS; k++) {
      const t = k / STRIP_SUBDIVISIONS
      centers.push(quadPoint(p.x, p.y, ctrl.x, ctrl.y, c.x, c.y, t))
      let w = p.width * (1 - t) + c.width * t
      const d = i + t
      if (flared && d < 1) w *= 1 + (ROOT_FLARE - 1) * (1 - d)
      widths.push(w)
    }
  }
  const last = stations[stations.length - 1]
  centers.push({ x: last.x, y: last.y })
  widths.push(last.width)
  const n = centers.length
  const left: number[] = []
  const rightPairs: Array<[number, number]> = []
  for (let i = 0; i < n; i++) {
    const c = centers[i]
    // Central-difference tangent across the joint: shared by both adjacent
    // spans, so their edges coincide exactly.
    const a = centers[Math.max(0, i - 1)]
    const b = centers[Math.min(n - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const w = widths[i] / 2
    left.push(c.x + (-dy / len) * w, c.y + (dx / len) * w)
    rightPairs.push([c.x - (-dy / len) * w, c.y - (dx / len) * w])
  }
  // Reverse pair order (tip→base becomes base→tip); never reverse the flat
  // array itself — that would scramble x/y coordinates.
  return [...left, ...rightPairs.reverse().flat()]
}

/**
 * Flat polygon [x0,y0,x1,y1,…] for one skeleton segment, suitable for
 * Graphics.poly(). Left edge base→tip, then right edge tip→base.
 */
export function stripForSegment(
  gx: number | null, gy: number | null,
  px: number, py: number,
  cx: number, cy: number,
  opts: StripOptions,
): number[] {
  const ctrl = curveControlPoint(gx, gy, px, py, cx, cy)
  const n = STRIP_SUBDIVISIONS
  const base = opts.flared ? opts.baseWidth * ROOT_FLARE : opts.baseWidth
  const centers: StripVertex[] = []
  for (let i = 0; i <= n; i++) {
    centers.push(quadPoint(px, py, ctrl.x, ctrl.y, cx, cy, i / n))
  }
  const left: number[] = []
  const rightPairs: Array<[number, number]> = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const c = centers[i]
    // Tangent from neighboring centerline points.
    const a = centers[Math.max(0, i - 1)]
    const b = centers[Math.min(n, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const w = (base * (1 - t) + opts.tipWidth * t) / 2
    left.push(c.x + (-dy / len) * w, c.y + (dx / len) * w)
    rightPairs.push([c.x - (-dy / len) * w, c.y - (dx / len) * w])
  }
  // Reverse pair order (tip→base becomes base→tip); never reverse the flat
  // array itself — that would scramble x/y coordinates.
  return [...left, ...rightPairs.reverse().flat()]
}
