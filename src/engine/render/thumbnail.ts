/**
 * Grove thumbnail painter (Canvas 2D). Draws an archived season with the
 * same pure derivations as the live Pixi view (branches, blobs, leaflets,
 * vines, strands, adornments, fruits), so the two stay in parity; the
 * parity tests live next to it in thumbnail.test.ts.
 */
import { deriveAdornments, deriveCanopyBlobs, deriveLeafClusters, deriveStrands, deriveVines, leafShapeFor } from '../tree-growth'
import { deriveFruitMarks } from '../fruits'
import { SPROUT_LEAF_ALPHA, SPROUT_STEM_ALPHA, sproutGeometry } from '../foliage/sprout'
import type { Difficulty } from '../../domain/types'
import { canopyShade, getTreeColors, shadeCss } from '../tree-renderer'

/** What a thumbnail needs from an archived season (structural, store-free). */
export interface ThumbnailTree {
  species: string
  seed: number
  finalGrowthStage: number
  nodes: { id: number; parentId: number | null; x: number; y: number; thickness: number; order?: number }[]
  fruits?: readonly { id: string; difficulty: Difficulty }[]
}

export interface ThumbnailOptions {
  /** Taskwood view: ghost wood, dim leaves, full fruits. */
  taskwood: boolean
  lightSign: 1 | -1
}

/** The subset of CanvasRenderingContext2D the painter uses (tests fake it). */
export type ThumbnailContext = Pick<
  CanvasRenderingContext2D,
  | 'clearRect' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'fill' | 'ellipse' | 'arc' | 'closePath' | 'quadraticCurveTo'
  | 'globalAlpha' | 'lineCap' | 'lineJoin' | 'strokeStyle' | 'fillStyle' | 'lineWidth'
>

function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`
}

/** Paint `entry` into a square canvas of `size` px (world 0..100 → 0..size). */
export function paintThumbnail(ctx: ThumbnailContext, size: number, entry: ThumbnailTree, { taskwood, lightSign }: ThumbnailOptions): void {
  ctx.clearRect(0, 0, size, size)
  const s = size / 100
  // Thumbnails follow the live Taskwood flag: ghost wood, dim leaves.
  const woodAlpha = taskwood ? 0.12 : 1
  const leafAlpha = taskwood ? 0.35 : 1

  // A seed (one node, e.g. a time-lapse's first frame): the species seedling,
  // same geometry as the live view.
  if (entry.nodes.length <= 1) {
    const geo = sproutGeometry(entry.species, s, 0, 0)
    ctx.globalAlpha = 0.9
    ctx.fillStyle = cssColor(geo.mound.color)
    ctx.beginPath()
    ctx.ellipse(geo.mound.cx, geo.mound.cy, geo.mound.rx, geo.mound.ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 0.4
    ctx.fillStyle = cssColor(geo.core.color)
    ctx.beginPath()
    ctx.ellipse(geo.core.cx, geo.core.cy, geo.core.rx, geo.core.ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = SPROUT_STEM_ALPHA
    ctx.strokeStyle = cssColor(geo.stem.color)
    ctx.lineWidth = geo.stem.width
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(geo.stem.x0, geo.stem.y0)
    ctx.quadraticCurveTo(geo.stem.cx, geo.stem.cy, geo.stem.x1, geo.stem.y1)
    ctx.stroke()
    ctx.globalAlpha = SPROUT_LEAF_ALPHA
    for (const l of geo.leaves) {
      ctx.fillStyle = cssColor(l.color)
      ctx.beginPath()
      ctx.moveTo(l.points[0], l.points[1])
      for (let i = 2; i < l.points.length; i += 2) ctx.lineTo(l.points[i], l.points[i + 1])
      ctx.closePath()
      ctx.fill()
    }
    if (geo.bud) {
      ctx.fillStyle = cssColor(geo.bud.color)
      if (geo.bud.glow) {
        ctx.globalAlpha = 0.18
        ctx.beginPath()
        ctx.arc(geo.bud.cx, geo.bud.cy, geo.bud.r * 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 0.95
      ctx.beginPath()
      ctx.arc(geo.bud.cx, geo.bud.cy, geo.bud.r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    return
  }

  const { trunk, leaf } = getTreeColors(entry.species)
  const trunkColor = cssColor(trunk)
  const leafColor = cssColor(leaf)
  const byId = new Map(entry.nodes.map((node, idx) => [node.id ?? idx, node] as const))
  const byPos = new Map(entry.nodes.map((node, idx) => [idx, node] as const))
  const hasChild = new Set<number>()
  for (const n of entry.nodes) {
    if (n.parentId !== null) hasChild.add(n.parentId)
  }

  ctx.globalAlpha = woodAlpha
  // Round caps/joins so chained strokes can't notch or gap at joints
  // (same seam class as the unified trunk strip).
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [idx, n] of entry.nodes.entries()) {
    if (n.parentId === null) continue
    const p = byId.get(n.parentId) ?? byPos.get(n.parentId) ?? byPos.get(idx - 1)
    if (!p) continue
    ctx.strokeStyle = trunkColor
    ctx.lineWidth = Math.max(1, n.thickness * s * 0.35)
    ctx.beginPath()
    ctx.moveTo(p.x * s, p.y * s)
    ctx.lineTo(n.x * s, n.y * s)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  const leafNodes = entry.nodes.map((n) => ({
    id: n.id,
    parentId: n.parentId,
    x: n.x,
    y: n.y,
    isTip: !hasChild.has(n.id),
    // Persisted since v5 (derived on load for older archives): exact live AO.
    order: n.order,
  }))
  const shape = leafShapeFor(entry.species)
  // Canopy volume blobs under the leaflets (live parity, back layer).
  // Shaded per-blob like the live renderer (was flat leafColor).
  for (const b of deriveCanopyBlobs(leafNodes, entry.seed, entry.finalGrowthStage, entry.species)) {
    ctx.fillStyle = shadeCss(leaf, b.shade)
    ctx.globalAlpha = 0.22 * leafAlpha
    ctx.beginPath()
    ctx.ellipse(b.x * s, b.y * s, Math.max(1, b.rx * s), Math.max(1, b.ry * s), 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  for (const m of deriveLeafClusters(leafNodes, entry.seed, entry.finalGrowthStage, entry.species)) {
    // Live AO parity: shade * canopyShade(order) * backDim * light-facing.
    const backDim = m.layer === 0 ? 0.82 : 1
    const facing = 1 + lightSign * Math.cos(m.angle) * 0.06
    const dim = m.layer === 0 ? 0.85 : 1
    const factor = m.shade * canopyShade(m.order) * backDim * facing
    ctx.fillStyle = shadeCss(leaf, factor)
    ctx.strokeStyle = shadeCss(leaf, 0.7)
    ctx.beginPath()
    if (shape === 'round') {
      ctx.globalAlpha = 0.9 * dim * leafAlpha
      // Five-petal rosette like the live renderer, so flowering
      // archives (sakura/cherry/lotus) read correctly.
      const r = Math.max(1.2, m.len * 0.45 * s)
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + m.angle
        ctx.moveTo(m.x * s + r * 0.62 + Math.cos(pa) * r * 0.3, m.y * s + Math.sin(pa) * r * 0.3)
        ctx.arc(m.x * s + Math.cos(pa) * r * 0.3, m.y * s + Math.sin(pa) * r * 0.3, r * 0.3, 0, Math.PI * 2)
      }
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.globalAlpha = 0.55 * leafAlpha
      ctx.beginPath()
      ctx.arc(m.x * s + lightSign * r * 0.1, m.y * s - r * 0.08, r * 0.2, 0, Math.PI * 2)
      ctx.fill()
    } else if (shape === 'tri') {
      ctx.globalAlpha = 0.85 * dim * leafAlpha
      const dx = Math.cos(m.angle)
      const dy = Math.sin(m.angle)
      const L = Math.max(1, m.len * s)
      const W = Math.max(1, (m.wid / 2) * s)
      ctx.moveTo(m.x * s - dy * W, m.y * s + dx * W)
      ctx.lineTo(m.x * s + dx * L, m.y * s + dy * L)
      ctx.lineTo(m.x * s + dy * W, m.y * s - dx * W)
      ctx.closePath()
      ctx.fill()
    } else {
      // Pointed-oval like the live renderer (base, two shoulders, tip)
      // plus a short petiole stub so grove/maple thumbs stop reading flat.
      ctx.globalAlpha = 0.85 * dim * leafAlpha
      const dx = Math.cos(m.angle)
      const dy = Math.sin(m.angle)
      const L = Math.max(1.5, m.len * s)
      const W = Math.max(1, m.wid * s)
      const bx = m.x * s - dx * (L / 2)
      const by = m.y * s - dy * (L / 2)
      const nx = -dy
      const ny = dx
      ctx.moveTo(bx, by)
      ctx.lineTo(bx + dx * L * 0.35 + nx * (W / 2), by + dy * L * 0.35 + ny * (W / 2))
      ctx.lineTo(bx + dx * L, by + dy * L)
      ctx.lineTo(bx + dx * L * 0.35 - nx * (W / 2), by + dy * L * 0.35 - ny * (W / 2))
      ctx.closePath()
      ctx.fill()
      // Petiole stub: leaflet base back along its facing.
      ctx.globalAlpha = 0.8 * dim * leafAlpha
      ctx.lineWidth = Math.max(1, 0.3 * s)
      ctx.beginPath()
      ctx.moveTo(bx - dx * L * 0.25, by - dy * L * 0.25)
      ctx.lineTo(bx, by)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  // Sagging vines (live parity, all species at stage 4+).
  ctx.strokeStyle = leafColor
  ctx.globalAlpha = 0.7 * leafAlpha
  ctx.lineWidth = Math.max(1, 0.45 * s)
  for (const v of deriveVines(leafNodes, entry.seed, entry.finalGrowthStage)) {
    const mx = ((v.x1 + v.x2) / 2) * s
    const my = ((v.y1 + v.y2) / 2 + v.sag) * s
    ctx.beginPath()
    ctx.moveTo(v.x1 * s, v.y1 * s)
    ctx.quadraticCurveTo(mx, my, v.x2 * s, v.y2 * s)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  // Weeping strands for legacy willow archives (live parity).
  if (entry.species === 'willow') {
    ctx.strokeStyle = leafColor
    ctx.globalAlpha = 0.7 * leafAlpha
    ctx.lineWidth = Math.max(1, 0.8 * s)
    for (const m of deriveStrands(leafNodes, entry.seed, entry.finalGrowthStage, entry.species)) {
      const ex = (m.x + m.sway) * s
      const ey = Math.min(88 * s, (m.y + m.len) * s)
      ctx.beginPath()
      ctx.moveTo(m.x * s, m.y * s)
      ctx.quadraticCurveTo(m.x * s + (ex - m.x * s) * 0.2, m.y * s + (ey - m.y * s) * 0.6, ex, ey)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  // Blossoms/berries/samara for legacy fruiting archives (live parity).
  for (const m of deriveAdornments(entry.nodes, entry.seed, entry.finalGrowthStage, entry.species)) {
    ctx.fillStyle = cssColor(m.color)
    ctx.globalAlpha = 0.9 * leafAlpha
    ctx.beginPath()
    ctx.arc(m.x * s, m.y * s, Math.max(1.1, 1.2 * s), 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  // Season fruits (same pure derivation as the live renderer).
  for (const m of deriveFruitMarks(
    leafNodes,
    entry.seed,
    (entry.fruits ?? []).map((f) => ({ id: f.id, difficulty: f.difficulty })),
  )) {
    ctx.fillStyle = cssColor(m.color)
    ctx.globalAlpha = 0.95
    ctx.beginPath()
    ctx.arc(m.x * s, m.y * s, Math.max(1.2, m.size * s), 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }
}
