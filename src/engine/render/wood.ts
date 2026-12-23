/** Wood painting: ground, seed, roots, tapered branches, bark, collars, culm joints. */
import { Graphics } from 'pixi.js'
import type { GrowthNode, TreeGrowthState } from '../tree-growth'
import { getSpeciesCanopy, GROUND_Y, speciesColors, orderZeroChains, TRUNK_X, WORLD_WIDTH } from '../tree-growth'
import { stripForPath, stripForSegment } from './branch-mesh'
import { SPROUT_LEAF_ALPHA, SPROUT_STEM_ALPHA, sproutGeometry } from '../foliage/sprout'
import { getRenderOptions } from './options'
import { branchAlpha, shadeColor, trunkProfileMult, viewTransform } from './style'
import type { WoodStyle } from './style'

export function paintGround(g: Graphics, width: number, height: number): void {
  const { s, ox, oy } = viewTransform(width, height)
  const gy = oy + GROUND_Y * s
  const stripH = Math.max(2, 2.5 * s)
  // Soft shadow under the trunk + two-tone soil strip (ink-wash feel).
  g.ellipse(ox + TRUNK_X * s, gy + stripH * 0.4, 16 * s, 3.2 * s).fill({ color: 0x000000, alpha: 0.35 })
  g.rect(ox, gy, WORLD_WIDTH * s, stripH).fill({ color: 0x2a201a, alpha: 0.85 })
  g.rect(ox, gy + stripH * 0.55, WORLD_WIDTH * s, stripH * 0.45).fill({ color: 0x1d150f, alpha: 0.85 })
}

export function paintRoots(
  g: Graphics,
  state: TreeGrowthState,
  width: number,
  height: number,
  woodAlpha = 1,
): void {
  const canopy = getSpeciesCanopy(state.species)
  if (state.growthStage < 1 || canopy.rootCount <= 0) return

  const { s, ox, oy } = viewTransform(width, height)
  const baseX = ox + TRUNK_X * s
  const baseY = oy + GROUND_Y * s
  const color = speciesColors(state.species).trunk
  // Progressive growth: stub roots at stages 1-2 so seedlings sit IN the
  // ground, full count from stage 3 reaching full size ~stage 7.
  const young = state.growthStage < 3
  const count = young ? Math.min(2, canopy.rootCount) : canopy.rootCount
  const growthT = young ? 0.3 : Math.min(1, Math.max(0.25, (state.growthStage - 2) / 5))
  const mult = 1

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

export function paintSeed(g: Graphics, s: number, ox: number, oy: number, species: string): void {
  // Species seedling (I-V6): shared geometry with the 2D painter.
  const geo = sproutGeometry(species, s, ox, oy)
  g.ellipse(geo.mound.cx, geo.mound.cy, geo.mound.rx, geo.mound.ry).fill({ color: geo.mound.color, alpha: 0.9 })
  g.ellipse(geo.core.cx, geo.core.cy, geo.core.rx, geo.core.ry).fill({ color: geo.core.color, alpha: 0.4 })
  g.moveTo(geo.stem.x0, geo.stem.y0)
    .quadraticCurveTo(geo.stem.cx, geo.stem.cy, geo.stem.x1, geo.stem.y1)
    .stroke({ width: geo.stem.width, color: geo.stem.color, alpha: SPROUT_STEM_ALPHA, cap: 'round' })
  for (const leaf of geo.leaves) g.poly(leaf.points).fill({ color: leaf.color, alpha: SPROUT_LEAF_ALPHA })
  if (geo.bud) {
    if (geo.bud.glow) g.circle(geo.bud.cx, geo.bud.cy, geo.bud.r * 2.2).fill({ color: geo.bud.color, alpha: 0.18 })
    g.circle(geo.bud.cx, geo.bud.cy, geo.bud.r).fill({ color: geo.bud.color, alpha: 0.95 })
  }
}

/**
 * Bamboo culm joint rings: short dark bars across order-0 stalks.
 */
export function paintCulmJoints(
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
export function paintBranchSegment(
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

export function screenBranchWidths(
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
 * Bark fissures (dark center lines on trunk + main limbs) and branch collars
 * (bulges where a parent forks into 2+ children). Second pass over the
 * skeleton, order ≤ 1 only — twigs stay smooth.
 */
export function paintBarkAndCollars(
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
  const lightSign = getRenderOptions().lightSign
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

/**
 * Shared skeleton pass (branches + bark/collars) for the full and
 * structure-only painters. The growth animation keeps its own partial-segment
 * loop and calls the bark painter directly.
 */
export function paintBranches(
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
  const meshOn = getRenderOptions().branchMesh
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
