import { Graphics } from 'pixi.js'
import type { Container, Application } from 'pixi.js'
import type { TreeGrowthState } from './tree-growth'
import { getSpeciesCanopy, GROUND_Y, TRUNK_X, WORLD_WIDTH, WORLD_HEIGHT } from './tree-growth'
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
  return overrides.showGlow ?? state.growthStage >= 6
}

function paintGround(g: Graphics, width: number, height: number): void {
  const gy = GROUND_Y * (height / WORLD_HEIGHT)
  g.rect(0, gy, width, Math.max(2, 2 * (height / WORLD_HEIGHT)))
    .fill({ color: 0x2a201a, alpha: 0.6 })
}

function paintPoints(g: Graphics, state: TreeGrowthState, sx: number, sy: number): void {
  for (const p of state.points) {
    if (!p.alive || p.type !== 'crown') continue
    g.circle(p.x * sx, p.y * sy, Math.max(0.5, 0.6 * sx))
      .fill({ color: 0xffffff, alpha: 0.05 })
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

  const sx = width / WORLD_WIDTH
  const sy = height / WORLD_HEIGHT
  const baseX = TRUNK_X * sx
  const baseY = GROUND_Y * sy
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
    const spread = (i - (canopy.rootCount - 1) / 2) * (canopy.rootSpread / Math.max(1, canopy.rootCount)) * sx
    const len = (canopy.rootDepth + rng() * 4) * sx * growthT
    const endX = baseX + spread * growthT + (rng() - 0.5) * len * 0.4
    const endY = baseY + (0.25 + rng() * 0.3) * len
    // Same scale family as branches (thickness*sx*0.9), slightly thinner.
    const w = Math.max(1, canopy.maxThickness * 0.45 * mult * (width / WORLD_WIDTH) * 0.9 * growthT)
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
  sx: number,
  overrides: VisualOverrides,
  alpha: number,
): void {
  const color = leafColor(overrides, state.species)
  const hash = ((nodeX * 31 + nodeY * 17) % 100 + 100) % 100
  const r = Math.max(1.5, (1.6 + (hash / 100) * 1.4) * sx)
  g.circle(nodeX, nodeY, r).fill({ color, alpha: alpha * 0.8 })
  if (shouldGlow(overrides, state)) {
    g.circle(nodeX, nodeY, r * 2.2).fill({ color: glowColor(overrides, state.species), alpha: alpha * 0.12 })
  }
}

function paintSeed(
  g: Graphics,
  sx: number,
  sy: number,
  color: number,
  leaf: number,
): void {
  const s = 8 * sx
  const baseY = GROUND_Y * sy
  g.ellipse(TRUNK_X * sx, baseY, s, s * 0.7).fill({ color, alpha: 0.9 })
  g.ellipse(TRUNK_X * sx, baseY, s * 0.3, s * 0.2).fill({ color: leaf, alpha: 0.4 })
}

function branchAlpha(thickness: number, maxThickness: number): number {
  return Math.min(1, 0.45 + 0.55 * (thickness / Math.max(1, maxThickness)))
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
  const sx = width / WORLD_WIDTH
  const sy = height / WORLD_HEIGHT
  const color = trunkColor(overrides, state.species)

  paintGround(g, width, height)

  // Seed fallback for any ungrown/stalled single-node tree, not just stage 0.
  if (state.nodes.length <= 1) {
    paintSeed(g, sx, sy, color, leafColor(overrides, state.species))
    return
  }

  paintRoots(g, state, width, height, overrides)

  const byId = new Map(state.nodes.map(n => [n.id, n]))
  for (const node of state.nodes) {
    if (node.parentId === null) continue
    const parent = byId.get(node.parentId)
    if (!parent) continue
    const w = Math.max(1, node.thickness * (overrides.thicknessMult ?? 1) * (width / WORLD_WIDTH) * 0.9)
    g.moveTo(parent.x * sx, parent.y * sy)
      .lineTo(node.x * sx, node.y * sy)
      .stroke({ width: w, color, alpha: branchAlpha(node.thickness, canopy.maxThickness) })
  }

  for (const node of state.nodes) {
    if (!node.isTip || node.y >= GROUND_Y - 10) continue
    paintLeaf(g, state, node.x * sx, node.y * sy, sx, overrides, 1)
  }

  paintPoints(g, state, sx, sy)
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
  const sx = width / WORLD_WIDTH
  const sy = height / WORLD_HEIGHT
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
  const paint = () => {
    g.clear()
  paintGround(g, width, height)

  if (state.nodes.length <= 1) {
    paintSeed(g, sx, sy, color, leafColor(overrides, state.species))
    return
  }

  paintRoots(g, state, width, height, overrides)

  for (const seg of segments) {
      if (seg.progress <= 0) continue
      const parent = byId.get(seg.parentId)
      const child = byId.get(seg.childId)
      if (!parent || !child) continue
      const p = Math.min(seg.progress, 1)
      const px = parent.x + (child.x - parent.x) * p
      const py = parent.y + (child.y - parent.y) * p
      const w = Math.max(1, child.thickness * mult * (width / WORLD_WIDTH) * 0.9)
      g.moveTo(parent.x * sx, parent.y * sy)
        .lineTo(px * sx, py * sy)
        .stroke({ width: w, color, alpha: branchAlpha(child.thickness, canopy.maxThickness) })

      if (child.isTip && p >= 1 && child.y < GROUND_Y - 10) {
        paintLeaf(g, state, child.x * sx, child.y * sy, sx, overrides, 1)
      }
    }

    paintPoints(g, state, sx, sy)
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