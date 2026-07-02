import { Graphics } from 'pixi.js'
import type { Container } from 'pixi.js'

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

interface BranchParams {
  x: number
  y: number
  length: number
  angle: number
  thickness: number
  depth: number
  maxDepth: number
  species: string
}

function drawBranch(g: Graphics, trunkColor: number, leafColor: number, glowColor: number, params: BranchParams, stage: number): void {
  const { x, y, length, angle, thickness, depth, maxDepth, species } = params

  const endX = x + Math.cos(angle) * length
  const endY = y - Math.sin(angle) * length

  if (thickness >= 1) {
    g.moveTo(x, y)
      .lineTo(endX, endY)
      .stroke({ width: Math.max(thickness, 0.5), color: trunkColor, alpha: 1 - depth * 0.08 })
  }

  if (depth >= maxDepth) {
    const leafRadius = Math.max(2, 6 - depth * 0.8 + stage * 0.3)
    g.circle(endX, endY, leafRadius)
      .fill({ color: leafColor, alpha: 0.7 + Math.random() * 0.3 })
    if (stage >= 6) {
      g.circle(endX, endY, leafRadius * 2)
        .fill({ color: glowColor, alpha: 0.1 + Math.random() * 0.1 })
    }
    return
  }

  const spread = 0.3 + stage * 0.04
  const shrink = 0.65 + (stage >= 8 ? 0.05 : 0)
  const childLength = length * shrink
  const childThickness = Math.max(thickness * 0.6, 0.5)

  const branchCount = depth === 0 ? 2 : species === 'yggdrasil' ? 3 : 2

  for (let i = 0; i < branchCount; i++) {
    const offset = (i / (branchCount - 1) - 0.5) * 2
    const childAngle = angle + offset * spread + (Math.random() - 0.5) * 0.2
    const childLen = childLength * (0.85 + Math.random() * 0.15)

    drawBranch(g, trunkColor, leafColor, glowColor, {
      x: endX,
      y: endY,
      length: childLen,
      angle: childAngle,
      thickness: childThickness,
      depth: depth + 1,
      maxDepth,
      species,
    }, stage)
  }
}

export function drawTree(
  container: Container,
  width: number,
  height: number,
  stage: number,
  species: string,
): void {
  const trunkColor = TRUNK_COLORS[species] ?? TRUNK_COLORS.oak
  const leafColor = LEAF_COLORS[species] ?? LEAF_COLORS.oak
  const glowColor = GLOW_COLORS[species] ?? GLOW_COLORS.oak

  const g = new Graphics()

  if (stage === 0) {
    const seedSize = 8 + Math.random() * 4
    g.ellipse(width / 2, height - 30, seedSize, seedSize * 0.7)
      .fill({ color: trunkColor, alpha: 0.9 })
    g.ellipse(width / 2, height - 30, seedSize * 0.3, seedSize * 0.2)
      .fill({ color: leafColor, alpha: 0.4 })
    container.addChild(g)
    return
  }

  const maxDepth = Math.min(stage + 2, 8)
  const trunkLength = 20 + stage * 8 + Math.random() * 5
  const trunkThickness = 3 + stage * 1.5

  const baseX = width / 2
  const baseY = height - 10

  drawBranch(g, trunkColor, leafColor, glowColor, {
    x: baseX,
    y: baseY,
    length: trunkLength,
    angle: -Math.PI / 2,
    thickness: trunkThickness,
    depth: 0,
    maxDepth,
    species,
  }, stage)

  if (stage >= 3) {
    const rootCount = Math.min(stage - 2, 3)
    for (let i = 0; i < rootCount; i++) {
      const rootAngle = -Math.PI / 2 + (i / (rootCount - 1) - 0.5) * 1.2
      const rootLen = trunkLength * 0.25
      drawBranch(g, trunkColor, leafColor, glowColor, {
        x: baseX + (i - rootCount / 2 + 0.5) * 8,
        y: baseY,
        length: rootLen,
        angle: rootAngle,
        thickness: trunkThickness * 0.3,
        depth: 1,
        maxDepth: 2,
        species,
      }, stage)
    }
  }

  container.addChild(g)
}
