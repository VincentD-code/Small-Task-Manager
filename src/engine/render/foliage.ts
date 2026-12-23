/** Foliage painting: cached marks per tree, leaves, blobs, vines, strands, adornments, fruits, wind sway. */
import { Graphics } from 'pixi.js'
import type { AdornmentMark, CanopyBlobMark, LeafClusterMark, StrandMark, TreeGrowthState, VineMark } from '../tree-growth'
import { deriveAdornments, deriveCanopyBlobs, deriveLeafClusters, deriveStrands, deriveVines, DENSE_LEAFLET_THRESHOLD, GROUND_Y, leafShapeFor, speciesColors } from '../tree-growth'
import { getRenderOptions } from './options'
import type { FruitMark } from '../fruits'
import { FULL_STYLE, canopyShade, shadeColor, wiltLeaf } from './style'
import type { WoodStyle } from './style'

function shouldGlow(state: TreeGrowthState): boolean {
  // The tree glows from stage 8.
  return state.growthStage >= 8
}

/**
 * Per-tip wind sway in world units. Phase derives from (tipId, seed), so two
 * tips never move in lockstep; amplitude grows with order (outer twigs dance
 * most, trunk-pinned inner wood least). Pure and deterministic.
 */
export function swayOffset(tipId: number, seed: number, order: number, timeSec: number): { dx: number; dy: number } {
  let h = (Math.imul(tipId + 0x9e3779b9, 2654435761) ^ (seed >>> 0)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
  const phase = ((h >>> 0) / 4294967296) * Math.PI * 2
  const amp = 0.3 + Math.min(3, Math.max(0, order)) * 0.14
  return {
    dx: Math.sin(timeSec * 1.3 + phase) * amp,
    dy: Math.cos(timeSec * 0.9 + phase) * amp * 0.4,
  }
}

export interface FoliageMarks {
  leaflets: LeafClusterMark[]
  blobs: CanopyBlobMark[]
  vines: VineMark[]
  strands: StrandMark[]
  adornments: AdornmentMark[]
  fruits: FruitMark[]
  tipPos: Map<number, { x: number; y: number }>
  species: string
  seed: number
  leaf: number
  glow: number
  showGlow: boolean
  /** Specular side: -1 light from left, +1 from right (flag-persisted). */
  lightSign: 1 | -1
}

/** Cached per-tree foliage derivation (pure; computed once, painted often). */
export function getFoliageMarks(state: TreeGrowthState, fruits: FruitMark[] = []): FoliageMarks {
  const colors = speciesColors(state.species)
  const solo = getRenderOptions().layerSolo
  const leaflets = deriveLeafClusters(state.nodes, state.seed, state.growthStage, state.species)
  // Layer solo (debug lens): isolate one foliage layer, hide the rest.
  const soloLeaflets = solo === 'back'
    ? leaflets.filter((m) => m.layer === 0)
    : solo === 'front'
      ? leaflets.filter((m) => m.layer === 1)
      : solo === 'all'
        ? leaflets
        : []
  return {
    leaflets: soloLeaflets,
    blobs: solo === 'all' || solo === 'blobs'
      ? deriveCanopyBlobs(state.nodes, state.seed, state.growthStage, state.species)
      : [],
    vines: solo === 'all' || solo === 'vines'
      ? deriveVines(state.nodes, state.seed, state.growthStage)
      : [],
    strands: solo === 'all' || solo === 'strands'
      ? deriveStrands(state.nodes, state.seed, state.growthStage, state.species)
      : [],
    adornments: solo === 'all' || solo === 'adornments'
      ? deriveAdornments(state.nodes, state.seed, state.growthStage, state.species)
      : [],
    fruits: solo === 'all' || solo === 'fruits' ? fruits : [],
    lightSign: getRenderOptions().lightSign,
    tipPos: new Map(state.nodes.map((n) => [n.id, n])),
    species: state.species,
    seed: state.seed,
    leaf: colors.leaf,
    glow: colors.glow,
    showGlow: shouldGlow(state),
  }
}

/**
 * All foliage in one pass: leaf clusters (petioles, midribs, per-leaf shade,
 * one halo per tip), weeping strands, and adornments. timeSec === null paints
 * the rest pose; otherwise every tip sways with its own phase.
 */
export function paintFoliage(
  g: Graphics,
  marks: FoliageMarks,
  s: number,
  ox: number,
  oy: number,
  alpha: number,
  timeSec: number | null,
  revealed?: Set<number>,
  style: WoodStyle = FULL_STYLE,
): void {
  const shape = leafShapeFor(marks.species)
  const wilt = getRenderOptions().wilt
  // Dense canopies skip midribs (saves ~1 op per leaflet under wind repaint).
  const dense = marks.leaflets.length > DENSE_LEAFLET_THRESHOLD
  const leafAlpha = alpha * style.leaf
  const swaying = timeSec !== null
  const swayFor = (tipId: number, order: number): { dx: number; dy: number } =>
    swaying ? swayOffset(tipId, marks.seed, order, timeSec as number) : { dx: 0, dy: 0 }
  // Group leaflets by anchor so halos and petioles render once per cluster.
  const groups = new Map<number, LeafClusterMark[]>()
  for (const m of marks.leaflets) {
    if (revealed && !revealed.has(m.tipId)) continue
    const list = groups.get(m.tipId)
    if (list) list.push(m)
    else groups.set(m.tipId, [m])
  }
  const paintLeaflet = (tx: number, ty: number, m: LeafClusterMark, dim: number): void => {    // Cheap ambient occlusion: older inner wood reads darker than outer
    // new growth, giving the canopy depth without lighting. Back layer
    // reads darker still (TIC-80 foreground/background split). Leaflets
    // facing the light read brighter (GenTree highlight direction).
    const backDim = m.layer === 0 ? 0.82 : 1
    const facing = 1 + marks.lightSign * Math.cos(m.angle) * 0.06
    const wilted = wiltLeaf(m.angle, shadeColor(marks.leaf, m.shade * canopyShade(m.order) * backDim * facing), wilt)
    const color = wilted.color
    const sw = swayFor(m.tipId, m.order)
    const cx = ox + (m.x + sw.dx) * s
    const cy = oy + (m.y + sw.dy) * s
    const dx = Math.cos(wilted.angle)
    const dy = Math.sin(wilted.angle)
    const L = Math.max(1.5, m.len * s)
    const W = Math.max(1, m.wid * s)
    // Petiole: static anchor node to swaying leaflet base (stretches).
    const bx = cx - dx * (L / 2)
    const by = cy - dy * (L / 2)
    g.moveTo(tx, ty)
      .lineTo(bx, by)
      .stroke({ width: Math.max(1, 0.3 * s), color: shadeColor(marks.leaf, 0.7), alpha: leafAlpha * 0.8 * dim })
    if (shape === 'round') {
      // Five-petal rosette with a notched center (flowering families).
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + wilted.angle
        g.circle(cx + Math.cos(pa) * L * 0.3, cy + Math.sin(pa) * L * 0.3, L * 0.3)
          .fill({ color, alpha: leafAlpha * 0.9 * dim })
      }
      g.circle(cx + marks.lightSign * L * 0.1, cy - L * 0.08, L * 0.2).fill({ color: 0xffffff, alpha: leafAlpha * 0.55 * dim })
      return
    }
    if (shape === 'tri') {
      // Sleek tapered leaf: wide base collapsing to the tip (willow/bamboo).
      g.poly([
        bx - dy * (W / 2), by + dx * (W / 2),
        bx + dx * L, by + dy * L,
        bx + dy * (W / 2), by - dx * (W / 2),
      ]).fill({ color, alpha: leafAlpha * 0.85 * dim })
      // Midrib (skipped in dense canopies: saves a stroke per leaflet).
      if (!dense) {
        g.moveTo(bx, by)
          .lineTo(bx + dx * L, by + dy * L)
          .stroke({ width: Math.max(1, 0.22 * s), color: shadeColor(marks.leaf, 0.65), alpha: leafAlpha * 0.7 * dim })
      }
      return
    }
    // Pointed-oval leaflet: base, two shoulders, tip.
    const nx = -dy
    const ny = dx
    g.poly([
      bx, by,
      bx + dx * L * 0.35 + nx * (W / 2), by + dy * L * 0.35 + ny * (W / 2),
      bx + dx * L, by + dy * L,
      bx + dx * L * 0.35 - nx * (W / 2), by + dy * L * 0.35 - ny * (W / 2),
      ]).fill({ color, alpha: leafAlpha * 0.85 * dim })
      // Midrib (skipped in dense canopies: saves a stroke per leaflet).
      if (!dense) {
        g.moveTo(bx, by)
          .lineTo(bx + dx * L, by + dy * L)
          .stroke({ width: Math.max(1, 0.22 * s), color: shadeColor(marks.leaf, 0.65), alpha: leafAlpha * 0.7 * dim })
      }
  }
  // Canopy volume blobs first (back layer): soft filler under the leaflets.
  for (const b of marks.blobs ?? []) {
    if (revealed && !revealed.has(b.tipId)) continue
    const sw = swayFor(b.tipId, 2)
    const cx = ox + (b.x + sw.dx * 0.6) * s
    const cy = oy + (b.y + sw.dy * 0.6) * s
    g.ellipse(cx, cy, Math.max(1.5, b.rx * s), Math.max(1.2, b.ry * s))
      .fill({ color: shadeColor(marks.leaf, b.shade), alpha: leafAlpha * 0.22 })
  }
  // Back layer, then glow + front layer so foreground leaves pop.
  for (const [tipId, leaflets] of groups) {
    const tip = marks.tipPos.get(tipId)
    if (!tip) continue
    const tx = ox + tip.x * s
    const ty = oy + tip.y * s
    for (const m of leaflets) {
      if (m.layer !== 0) continue
      paintLeaflet(tx, ty, m, 0.85)
    }
  }
  for (const [tipId, leaflets] of groups) {
    const tip = marks.tipPos.get(tipId)
    if (!tip) continue
    const tx = ox + tip.x * s
    const ty = oy + tip.y * s
    if (marks.showGlow) {
      const haloR = Math.max(3, leaflets[0].len * s * 1.1)
      g.circle(tx, ty, haloR).fill({ color: marks.glow, alpha: leafAlpha * 0.12 })
    }
    for (const m of leaflets) {
      if (m.layer !== 1) continue
      paintLeaflet(tx, ty, m, 1)
    }
  }
  // Weeping strands (sway amplified at the hanging end).
  for (const m of marks.strands) {
    if (revealed && !revealed.has(m.tipId)) continue
    const sw = swayFor(m.tipId, 3)
    const cx = ox + m.x * s
    const cy = oy + m.y * s
    const ex = cx + (m.sway + sw.dx * 1.5) * s
    const ey = Math.min(oy + GROUND_Y * s, cy + (m.len + sw.dy * 1.5) * s)
    const qx = cx + (ex - cx) * 0.2
    const qy = cy + (ey - cy) * 0.6
    g.moveTo(cx, cy)
      .quadraticCurveTo(qx, qy, ex, ey)
      .stroke({ width: Math.max(1, 0.8 * s), color: shadeColor(marks.leaf, 0.8), alpha: leafAlpha * 0.75 })
    for (const t of [0.35, 0.65, 0.95]) {
      const u = 1 - t
      const dx = u * u * cx + 2 * u * t * qx + t * t * ex
      const dy = u * u * cy + 2 * u * t * qy + t * t * ey
      g.ellipse(dx, dy, Math.max(1, 1.1 * s) * 0.6, Math.max(1, 1.1 * s) * 1.2)
        .fill({ color: marks.leaf, alpha: leafAlpha * 0.8 })
    }
  }
  // Sagging vines between branch points (sway with the anchor tip).
  for (const v of marks.vines ?? []) {
    if (revealed && !revealed.has(v.tipId)) continue
    const sw = swayFor(v.tipId, 2)
    const x1 = ox + (v.x1 + sw.dx * 0.7) * s
    const y1 = oy + (v.y1 + sw.dy * 0.7) * s
    const x2 = ox + (v.x2 + sw.dx * 0.7) * s
    const y2 = oy + (v.y2 + sw.dy * 0.7) * s
    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2 + v.sag * s
    g.moveTo(x1, y1)
      .quadraticCurveTo(mx, my, x2, y2)
      .stroke({ width: Math.max(1, 0.45 * s), color: shadeColor(marks.leaf, 0.75), alpha: leafAlpha * 0.7 })
    // Two small leaves riding the cable.
    for (const t of [0.35, 0.7]) {
      const u = 1 - t
      const dx = u * u * x1 + 2 * u * t * mx + t * t * x2
      const dy = u * u * y1 + 2 * u * t * my + t * t * y2
      g.ellipse(dx, dy, Math.max(1, 0.9 * s) * 0.6, Math.max(1, 0.9 * s) * 1.1)
        .fill({ color: marks.leaf, alpha: leafAlpha * 0.8 })
    }
  }
  // Adornments (heavy fruit sways least). Phase comes from each mark's
  // anchor tip so blossoms/berries dance with their own branch (same fix
  // as task fruits) instead of pulsing in lockstep.
  for (const m of marks.adornments) {
    const sw = swaying ? swayOffset(m.tipId, marks.seed, 1, timeSec as number) : { dx: 0, dy: 0 }
    const cx = ox + (m.x + sw.dx * 0.5) * s
    const cy = oy + (m.y + sw.dy * 0.5) * s
    if (m.kind === 'blossom') {
      const r = Math.max(1.6, 1.5 * s)
      g.circle(cx - r * 0.55, cy, r * 0.62).fill({ color: m.color, alpha: leafAlpha * 0.9 })
      g.circle(cx + r * 0.55, cy, r * 0.62).fill({ color: m.color, alpha: leafAlpha * 0.9 })
      g.circle(cx, cy - r * 0.55, r * 0.62).fill({ color: m.color, alpha: leafAlpha * 0.9 })
      g.circle(cx, cy, r * 0.42).fill({ color: 0xffffff, alpha: leafAlpha * 0.85 })
    } else if (m.kind === 'berry') {
      const r = Math.max(1.4, 1.3 * s)
      g.circle(cx, cy, r).fill({ color: m.color, alpha: leafAlpha * 0.95 })
      g.circle(cx + marks.lightSign * r * 0.3, cy - r * 0.3, r * 0.35).fill({ color: 0xffffff, alpha: leafAlpha * 0.6 })
    } else {
      // samara: paired winged seed — stem + two wings.
      const w = Math.max(1.6, 1.7 * s)
      g.moveTo(cx, cy).lineTo(cx, cy - w).stroke({ width: Math.max(1, 0.5 * s), color: m.color, alpha: leafAlpha * 0.8 })
      g.ellipse(cx - w * 0.45, cy - w * 0.9, w * 0.5, w * 0.28).fill({ color: m.color, alpha: leafAlpha * 0.85 })
      g.ellipse(cx + w * 0.45, cy - w * 0.9, w * 0.5, w * 0.28).fill({ color: m.color, alpha: leafAlpha * 0.85 })
    }
  }
  paintTaskFruits(g, marks, s, ox, oy, alpha * style.fruit, swaying ? (timeSec as number) : null, revealed)
}

/**
 * Completed tasks hanging from the branches. Dots = circles, leaves =
 * pointed ovals, diamonds = rotated squares, stars = glow-backed circles.
 * Gentle sway; filtered by the reveal set during growth animation.
 */
export function paintTaskFruits(
  g: Graphics,
  marks: FoliageMarks,
  s: number,
  ox: number,
  oy: number,
  alpha: number,
  timeSec: number | null,
  revealed?: Set<number>,
): void {
  // Back-to-front: higher (smaller y) fruits paint first so rear fruits
  // don't pop over front foliage.
  const ordered = [...marks.fruits].sort((a, b) => a.y - b.y)
  for (const m of ordered) {
    if (revealed && !revealed.has(m.tipId)) continue
    // Sway from the host tip's phase so each fruit dances with its branch
    // instead of in lockstep with same-length ids.
    const sw = timeSec !== null ? swayOffset(m.tipId, marks.seed, 2, timeSec) : { dx: 0, dy: 0 }
    const cx = ox + (m.x + sw.dx * 0.6) * s
    const cy = oy + (m.y + sw.dy * 0.6) * s
    // Stem: a petiole-like attachment so offset fruits don't float.
    const tip = marks.tipPos.get(m.tipId)
    if (tip) {
      g.moveTo(ox + tip.x * s, oy + tip.y * s)
        .lineTo(cx, cy)
        .stroke({ width: Math.max(1, 0.3 * s), color: shadeColor(m.color, 0.7), alpha: alpha * 0.6 })
    }
    const r = Math.max(1.6, m.size * s)
    if (m.glow) {
      g.circle(cx, cy, r * 1.9).fill({ color: m.color, alpha: alpha * 0.22 })
    }
    if (m.shape === 'leaf') {
      g.ellipse(cx, cy, r * 0.62, r).fill({ color: m.color, alpha: alpha * 0.95 })
      g.circle(cx + marks.lightSign * r * 0.2, cy - r * 0.25, r * 0.22).fill({ color: 0xffffff, alpha: alpha * 0.55 })
    } else if (m.shape === 'diamond') {
      g.poly([cx, cy - r, cx + r * 0.8, cy, cx, cy + r, cx - r * 0.8, cy]).fill({ color: m.color, alpha: alpha * 0.95 })
      g.circle(cx + marks.lightSign * r * 0.2, cy - r * 0.25, r * 0.2).fill({ color: 0xffffff, alpha: alpha * 0.55 })
    } else {
      // dot + star share the round body; stars add the glow halo above.
      g.circle(cx, cy, r).fill({ color: m.color, alpha: alpha * 0.95 })
      g.circle(cx + marks.lightSign * r * 0.3, cy - r * 0.3, r * 0.32).fill({ color: 0xffffff, alpha: alpha * 0.6 })
    }
  }
}
