/**
 * Species seedlings (review I-V6): what a stage-0 tree looks like. Before
 * this every species sprouted the same two grey-green leaves. Pure screen-
 * space geometry shared by the live Pixi view and the 2D painter, so the two
 * draw the same shapes (leaves as polygons, not engine-specific ellipses).
 */
import { GROUND_Y, TRUNK_X } from '../growth/types'
import { leafFamilyFor, speciesColors } from '../growth/species'

/** Hard cap on seedling leaves (derivation rule: every mark type has one). */
export const MAX_SPROUT_LEAVES = 7

/** Drawing alphas, shared so both painters match. */
export const SPROUT_LEAF_ALPHA = 0.85
export const SPROUT_STEM_ALPHA = 0.8

/** Leaf points per polygon. */
const LEAF_POINTS = 10

/** Green for blossom-tree seedlings: their crown colour (pink) is for flowers. */
const BLOSSOM_SEEDLING_LEAF = 0x6b8f5e

interface LeafSpec {
  /** Angle from straight up (radians, + = right). */
  tilt: number
  /** Length and width in seed radii. */
  len: number
  wid: number
  /** Where along the stem it attaches (1 = top). */
  at: number
}

interface SproutSpec {
  stemHeight: number
  stemWidth: number
  stemBend: number
  leafColor: number
  leaves: LeafSpec[]
  bud: { color: number; r: number; glow: boolean } | null
}

const pair = (len: number, wid: number, tilt = 1.15): LeafSpec[] => [
  { tilt: -tilt, len, wid, at: 1 },
  { tilt, len, wid, at: 1 },
]

/** The seedling recipe per species: leaf family first, then a few signatures. */
export function sproutSpec(species: string): SproutSpec {
  const { leaf, glow } = speciesColors(species)
  const family = leafFamilyFor(species)
  const base: SproutSpec = { stemHeight: 2.2, stemWidth: 1, stemBend: 0.2, leafColor: leaf, leaves: pair(1, 0.56), bud: null }
  let spec: SproutSpec
  if (family === 'needle') {
    // Conifers: a whorl of fine needles on a straight single leader.
    const n = species === 'juniper' ? 7 : 5
    spec = {
      ...base,
      stemBend: 0,
      stemHeight: species === 'redwood' ? 2.8 : 2.3,
      leaves: Array.from({ length: n }, (_, i) => ({ tilt: -1.1 + (2.2 * i) / (n - 1), len: species === 'juniper' ? 0.6 : 0.85, wid: 0.13, at: 1 })),
    }
  } else if (family === 'lance') {
    // Willow: narrow leaves already hanging, on an arching stem.
    spec = { ...base, stemBend: 0.55, leaves: [
      { tilt: -2.2, len: 1.1, wid: 0.22, at: 1 },
      { tilt: 2.3, len: 1.15, wid: 0.22, at: 1 },
      { tilt: -2.5, len: 0.9, wid: 0.2, at: 0.75 },
      { tilt: 2.6, len: 0.9, wid: 0.2, at: 0.7 },
    ] }
  } else if (family === 'blossom') {
    // Cherry and sakura: two green leaves and a pink bud already.
    spec = { ...base, leafColor: BLOSSOM_SEEDLING_LEAF, leaves: pair(0.85, 0.5, 1.25), bud: { color: leaf, r: 0.32, glow: false } }
  } else {
    spec = base
  }
  // Signatures within a family.
  if (species === 'maple') spec = { ...spec, leaves: pair(1.25, 0.36, 1.0) } // winged, samara-like seed leaves
  if (species === 'baobab') spec = { ...spec, stemHeight: 1.5, stemWidth: 3, stemBend: 0 } // stout bottle stem
  if (species === 'yggdrasil') spec = { ...spec, leaves: [...pair(1, 0.56), { tilt: 0, len: 0.7, wid: 0.45, at: 1 }], bud: { color: glow, r: 0.22, glow: true } }
  return { ...spec, leaves: spec.leaves.slice(0, MAX_SPROUT_LEAVES) }
}

export interface SproutGeometry {
  mound: { cx: number; cy: number; rx: number; ry: number; color: number }
  core: { cx: number; cy: number; rx: number; ry: number; color: number }
  stem: { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; width: number; color: number }
  leaves: { points: number[]; color: number }[]
  bud: { cx: number; cy: number; r: number; color: number; glow: boolean } | null
}

function leafPolygon(ax: number, ay: number, tilt: number, len: number, wid: number): number[] {
  // Pointed oval from the attachment point outward along `tilt` (0 = up).
  const dx = Math.sin(tilt)
  const dy = -Math.cos(tilt)
  const cx = ax + dx * len * 0.5
  const cy = ay + dy * len * 0.5
  const pts: number[] = []
  for (let i = 0; i < LEAF_POINTS; i++) {
    const t = (i / LEAF_POINTS) * Math.PI * 2
    // Narrower at both ends than an ellipse (|sin|^1.3 profile).
    const along = Math.cos(t) * len * 0.5
    const across = Math.sign(Math.sin(t)) * Math.pow(Math.abs(Math.sin(t)), 1.3) * wid * 0.5
    pts.push(cx + dx * along - dy * across, cy + dy * along + dx * across)
  }
  return pts
}

/**
 * Seedling shapes in screen px for a view with scale `s` and offset
 * (`ox`, `oy`), as `viewTransform` gives. `seedColor` is the trunk colour.
 */
export function sproutGeometry(species: string, s: number, ox: number, oy: number): SproutGeometry {
  const spec = sproutSpec(species)
  const { trunk } = speciesColors(species)
  const r = 8 * s
  const sx = ox + TRUNK_X * s
  const baseY = oy + GROUND_Y * s
  const y0 = baseY - r * 0.5
  const y1 = baseY - r * spec.stemHeight
  const x1 = sx + r * spec.stemBend * 0.6
  const cx = sx + r * spec.stemBend
  const cy = (y0 + y1) / 2
  const pointOnStem = (t: number) => {
    // Quadratic Bézier from (sx, y0) through control (cx, cy) to (x1, y1).
    const u = 1 - t
    return { x: u * u * sx + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 }
  }
  return {
    mound: { cx: sx, cy: baseY, rx: r, ry: r * 0.7, color: trunk },
    core: { cx: sx, cy: baseY, rx: r * 0.3, ry: r * 0.2, color: spec.leafColor },
    stem: { x0: sx, y0, cx, cy, x1, y1, width: Math.max(1, 0.8 * s * spec.stemWidth), color: spec.leafColor },
    leaves: spec.leaves.map((l) => {
      const a = pointOnStem(l.at)
      return { points: leafPolygon(a.x, a.y, l.tilt, l.len * r, l.wid * r), color: spec.leafColor }
    }),
    bud: spec.bud ? { cx: x1, cy: y1 - spec.bud.r * r * 0.6, r: spec.bud.r * r, color: spec.bud.color, glow: spec.bud.glow } : null,
  }
}
