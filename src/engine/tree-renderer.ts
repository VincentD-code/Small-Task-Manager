import { Graphics } from 'pixi.js'
import type { Container, Application } from 'pixi.js'
import type { StrandMark, TreeGrowthState } from './tree-growth'
import { deriveAdornments, deriveStrands, getSpeciesCanopy, GROUND_Y, TRUNK_X, WORLD_WIDTH, WORLD_HEIGHT } from './tree-growth'
import { isBranchMeshEnabled, stripForSegment } from './branch-mesh'
import { getVisualOverrides, type VisualOverrides } from '../lib/mutation-visuals'
import type { Mutation } from '../types'

const TRUNK_COLORS: Record<string, number> = {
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
  // Matches the "Glowing Tree" stage-8 name; mutations can force it earlier.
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

function paintPoints(
  g: Graphics,
  state: TreeGrowthState,
  s: number,
  ox: number,
  oy: number,
  overrides: VisualOverrides,
): void {
  // Leaf-tinted potential halo instead of white dust; skip when dense.
  if (state.points.length > 600) return
  const color = leafColor(overrides, state.species)
  for (const p of state.points) {
    if (!p.alive || p.type !== 'crown') continue
    g.circle(ox + p.x * s, oy + p.y * s, Math.max(0.5, 0.55 * s))
      .fill({ color, alpha: 0.08 })
  }
}

function paintRoots(
  g: Graphics,
  state: TreeGrowthState,
  width: number,
  height: number,
  overrides: VisualOverrides,
): void {
  const canopy = getSpeciesCanopy(state.species)
  if (state.growthStage < 3 || canopy.rootCount <= 0) return

  const { s, ox, oy } = viewTransform(width, height)
  const baseX = ox + TRUNK_X * s
  const baseY = oy + GROUND_Y * s
  const color = trunkColor(overrides, state.species)
  // Progressive growth: roots emerge at stage 3 and reach full size ~stage 7.
  const growthT = Math.min(1, Math.max(0.25, (state.growthStage - 2) / 5))
  const mult = overrides.thicknessMult ?? 1

  let h = (((state.seed * 9301 + 49297) % 233280) + 233280) % 233280
  const rng = () => {
    h = (((h * 9301 + 49297) % 233280) + 233280) % 233280
    return h / 233280
  }

  for (let i = 0; i < canopy.rootCount; i++) {
    const spread = (i - (canopy.rootCount - 1) / 2) * (canopy.rootSpread / Math.max(1, canopy.rootCount)) * s
    const len = (canopy.rootDepth + rng() * 4) * s * growthT
    const endX = baseX + spread * growthT + (rng() - 0.5) * len * 0.4
    const endY = baseY + (0.25 + rng() * 0.3) * len
    // Same scale family as branches (thickness*s*0.9), slightly thinner.
    const w = Math.max(1, canopy.maxThickness * 0.45 * mult * s * 0.9 * growthT)
    g.moveTo(baseX, baseY)
      .quadraticCurveTo(baseX + (endX - baseX) * 0.5, baseY + (endY - baseY) * 0.35, endX, endY)
      .stroke({ width: w, color, alpha: 0.7 })
  }
}

function paintLeaf(
  g: Graphics,
  state: TreeGrowthState,
  nodeX: number,
  nodeY: number,
  s: number,
  overrides: VisualOverrides,
  alpha: number,
): void {
  const color = leafColor(overrides, state.species)
  const hash = ((nodeX * 31 + nodeY * 17) % 100 + 100) % 100
  const r = Math.max(1.5, (1.6 + (hash / 100) * 1.4) * s)
  const species = state.species
  // Per-species silhouettes: needles/droops for conifers/willow/bamboo,
  // blossom dots for flowering species, round canopy otherwise.
  if (species === 'pine' || species === 'redwood' || species === 'juniper') {
    g.ellipse(nodeX, nodeY, r * 0.55, r * 1.25).fill({ color, alpha: alpha * 0.85 })
  } else if (species === 'willow' || species === 'bamboo') {
    g.ellipse(nodeX, nodeY, r * 0.6, r * 1.5).fill({ color, alpha: alpha * 0.75 })
  } else if (species === 'sakura' || species === 'cherry_blossom' || species === 'lotus') {
    g.circle(nodeX, nodeY, r * 0.9).fill({ color, alpha: alpha * 0.9 })
    g.circle(nodeX - r * 0.5, nodeY - r * 0.4, r * 0.45).fill({ color: 0xffffff, alpha: alpha * 0.5 })
  } else {
    g.circle(nodeX, nodeY, r).fill({ color, alpha: alpha * 0.8 })
  }
  if (shouldGlow(overrides, state)) {
    g.circle(nodeX, nodeY, r * 2.2).fill({ color: glowColor(overrides, state.species), alpha: alpha * 0.12 })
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
 * Weeping strands hanging from willow tips: drooping quadratic chains with
 * leaf dots along their length.
 */
function paintStrands(
  g: Graphics,
  marks: StrandMark[],
  s: number,
  ox: number,
  oy: number,
  leaf: number,
  alpha: number,
  revealedUpToId?: number,
): void {
  for (const m of marks) {
    if (revealedUpToId !== undefined && m.tipId >= revealedUpToId) continue
    const cx = ox + m.x * s
    const cy = oy + m.y * s
    const ex = cx + m.sway * s
    const ey = Math.min(oy + GROUND_Y * s, cy + m.len * s)
    const qx = cx + (ex - cx) * 0.2
    const qy = cy + (ey - cy) * 0.6
    g.moveTo(cx, cy)
      .quadraticCurveTo(qx, qy, ex, ey)
      .stroke({ width: Math.max(1, 0.8 * s), color: shadeColor(leaf, 0.8), alpha: alpha * 0.75 })
    for (const t of [0.35, 0.65, 0.95]) {
      const u = 1 - t
      const dx = u * u * cx + 2 * u * t * qx + t * t * ex
      const dy = u * u * cy + 2 * u * t * qy + t * t * ey
      g.ellipse(dx, dy, Math.max(1, 1.1 * s) * 0.6, Math.max(1, 1.1 * s) * 1.2)
        .fill({ color: leaf, alpha: alpha * 0.8 })
    }
  }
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
  revealedUpToId?: number,
): void {
  if (state.species !== 'bamboo') return
  const dark = shadeColor(trunk, 0.65)
  for (const n of state.nodes) {
    if (n.order !== 0 || n.parentId === null) continue
    if (revealedUpToId !== undefined && n.id >= revealedUpToId) continue
    const w = Math.max(2, n.thickness * mult * s * 0.9)
    g.rect(ox + n.x * s - w / 2, oy + n.y * s - 1, w, 2).fill({ color: dark, alpha: 0.9 })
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
): { baseW: number; tipW: number } {
  return {
    baseW: Math.max(1, parentThickness * mult * s * 0.9),
    tipW: Math.max(1, nodeThickness * mult * s * 0.9),
  }
}

function paintAdornments(
  g: Graphics,
  marks: { x: number; y: number; kind: string; color: number }[],
  s: number,
  ox: number,
  oy: number,
): void {
  for (const m of marks) {
    const cx = ox + m.x * s
    const cy = oy + m.y * s
    if (m.kind === 'blossom') {
      const r = Math.max(1.6, 1.5 * s)
      g.circle(cx - r * 0.55, cy, r * 0.62).fill({ color: m.color, alpha: 0.9 })
      g.circle(cx + r * 0.55, cy, r * 0.62).fill({ color: m.color, alpha: 0.9 })
      g.circle(cx, cy - r * 0.55, r * 0.62).fill({ color: m.color, alpha: 0.9 })
      g.circle(cx, cy, r * 0.42).fill({ color: 0xffffff, alpha: 0.85 })
    } else if (m.kind === 'berry') {
      const r = Math.max(1.4, 1.3 * s)
      g.circle(cx, cy, r).fill({ color: m.color, alpha: 0.95 })
      g.circle(cx - r * 0.3, cy - r * 0.3, r * 0.35).fill({ color: 0xffffff, alpha: 0.6 })
    } else {
      // samara: paired winged seed — stem + two wings.
      const w = Math.max(1.6, 1.7 * s)
      g.moveTo(cx, cy).lineTo(cx, cy - w).stroke({ width: Math.max(1, 0.5 * s), color: m.color, alpha: 0.8 })
      g.ellipse(cx - w * 0.45, cy - w * 0.9, w * 0.5, w * 0.28).fill({ color: m.color, alpha: 0.85 })
      g.ellipse(cx + w * 0.45, cy - w * 0.9, w * 0.5, w * 0.28).fill({ color: m.color, alpha: 0.85 })
    }
  }
}

export function getTreeColors(species: string, mutations: Mutation[]): { trunk: number; leaf: number; glow: number } {
  const overrides = getVisualOverrides(mutations)
  return { trunk: trunkColor(overrides, species), leaf: leafColor(overrides, species), glow: glowColor(overrides, species) }
}

function paintAll(
  g: Graphics,
  state: TreeGrowthState,
  mutations: Mutation[],
  width: number,
  height: number,
): void {
  const overrides = getVisualOverrides(mutations)
  const canopy = getSpeciesCanopy(state.species)
  const { s, ox, oy } = viewTransform(width, height)
  const color = trunkColor(overrides, state.species)

  paintGround(g, width, height)

  // Seed fallback for any ungrown/stalled single-node tree, not just stage 0.
  if (state.nodes.length <= 1) {
    paintSeed(g, s, ox, oy, color, leafColor(overrides, state.species))
    return
  }

  paintRoots(g, state, width, height, overrides)

  const byId = new Map(state.nodes.map(n => [n.id, n]))
  const mult = overrides.thicknessMult ?? 1
  const meshOn = isBranchMeshEnabled()
  for (const node of state.nodes) {
    if (node.parentId === null) continue
    const parent = byId.get(node.parentId)
    if (!parent) continue
    const alpha = branchAlpha(node.thickness, canopy.maxThickness)
    // Bottle-trunk swell on baobab order-0 segments.
    const profile = parent.order === 0 && node.order === 0
      ? trunkProfileMult(state.species, (parent.y + node.y) / 2)
      : 1
    if (meshOn) {
      const grand = parent.parentId !== null ? byId.get(parent.parentId) : undefined
      const { baseW, tipW } = screenBranchWidths(parent.thickness, node.thickness, mult, s)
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
    const w = Math.max(1, node.thickness * mult * s * 0.9) * profile
    g.moveTo(ox + parent.x * s, oy + parent.y * s)
      .lineTo(ox + node.x * s, oy + node.y * s)
      .stroke({ width: w, color, alpha })
  }

  for (const node of state.nodes) {
    if (!node.isTip || node.y >= GROUND_Y - 4) continue
    paintLeaf(g, state, ox + node.x * s, oy + node.y * s, s, overrides, 1)
  }

  paintCulmJoints(g, state, s, ox, oy, color, mult)
  paintStrands(g, deriveStrands(state.nodes, state.seed, state.growthStage, state.species), s, ox, oy, leafColor(overrides, state.species), 1)

  paintAdornments(g, deriveAdornments(state.nodes, state.seed, state.growthStage, state.species, overrides.adornment), s, ox, oy)

  paintPoints(g, state, s, ox, oy, overrides)
}

export function drawTree(
  container: Container,
  width: number,
  height: number,
  state: TreeGrowthState,
  mutations: Mutation[],
): () => void {
  const g = new Graphics()
  container.addChild(g)
  paintAll(g, state, mutations, width, height)
  return () => {
    try {
      if (container.children.includes(g as never)) container.removeChild(g)
    } catch {
      // container already destroyed — nothing to detach
    }
    g.destroy({ children: true })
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
  mutations: Mutation[],
  revealFromId: number,
): () => void {
  const overrides = getVisualOverrides(mutations)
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

  paintRoots(g, state, width, height, overrides)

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
      const alpha = branchAlpha(child.thickness, canopy.maxThickness)
      const profile = parent.order === 0 && child.order === 0
        ? trunkProfileMult(state.species, (parent.y + child.y) / 2)
        : 1
      if (meshOn) {
        const grand = parent.parentId !== null ? byId.get(parent.parentId) : undefined
        const { baseW, tipW } = screenBranchWidths(parent.thickness, child.thickness, mult, s)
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
        g.moveTo(ox + parent.x * s, oy + parent.y * s)
          .lineTo(ox + px * s, oy + py * s)
          .stroke({ width: w, color, alpha })
      }

      if (child.isTip && eased >= 1 && child.y < GROUND_Y - 4) {
        paintLeaf(g, state, ox + child.x * s, oy + child.y * s, s, overrides, Math.min(1, raw * 1.5))
      }
    }

    paintCulmJoints(g, state, s, ox, oy, color, mult, revealFromId)
    paintStrands(g, deriveStrands(state.nodes, state.seed, state.growthStage, state.species), s, ox, oy, leafColor(overrides, state.species), 1, revealFromId)

    paintAdornments(g, deriveAdornments(state.nodes, state.seed, state.growthStage, state.species, overrides.adornment), s, ox, oy)

    paintPoints(g, state, s, ox, oy, overrides)
  }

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