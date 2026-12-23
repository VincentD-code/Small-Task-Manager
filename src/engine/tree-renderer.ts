import { Graphics } from 'pixi.js'
import type { Container, Application } from 'pixi.js'
import type { AdornmentMark, CanopyBlobMark, GrowthNode, LeafClusterMark, StrandMark, TreeGrowthState, VineMark } from './tree-growth'
import { deriveAdornments, deriveCanopyBlobs, deriveLeafClusters, deriveStrands, deriveVines, DENSE_LEAFLET_THRESHOLD, getSpeciesCanopy, GROUND_Y, leafShapeFor, orderZeroChains, TRUNK_X, WORLD_WIDTH, WORLD_HEIGHT } from './tree-growth'
import { prefersReducedMotion } from './tree-particles'
import { isBranchMeshEnabled, stripForPath, stripForSegment } from './branch-mesh'
import { lightSignFor, readFlag, readLayerSolo, readLightDir } from '../platform/flags'
import type { FruitMark } from './task-ornaments'

interface VisualOverrides {
  trunkColor?: number
  leafColor?: number
  glowColor?: number
  thicknessMult?: number
  showGlow?: boolean
}

const NO_OVERRIDES: VisualOverrides = {}

/**
 * Taskwood styling: how much of each layer stays visible. FULL renders the
 * normal grove tree; TASKWOOD fades bark to a ghost so the tree reads as
 * made of its completed-task fruits (leaves dimmed, fruits full).
 * Ground + seed stay full in both: they are stage, not wood.
 */
export interface WoodStyle {
  wood: number
  leaf: number
  fruit: number
}

export const FULL_STYLE: WoodStyle = { wood: 1, leaf: 1, fruit: 1 }
export const TASKWOOD_STYLE: WoodStyle = { wood: 0.12, leaf: 0.35, fruit: 1 }

const TRUNK_COLORS: Record<string, number> = {
  grove: 0x5C3A1E,
  oak: 0x5C3A1E,
  willow: 0x6B4226,
  cherry_blossom: 0x4A2C1A,
  pine: 0x3D2B1F,
  bamboo: 0x4A5D23,
  maple: 0x5C3A1E,
  juniper: 0x2D1F0E,
  redwood: 0x4A3520,
  bonsai: 0x6B4C2A,
  ginseng: 0x8B6B3C,
  lotus: 0x3E2723,
  yggdrasil: 0x2C1810,
  baobab: 0x5D4037,
  sakura: 0x3E2723,
}

const LEAF_COLORS: Record<string, number> = {
  grove: 0x4A7C3F,
  oak: 0x4A7C3F,
  willow: 0x6B8F5E,
  cherry_blossom: 0xF4A4B8,
  pine: 0x2D5A1E,
  bamboo: 0x7BA05B,
  maple: 0xD4722A,
  juniper: 0x3A6B35,
  redwood: 0x1A4A1E,
  bonsai: 0x5A8F4F,
  ginseng: 0x6B8F4A,
  lotus: 0xF0E6D3,
  yggdrasil: 0x4A8F3F,
  baobab: 0x6B9B5A,
  sakura: 0xFFB7C5,
}

const GLOW_COLORS: Record<string, number> = {
  grove: 0x8BC77A,
  oak: 0x8BC77A,
  willow: 0xA8D49E,
  cherry_blossom: 0xFFD0D8,
  pine: 0x6AAF5A,
  bamboo: 0xB5DBA0,
  maple: 0xF0A050,
  juniper: 0x7ABF6A,
  redwood: 0x5A9F4A,
  bonsai: 0x9AD48A,
  ginseng: 0xA0C880,
  lotus: 0xFFF8E8,
  yggdrasil: 0x80C86E,
  baobab: 0xA3D494,
  sakura: 0xFFD0DA,
}

function trunkColor(overrides: VisualOverrides, species: string): number {
  return overrides.trunkColor ?? TRUNK_COLORS[species] ?? TRUNK_COLORS.oak
}

function leafColor(overrides: VisualOverrides, species: string): number {
  return overrides.leafColor ?? LEAF_COLORS[species] ?? LEAF_COLORS.oak
}

function glowColor(overrides: VisualOverrides, species: string): number {
  return overrides.glowColor ?? GLOW_COLORS[species] ?? GLOW_COLORS.oak
}

function shouldGlow(overrides: VisualOverrides, state: TreeGrowthState): boolean {
  // Matches the "Glowing Tree" stage-8 name.
  return overrides.showGlow ?? state.growthStage >= 8
}

/** Uniform fit: one scale + centering so wide/short panels never stretch the tree. */
export function viewTransform(width: number, height: number): { s: number; ox: number; oy: number } {
  const s = Math.max(0.1, Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT))
  return { s, ox: (width - WORLD_WIDTH * s) / 2, oy: (height - WORLD_HEIGHT * s) / 2 }
}

function paintGround(g: Graphics, width: number, height: number): void {
  const { s, ox, oy } = viewTransform(width, height)
  const gy = oy + GROUND_Y * s
  const stripH = Math.max(2, 2.5 * s)
  // Soft shadow under the trunk + two-tone soil strip (ink-wash feel).
  g.ellipse(ox + TRUNK_X * s, gy + stripH * 0.4, 16 * s, 3.2 * s).fill({ color: 0x000000, alpha: 0.35 })
  g.rect(ox, gy, WORLD_WIDTH * s, stripH).fill({ color: 0x2a201a, alpha: 0.85 })
  g.rect(ox, gy + stripH * 0.55, WORLD_WIDTH * s, stripH * 0.45).fill({ color: 0x1d150f, alpha: 0.85 })
}

function paintRoots(
  g: Graphics,
  state: TreeGrowthState,
  width: number,
  height: number,
  overrides: VisualOverrides,
  woodAlpha = 1,
): void {
  const canopy = getSpeciesCanopy(state.species)
  if (state.growthStage < 1 || canopy.rootCount <= 0) return

  const { s, ox, oy } = viewTransform(width, height)
  const baseX = ox + TRUNK_X * s
  const baseY = oy + GROUND_Y * s
  const color = trunkColor(overrides, state.species)
  // Progressive growth: stub roots at stages 1-2 so seedlings sit IN the
  // ground, full count from stage 3 reaching full size ~stage 7.
  const young = state.growthStage < 3
  const count = young ? Math.min(2, canopy.rootCount) : canopy.rootCount
  const growthT = young ? 0.3 : Math.min(1, Math.max(0.25, (state.growthStage - 2) / 5))
  const mult = overrides.thicknessMult ?? 1

  let h = (((state.seed * 9301 + 49297) % 233280) + 233280) % 233280
  const rng = () => {
    h = (((h * 9301 + 49297) % 233280) + 233280) % 233280
    return h / 233280
  }

  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) / 2) * (canopy.rootSpread / Math.max(1, count)) * s
    const len = (canopy.rootDepth + rng() * 4) * s * growthT
    const endX = baseX + spread * growthT + (rng() - 0.5) * len * 0.4
    const endY = baseY + (0.25 + rng() * 0.3) * len
    // Same scale family as branches (thickness*s*0.9), slightly thinner.
    const w = Math.max(1, canopy.maxThickness * 0.45 * mult * s * 0.9 * growthT)
    g.moveTo(baseX, baseY)
      .quadraticCurveTo(baseX + (endX - baseX) * 0.5, baseY + (endY - baseY) * 0.35, endX, endY)
      .stroke({ width: w, color, alpha: 0.7 * woodAlpha })
  }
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

/** LocalStorage escape hatch for the foliage-wind ticker. */
export const WIND_FLAG = 'task-tree-wind'
/** Pre-rebrand key; read once as fallback, then migrated away. */
const LEGACY_WIND_FLAG = 'spirit-bonsai-wind'

export function isWindEnabled(storage?: { getItem: (k: string) => string | null }): boolean {
  try {
    return readFlag(WIND_FLAG, LEGACY_WIND_FLAG, storage ?? undefined) !== 'off'
  } catch {
    return true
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
export function getFoliageMarks(state: TreeGrowthState, fruits: FruitMark[] = [], _ignored?: unknown): FoliageMarks {
  const overrides = NO_OVERRIDES
  const solo = readLayerSolo()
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
    lightSign: lightSignFor(readLightDir()),
    tipPos: new Map(state.nodes.map((n) => [n.id, n])),
    species: state.species,
    seed: state.seed,
    leaf: leafColor(overrides, state.species),
    glow: glowColor(overrides, state.species),
    showGlow: shouldGlow(overrides, state),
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
    const color = shadeColor(marks.leaf, m.shade * canopyShade(m.order) * backDim * facing)
    const sw = swayFor(m.tipId, m.order)
    const cx = ox + (m.x + sw.dx) * s
    const cy = oy + (m.y + sw.dy) * s
    const dx = Math.cos(m.angle)
    const dy = Math.sin(m.angle)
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
        const pa = (p / 5) * Math.PI * 2 + m.angle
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

function paintSeed(
  g: Graphics,
  s: number,
  ox: number,
  oy: number,
  color: number,
  leaf: number,
): void {
  const r = 8 * s
  const baseY = oy + GROUND_Y * s
  g.ellipse(ox + TRUNK_X * s, baseY, r, r * 0.7).fill({ color, alpha: 0.9 })
  g.ellipse(ox + TRUNK_X * s, baseY, r * 0.3, r * 0.2).fill({ color: leaf, alpha: 0.4 })
  // Ghost sprout: a first-run promise of the tree (stage grows real branches).
  const sx = ox + TRUNK_X * s
  const topY = baseY - r * 2.2
  g.moveTo(sx, baseY - r * 0.5)
    .quadraticCurveTo(sx + r * 0.2, baseY - r * 1.4, sx, topY)
    .stroke({ width: Math.max(1, 0.8 * s), color: leaf, alpha: 0.5 })
  g.ellipse(sx - r * 0.55, topY + r * 0.3, r * 0.5, r * 0.28).fill({ color: leaf, alpha: 0.45 })
  g.ellipse(sx + r * 0.55, topY + r * 0.1, r * 0.5, r * 0.28).fill({ color: leaf, alpha: 0.45 })
}

export function branchAlpha(thickness: number, maxThickness: number): number {
  return Math.min(1, 0.45 + 0.55 * (thickness / Math.max(1, maxThickness)))
}

/**
 * Bottle-trunk profile (baobab): gaussian swell centered low on the trunk.
 * Everything else returns 1. Applied to order-0 segments only.
 */
export function trunkProfileMult(species: string, yWorld: number): number {
  if (species !== 'baobab') return 1
  const d = (yWorld - 58) / 16
  return 1 + 1.5 * Math.exp(-d * d)
}

function shadeColor(hex: number, factor: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 0xff) * factor)))
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 0xff) * factor)))
  const b = Math.min(255, Math.max(0, Math.round((hex & 0xff) * factor)))
  return (r << 16) | (g << 8) | b
}

/**
 * Canvas2D mirror of shadeColor for Grove thumbnails: same factor math,
 * returned as a css hex string. Pure for testing.
 */
export function shadeCss(hex: number, factor: number): string {
  return `#${shadeColor(hex, factor).toString(16).padStart(6, '0')}`
}

/**
 * Bamboo culm joint rings: short dark bars across order-0 stalks.
 */
function paintCulmJoints(
  g: Graphics,
  state: TreeGrowthState,
  s: number,
  ox: number,
  oy: number,
  trunk: number,
  mult: number,
  revealed?: Set<number>,
  woodAlpha = 1,
): void {
  if (state.species !== 'bamboo') return
  const dark = shadeColor(trunk, 0.65)
  for (const n of state.nodes) {
    if (n.order !== 0 || n.parentId === null) continue
    if (revealed && !revealed.has(n.id)) continue
    const w = Math.max(2, n.thickness * mult * s * 0.9)
    g.rect(ox + n.x * s - w / 2, oy + n.y * s - 1, w, 2).fill({ color: dark, alpha: 0.9 * woodAlpha })
  }
}

/**
 * One skeleton segment as a tapered curved strip (branch-mesh spike).
 * All geometry is computed in screen space; widths are screen px.
 */
function paintBranchSegment(
  g: Graphics,
  gx: number | null,
  gy: number | null,
  px: number,
  py: number,
  cx: number,
  cy: number,
  baseWidth: number,
  tipWidth: number,
  flared: boolean,
  color: number,
  alpha: number,
): void {
  const poly = stripForSegment(gx, gy, px, py, cx, cy, { baseWidth, tipWidth, flared })
  g.poly(poly).fill({ color, alpha })
}

function screenBranchWidths(
  parentThickness: number,
  nodeThickness: number,
  mult: number,
  s: number,
  taper: { start: number; end: number } = { start: 1, end: 1 },
): { baseW: number; tipW: number } {
  return {
    baseW: Math.max(1, parentThickness * mult * s * 0.9) * taper.start,
    tipW: Math.max(1, nodeThickness * mult * s * 0.9) * taper.end,
  }
}

/**
 * Fork parents (2+ children): collar sites. Pure for testing.
 */
export function forkNodeIds(nodes: { id: number; parentId: number | null }[]): Set<number> {
  const childCount = new Map<number, number>()
  for (const n of nodes) {
    if (n.parentId !== null) childCount.set(n.parentId, (childCount.get(n.parentId) ?? 0) + 1)
  }
  const forks = new Set<number>()
  for (const [id, count] of childCount) {
    if (count >= 2) forks.add(id)
  }
  return forks
}

/**
 * Canopy ambient-occlusion factor: older inner wood (order ≤ 2) reads darker
 * than outer new growth. Pure for testing.
 */
export function canopyShade(order: number): number {
  return order <= 2 ? 0.9 : 1
}

/**
 * Bark fissures (dark center lines on trunk + main limbs) and branch collars
 * (bulges where a parent forks into 2+ children). Second pass over the
 * skeleton, order ≤ 1 only — twigs stay smooth.
 */
function paintBarkAndCollars(
  g: Graphics,
  state: TreeGrowthState,
  byId: Map<number, { x: number; y: number; thickness: number; order?: number; parentId: number | null; id: number }>,
  s: number,
  ox: number,
  oy: number,
  color: number,
  mult: number,
  revealed?: Set<number>,
  woodAlpha = 1,
): void {
  const dark = shadeColor(color, 0.55)
  const light = shadeColor(color, 1.3)
  const lightSign = lightSignFor(readLightDir())
  const forks = forkNodeIds(state.nodes)
  const collared = new Set<number>()
  // Trunk grain follows every leader chain as three unbroken polylines, so
  // it can't reintroduce the seams the unified strips removed. Skipped
  // during growth sweeps (revealed set): the animation keeps per-segment
  // detail.
  type BarkNode = { x: number; y: number; thickness: number; order?: number; parentId: number | null; id: number }
  const chainNodes: BarkNode[][] = !revealed
    ? orderZeroChains(state.nodes)
      .map((ids) => ids.map((id) => byId.get(id)).filter((n): n is BarkNode => n !== undefined))
      .filter((c) => c.length >= 2)
    : []
  const onTrunk = new Set<number>()
  for (const c of chainNodes) for (let i = 1; i < c.length; i++) onTrunk.add(c[i].id)
  for (const chainIds of chainNodes) {
    const pts = chainIds.map((n) => ({ x: ox + n.x * s, y: oy + n.y * s }))
    // One path per line: center fissure + light/shadow flanks. Each station
    // offsets along the local normal (central-difference tangent), so the
    // grain hugs the trunk through every joint.
    const paths: Array<{ line: Array<[number, number]>; strokeColor: number; widthFrac: number; alpha: number }> = [
      { line: [], strokeColor: dark, widthFrac: 0.28, alpha: 0.35 },
      { line: [], strokeColor: light, widthFrac: 0.12, alpha: 0.28 },
      { line: [], strokeColor: dark, widthFrac: 0.12, alpha: 0.3 },
    ]
    for (let i = 0; i < pts.length; i++) {
      const ax = pts[Math.max(0, i - 1)]
      const bx = pts[Math.min(pts.length - 1, i + 1)]
      let dx = bx.x - ax.x
      let dy = bx.y - ax.y
      const len = Math.hypot(dx, dy) || 1
      dx /= len
      dy /= len
      const { baseW } = screenBranchWidths(
        chainIds[Math.max(0, i - 1)].thickness, chainIds[i].thickness, mult, s,
      )
      const sides = [0, lightSign, -lightSign]
      for (let k = 0; k < paths.length; k++) {
        paths[k].line.push([
          pts[i].x + -dy * baseW * 0.22 * sides[k],
          pts[i].y + dx * baseW * 0.22 * sides[k],
        ])
      }
    }
    for (const p of paths) {
      g.moveTo(p.line[0][0], p.line[0][1])
      for (let i = 1; i < p.line.length; i++) g.lineTo(p.line[i][0], p.line[i][1])
      const { baseW: trunkBase } = screenBranchWidths(
        chainIds[0].thickness, chainIds[0].thickness, mult, s,
      )
      g.stroke({ width: Math.max(1, trunkBase * p.widthFrac), color: p.strokeColor, alpha: p.alpha * woodAlpha })
    }
  }
  for (const node of state.nodes) {
    if (node.parentId === null) continue
    if (revealed && !revealed.has(node.id)) continue
    const parent = byId.get(node.parentId)
    if (!parent) continue
    const order = Number.isInteger(node.order) ? (node.order as number) : 3
    if (order > 1) continue
    const { baseW } = screenBranchWidths(parent.thickness, node.thickness, mult, s)
    // Trunk segments are covered by the chain polylines above (except during
    // growth sweeps, when no chain is drawn and per-segment detail applies).
    if (!onTrunk.has(node.id)) {
      const px = ox + parent.x * s
      const py = oy + parent.y * s
      const nx = ox + node.x * s
      const ny = oy + node.y * s
      // Fissure along the segment center.
      g.moveTo(px, py)
        .lineTo(nx, ny)
        .stroke({ width: Math.max(1, baseW * 0.28), color: dark, alpha: 0.35 * woodAlpha })
      // Bark grain: paired light/shadow lines flanking the trunk (order-0),
      // highlight on the light side (GenTree bark texture, flip-aware).
      if (order === 0) {
        const dx = nx - px
        const dy = ny - py
        const len = Math.hypot(dx, dy) || 1
        const oxff = (-dy / len) * baseW * 0.22
        const oyff = (dx / len) * baseW * 0.22
        g.moveTo(px + oxff * lightSign, py + oyff * lightSign)
          .lineTo(nx + oxff * lightSign, ny + oyff * lightSign)
          .stroke({ width: Math.max(1, baseW * 0.12), color: light, alpha: 0.28 * woodAlpha })
        g.moveTo(px - oxff * lightSign, py - oyff * lightSign)
          .lineTo(nx - oxff * lightSign, ny - oyff * lightSign)
          .stroke({ width: Math.max(1, baseW * 0.12), color: dark, alpha: 0.3 * woodAlpha })
      }
    }
    // Collar where this segment leaves a forking parent (once per fork).
    if (forks.has(parent.id) && !collared.has(parent.id)) {
      collared.add(parent.id)
      const r = Math.max(1.5, baseW * 0.55)
      g.ellipse(ox + parent.x * s, oy + parent.y * s, r, r * 0.75)
        .fill({ color, alpha: 0.85 * woodAlpha })
    }
  }
}

export function getTreeColors(species: string, _ignored?: unknown): { trunk: number; leaf: number; glow: number } {
  const overrides = NO_OVERRIDES
  return { trunk: trunkColor(overrides, species), leaf: leafColor(overrides, species), glow: glowColor(overrides, species) }
}

/**
 * Shared skeleton pass (branches + bark/collars) for the full and
 * structure-only painters. The growth animation keeps its own partial-segment
 * loop and calls the bark painter directly.
 */
function paintBranches(
  g: Graphics,
  state: TreeGrowthState,
  s: number,
  ox: number,
  oy: number,
  color: number,
  mult: number,
  style: WoodStyle,
): void {
  const canopy = getSpeciesCanopy(state.species)
  const taper = { start: canopy.taperStart ?? 1, end: canopy.taperEnd ?? 0.55 }
  const byId = new Map(state.nodes.map((n) => [n.id, n] as [number, GrowthNode]))
  const meshOn = isBranchMeshEnabled()
  // Unified order-0 wood: every leader path (the trunk, each bamboo culm)
  // paints as ONE polygon at ONE alpha, so joints can't crack or
  // double-blend into triangle seams.
  const trunkIds = new Set<number>()
  if (meshOn) {
    for (const ids of orderZeroChains(state.nodes)) {
      const chain = ids
        .map((id) => byId.get(id))
        .filter((n): n is GrowthNode => n !== undefined)
      if (chain.length < 2) continue
      const stations = chain.map((n, i) => {
        const f = chain.length === 1 ? 0 : i / (chain.length - 1)
        const taperK = taper.start + (taper.end - taper.start) * f
        return {
          x: ox + n.x * s,
          y: oy + n.y * s,
          width: Math.max(1, n.thickness * mult * s * 0.9) * taperK * trunkProfileMult(state.species, n.y),
        }
      })
      const top = Math.max(...chain.map((n) => n.thickness))
      g.poly(stripForPath(stations, chain[0].parentId === null))
        .fill({ color, alpha: branchAlpha(top, canopy.maxThickness) * style.wood })
      for (let i = 1; i < chain.length; i++) trunkIds.add(chain[i].id)
    }
  }
  for (const node of state.nodes) {
    if (node.parentId === null || trunkIds.has(node.id)) continue
    const parent = byId.get(node.parentId)
    if (!parent) continue
    const alpha = branchAlpha(node.thickness, canopy.maxThickness) * style.wood
    // Bottle-trunk swell on baobab order-0 segments.
    const profile = parent.order === 0 && node.order === 0
      ? trunkProfileMult(state.species, (parent.y + node.y) / 2)
      : 1
    if (meshOn) {
      const grand = parent.parentId !== null ? byId.get(parent.parentId) : undefined
      const { baseW, tipW } = screenBranchWidths(parent.thickness, node.thickness, mult, s, taper)
      paintBranchSegment(
        g,
        grand ? ox + grand.x * s : null,
        grand ? oy + grand.y * s : null,
        ox + parent.x * s,
        oy + parent.y * s,
        ox + node.x * s,
        oy + node.y * s,
        baseW * profile,
        tipW * profile,
        parent.parentId === null,
        color,
        alpha,
      )
      continue
    }
    const w = Math.max(1, node.thickness * mult * s * 0.9) * profile * ((taper.start + taper.end) / 2)
    g.moveTo(ox + parent.x * s, oy + parent.y * s)
      .lineTo(ox + node.x * s, oy + node.y * s)
      .stroke({ width: w, color, alpha })
  }

  paintBarkAndCollars(g, state, byId, s, ox, oy, color, mult, undefined, style.wood)
}

function paintAll(
  g: Graphics,
  state: TreeGrowthState,
  fruits: FruitMark[] = [],
  width: number,
  height: number,
  style: WoodStyle = FULL_STYLE,
): void {
  const overrides = NO_OVERRIDES
  const { s, ox, oy } = viewTransform(width, height)
  const color = trunkColor(overrides, state.species)

  paintGround(g, width, height)

  // Seed fallback for any ungrown/stalled single-node tree, not just stage 0.
  if (state.nodes.length <= 1) {
    paintSeed(g, s, ox, oy, color, leafColor(overrides, state.species))
    return
  }

  paintRoots(g, state, width, height, overrides, style.wood)

  const mult = overrides.thicknessMult ?? 1
  paintBranches(g, state, s, ox, oy, color, mult, style)

  paintFoliage(g, getFoliageMarks(state, fruits), s, ox, oy, 1, null, undefined, style)

  paintCulmJoints(g, state, s, ox, oy, color, mult, undefined, style.wood)
}

/**
 * Structure layer only (ground, seed, roots, branches, bark, joints) — drawn once. Foliage lives in its own layer so wind can
 * move it without repainting the skeleton. Used by drawWindTree.
 */
function paintStructureOnly(
  g: Graphics,
  state: TreeGrowthState,
  _fruits: FruitMark[] = [],
  width: number,
  height: number,
  style: WoodStyle = FULL_STYLE,
): void {
  const overrides = NO_OVERRIDES
  const { s, ox, oy } = viewTransform(width, height)
  const color = trunkColor(overrides, state.species)

  paintGround(g, width, height)

  if (state.nodes.length <= 1) {
    paintSeed(g, s, ox, oy, color, leafColor(overrides, state.species))
    return
  }

  paintRoots(g, state, width, height, overrides, style.wood)

  const mult = overrides.thicknessMult ?? 1
  paintBranches(g, state, s, ox, oy, color, mult, style)

  paintCulmJoints(g, state, s, ox, oy, color, mult, undefined, style.wood)
}

export function drawTree(
  container: Container,
  width: number,
  height: number,
  state: TreeGrowthState,
  fruits: FruitMark[] = [],
  style: WoodStyle = FULL_STYLE,
): () => void {
  const g = new Graphics()
  container.addChild(g)
  paintAll(g, state, fruits, width, height, style)
  return () => {
    try {
      if (container.children.includes(g as never)) container.removeChild(g)
    } catch {
      // container already destroyed — nothing to detach
    }
    g.destroy({ children: true })
  }
}

function detachGraphic(container: Container, g: Graphics): void {
  try {
    if (container.children.includes(g as never)) container.removeChild(g)
  } catch {
    // container already destroyed — nothing to detach
  }
  g.destroy({ children: true })
}

/**
 * Persistent foliage wind: own Graphics + ticker repainting cached foliage
 * marks with per-tip phase sway. Branches stay in the static layer (drawn
 * once) — only foliage moves, so the per-frame cost is bounded. Reduced
 * motion or flag-off paints one static frame with no ticker.
 */
export function startFoliageWind(
  app: Application,
  container: Container,
  width: number,
  height: number,
  state: TreeGrowthState,
  fruits: FruitMark[] = [],
  style: WoodStyle = FULL_STYLE,
): () => void {
  const g = new Graphics()
  container.addChild(g)
  const { s, ox, oy } = viewTransform(width, height)
  const marks = getFoliageMarks(state, fruits)
  if (prefersReducedMotion() || !isWindEnabled()) {
    paintFoliage(g, marks, s, ox, oy, 1, null, undefined, style)
    return () => detachGraphic(container, g)
  }
  let time = ((state.seed % 1000) / 1000) * Math.PI * 2
  const tick = (ticker: { deltaTime?: number }) => {
    const dt = Math.min(4, Math.max(0.1, ticker?.deltaTime ?? 1)) / 60
    time += dt
    g.clear()
    paintFoliage(g, marks, s, ox, oy, 1, time, undefined, style)
  }
  paintFoliage(g, marks, s, ox, oy, 1, time, undefined, style)
  app.ticker.add(tick)
  return () => {
    try {
      app.ticker?.remove(tick)
    } catch {
      // ticker already destroyed
    }
    detachGraphic(container, g)
  }
}

/**
 * Settled-tree path: static structure (branches, bark, roots, ground) drawn
 * once plus a live foliage-wind layer. Used instead of drawTree.
 */
export function drawWindTree(
  app: Application,
  container: Container,
  width: number,
  height: number,
  state: TreeGrowthState,
  fruits: FruitMark[] = [],
  style: WoodStyle = FULL_STYLE,
): () => void {
  const g = new Graphics()
  container.addChild(g)
  paintStructureOnly(g, state, fruits, width, height, style)
  const cleanupWind = startFoliageWind(app, container, width, height, state, fruits, style)
  return () => {
    try {
      cleanupWind()
    } catch {
      // ignore teardown races
    }
    detachGraphic(container, g)
  }
}

interface SegEntry {
  parentId: number
  childId: number
  progress: number
  speed: number
}

export function startTreeAnimation(
  app: Application,
  container: Container,
  width: number,
  height: number,
  state: TreeGrowthState,
  fruits: FruitMark[] = [],
  revealFromId: number,
  style: WoodStyle = FULL_STYLE,
): () => void {
  const overrides = NO_OVERRIDES
  const canopy = getSpeciesCanopy(state.species)
  const { s, ox, oy } = viewTransform(width, height)
  const color = trunkColor(overrides, state.species)
  const mult = overrides.thicknessMult ?? 1
  const g = new Graphics()
  container.addChild(g)

  const segments: SegEntry[] = []
  for (const node of state.nodes) {
    if (node.parentId === null) continue
    segments.push({
      parentId: node.parentId,
      childId: node.id,
      progress: node.id >= revealFromId ? 0 : 1,
      speed: 0.6 + ((node.id * 7919) % 233280) / 233280 * 0.4,
    })
  }

  const byId = new Map(state.nodes.map(n => [n.id, n]))
  const meshOn = isBranchMeshEnabled()
  const foliageMarks = getFoliageMarks(state, fruits)
  // Depth stagger: trunk first, canopy last (progress offset by depth).
  const depthCache = new Map<number, number>()
  const depthOf = (id: number): number => {
    const cached = depthCache.get(id)
    if (cached !== undefined) return cached
    let d = 0
    let cur = byId.get(id)
    const seen = new Set<number>()
    while (cur && cur.parentId !== null && !seen.has(cur.id)) {
      seen.add(cur.id)
      const parent = byId.get(cur.parentId)
      if (!parent) break
      d++
      cur = parent
      if (d > state.nodes.length) break
    }
    depthCache.set(id, d)
    return d
  }
  const maxDepth = Math.max(1, ...segments.map((sg) => depthOf(sg.childId)))
  const paint = () => {
    g.clear()
  paintGround(g, width, height)

  if (state.nodes.length <= 1) {
    paintSeed(g, s, ox, oy, color, leafColor(overrides, state.species))
    return
  }

  paintRoots(g, state, width, height, overrides, style.wood)

  const revealed = new Set<number>()
  // Roots are always revealed: seed-hung fruits (tipId = root id) must not
  // vanish during a growth sweep.
  for (const n of state.nodes) {
    if (n.parentId === null) revealed.add(n.id)
  }
  for (const seg of segments) {
      if (seg.progress <= 0) continue
      const parent = byId.get(seg.parentId)
      const child = byId.get(seg.childId)
      if (!parent || !child) continue
      // Stagger + ease-out so growth sweeps outward instead of popping.
      const stagger = (depthOf(seg.childId) / maxDepth) * 0.35
      const raw = Math.min(1, Math.max(0, (seg.progress - stagger) / (1 - stagger)))
      if (raw <= 0) continue
      const eased = 1 - (1 - raw) * (1 - raw)
      const px = parent.x + (child.x - parent.x) * eased
      const py = parent.y + (child.y - parent.y) * eased
      const alpha = branchAlpha(child.thickness, canopy.maxThickness) * style.wood
      const profile = parent.order === 0 && child.order === 0
        ? trunkProfileMult(state.species, (parent.y + child.y) / 2)
        : 1
      if (meshOn) {
        const grand = parent.parentId !== null ? byId.get(parent.parentId) : undefined
        const { baseW, tipW } = screenBranchWidths(parent.thickness, child.thickness, mult, s, {
          start: canopy.taperStart ?? 1,
          end: canopy.taperEnd ?? 0.55,
        })
        // Partial growth tapers toward the moving tip.
        paintBranchSegment(
          g,
          grand ? ox + grand.x * s : null,
          grand ? oy + grand.y * s : null,
          ox + parent.x * s,
          oy + parent.y * s,
          ox + px * s,
          oy + py * s,
          baseW * profile,
          (tipW * eased + 0.5) * profile,
          parent.parentId === null,
          color,
          alpha,
        )
      } else {
        const w = Math.max(1, child.thickness * mult * s * 0.9) * profile
          * (((canopy.taperStart ?? 1) + (canopy.taperEnd ?? 0.55)) / 2)
        g.moveTo(ox + parent.x * s, oy + parent.y * s)
          .lineTo(ox + px * s, oy + py * s)
          .stroke({ width: w, color, alpha })
      }

      if (eased >= 1) revealed.add(seg.childId)
    }

    paintBarkAndCollars(g, state, byId, s, ox, oy, color, mult, revealed, style.wood)

    paintCulmJoints(g, state, s, ox, oy, color, mult, revealed, style.wood)
    paintFoliage(g, foliageMarks, s, ox, oy, 1, time, revealed, style)
  }

  let time = ((state.seed % 1000) / 1000) * Math.PI * 2
  paint()

  let animating = true

  const tick = (ticker: { deltaTime?: number }) => {
    if (!animating) return
    const dt = Math.min(4, Math.max(0.1, ticker?.deltaTime ?? 1))
    let anyActive = false
    for (const seg of segments) {
      if (seg.progress >= 1) continue
      anyActive = true
      seg.progress += 0.025 * seg.speed * dt
      if (seg.progress >= 1) seg.progress = 1
    }
    if (!prefersReducedMotion()) time += dt / 60
    paint()
    if (!anyActive) app.ticker?.remove(tick)
  }

  app.ticker.add(tick)

  return () => {
    animating = false
    try {
      app.ticker?.remove(tick)
    } catch {
      // ticker already destroyed
    }
    try {
      if (container.children.includes(g as never)) container.removeChild(g)
    } catch {
      // container already destroyed — nothing to detach
    }
    g.destroy({ children: true })
  }
}