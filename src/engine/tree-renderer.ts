import { Graphics } from 'pixi.js'
import type { Container, Application } from 'pixi.js'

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

type BranchStyle = 'symmetric' | 'leftHeavy' | 'rightHeavy' | 'triple' | 'alternating'

interface BranchSeg {
  x1: number; y1: number
  x2: number; y2: number
  thickness: number
  color: number
  alpha: number
  depth: number
  progress: number
  speed: number
  started: boolean
  done: boolean
  children: BranchSeg[]
  leafX: number | null
  leafY: number | null
  leafRadius: number
  leafColor: number
  glowColor: number | null
  showGlow: boolean
}

function pickStyle(depth: number, seed: number): BranchStyle {
  const rng = ((seed * 9301 + depth * 49297) % 233280) / 233280
  if (depth >= 2 && rng < 0.12) return 'triple'
  if (rng < 0.30) return 'leftHeavy'
  if (rng < 0.50) return 'rightHeavy'
  if (rng < 0.70) return 'alternating'
  return 'symmetric'
}

function createTree(
  x: number, y: number,
  length: number, angle: number,
  thickness: number,
  depth: number, maxDepth: number,
  stage: number,
  trunkColor: number, leafColor: number, glowColor: number,
  seed: number,
): BranchSeg {
  const endX = x + Math.cos(angle) * length
  const endY = y + Math.sin(angle) * length

  const seg: BranchSeg = {
    x1: x, y1: y,
    x2: endX, y2: endY,
    thickness: Math.max(thickness, 0.5),
    color: trunkColor,
    alpha: 1 - depth * 0.08,
    depth,
    progress: 0,
    speed: 0.6 + depth * 0.1 + ((seed * 7919 + depth * 37181) % 233280) / 233280 * 0.4,
    started: false,
    done: false,
    children: [],
    leafX: null,
    leafY: null,
    leafRadius: 0,
    leafColor,
    glowColor: stage >= 6 ? glowColor : null,
    showGlow: stage >= 6,
  }

  if (depth >= maxDepth) {
    seg.leafRadius = Math.max(2, 6 - depth * 0.8 + stage * 0.3)
    seg.leafX = endX
    seg.leafY = endY
    return seg
  }

  const spread = 0.3 + stage * 0.04
  const shrink = 0.65 + (stage >= 8 ? 0.05 : 0)

  const style = pickStyle(depth, seed)
  let branchCount: number
  let offsets: number[]

  switch (style) {
    case 'symmetric':
      branchCount = 2
      offsets = [-spread, spread]
      break
    case 'leftHeavy':
      branchCount = 2
      offsets = [-spread * 1.5, spread * 0.5]
      break
    case 'rightHeavy':
      branchCount = 2
      offsets = [-spread * 0.5, spread * 1.5]
      break
    case 'alternating':
      branchCount = 2
      offsets = depth % 2 === 0
        ? [-spread * 0.7, spread * 1.3]
        : [-spread * 1.3, spread * 0.7]
      break
    case 'triple':
      branchCount = 3
      offsets = [-spread * 1.1, 0, spread * 1.1]
      break
  }

  for (let i = 0; i < branchCount; i++) {
    const rng = ((seed * 12979 + depth * 37181 + i * 6299) % 233280) / 233280
    const childAngle = angle + offsets[i] + (rng - 0.5) * 0.2
    const lengthVar = 0.7 + ((seed * 2297 + depth * 7919 + i * 37181) % 233280) / 233280 * 0.6
    const childLength = length * shrink * lengthVar
    const childThickness = Math.max(thickness * 0.6, 0.5)

    const child = createTree(
      endX, endY,
      childLength, childAngle,
      childThickness,
      depth + 1, maxDepth,
      stage,
      trunkColor, leafColor, glowColor,
      seed + depth + i + 1,
    )
    seg.children.push(child)
  }

  return seg
}

function drawSeg(g: Graphics, seg: BranchSeg): void {
  if (seg.progress <= 0 || seg.thickness < 0.5) return

  const p = Math.min(seg.progress, 1)
  const cx = seg.x1 + (seg.x2 - seg.x1) * p
  const cy = seg.y1 + (seg.y2 - seg.y1) * p

  g.moveTo(seg.x1, seg.y1)
    .lineTo(cx, cy)
    .stroke({ width: seg.thickness, color: seg.color, alpha: seg.alpha })

  if (seg.done && seg.leafX !== null && seg.leafY !== null) {
    g.circle(seg.leafX, seg.leafY, seg.leafRadius)
      .fill({ color: seg.leafColor, alpha: 0.7 + Math.random() * 0.3 })
    if (seg.showGlow && seg.glowColor !== null) {
      g.circle(seg.leafX, seg.leafY, seg.leafRadius * 2)
        .fill({ color: seg.glowColor, alpha: 0.1 + Math.random() * 0.1 })
    }
  }
}

function walkDraw(g: Graphics, seg: BranchSeg): void {
  drawSeg(g, seg)
  for (const child of seg.children) {
    walkDraw(g, child)
  }
}

function markDone(seg: BranchSeg): void {
  seg.started = true
  seg.progress = 1
  seg.done = true
  for (const c of seg.children) markDone(c)
}

function buildTreeSegments(
  width: number, height: number, stage: number,
  trunkColor: number, leafColor: number, glowColor: number,
  seed: number,
): BranchSeg[] {
  const maxDepth = Math.min(stage + 2, 8)
  const trunkLength = 20 + stage * 8 + 5
  const trunkThickness = 3 + stage * 1.5
  const baseX = width / 2
  const baseY = Math.floor(height * 0.88)

  const trunk = createTree(
    baseX, baseY,
    trunkLength, -Math.PI / 2,
    trunkThickness,
    0, maxDepth,
    stage,
    trunkColor, leafColor, glowColor,
    seed,
  )

  const roots: BranchSeg[] = []
  if (stage >= 3) {
    const rootCount = Math.min(stage - 2, 3)
    for (let i = 0; i < rootCount; i++) {
      const rootAngle = Math.PI / 2 + (i / (rootCount - 1) - 0.5) * 0.8
      const rootLen = trunkLength * 0.25
      const rootSeg = createTree(
        baseX + (i - rootCount / 2 + 0.5) * 8,
        baseY,
        rootLen, rootAngle,
        trunkThickness * 0.3,
        0, 2,
        stage,
        trunkColor, leafColor, glowColor,
        seed + 100 + i,
      )
      roots.push(rootSeg)
    }
  }

  return [trunk, ...roots]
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
    const s = 8 + Math.random() * 4
    const sy = Math.floor(height * 0.88)
    g.ellipse(width / 2, sy, s, s * 0.7)
      .fill({ color: trunkColor, alpha: 0.9 })
    g.ellipse(width / 2, sy, s * 0.3, s * 0.2)
      .fill({ color: leafColor, alpha: 0.4 })
    container.addChild(g)
    return
  }

  const seed = Math.floor(Math.random() * 100000)
  const segs = buildTreeSegments(width, height, stage, trunkColor, leafColor, glowColor, seed)

  for (const s of segs) markDone(s)
  for (const s of segs) walkDraw(g, s)

  container.addChild(g)
}

export function startTreeAnimation(
  app: Application,
  container: Container,
  width: number,
  height: number,
  stage: number,
  species: string,
): () => void {
  const trunkColor = TRUNK_COLORS[species] ?? TRUNK_COLORS.oak
  const leafColor = LEAF_COLORS[species] ?? LEAF_COLORS.oak
  const glowColor = GLOW_COLORS[species] ?? GLOW_COLORS.oak

  const g = new Graphics()
  container.addChild(g)

  if (stage === 0) {
    const s = 8 + Math.random() * 4
    const sy = Math.floor(height * 0.88)
    g.ellipse(width / 2, sy, s, s * 0.7)
      .fill({ color: trunkColor, alpha: 0.9 })
    g.ellipse(width / 2, sy, s * 0.3, s * 0.2)
      .fill({ color: leafColor, alpha: 0.4 })
    return () => {}
  }

  const seed = Math.floor(Math.random() * 100000)
  const segs = buildTreeSegments(width, height, stage, trunkColor, leafColor, glowColor, seed)

  segs[0].started = true
  if (segs.length > 1) {
    for (let i = 1; i < segs.length; i++) {
      segs[i].started = true
    }
  }

  let animating = true

  const tick = () => {
    if (!animating) return
    let anyActive = false

    function update(seg: BranchSeg) {
      if (!seg.started || seg.done) return
      anyActive = true
      seg.progress += 0.025 * seg.speed
      if (seg.progress >= 1) {
        seg.progress = 1
        seg.done = true
        for (const child of seg.children) {
          child.started = true
        }
      }
    }

    function walk(seg: BranchSeg) {
      update(seg)
      for (const c of seg.children) walk(c)
    }

    for (const s of segs) walk(s)

    g.clear()
    for (const s of segs) walkDraw(g, s)

    if (!anyActive) {
      app.ticker.remove(tick)
    }
  }

  app.ticker.add(tick)

  return () => {
    animating = false
    app.ticker.remove(tick)
    container.removeChild(g)
    g.destroy()
  }
}
