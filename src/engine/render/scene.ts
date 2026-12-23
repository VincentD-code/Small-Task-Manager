/** Whole-tree drawing on a Pixi container: static, wind ticker, and the growth animation. */
import { Graphics } from 'pixi.js'
import type { Container, Application } from 'pixi.js'
import type { TreeGrowthState } from '../tree-growth'
import { getSpeciesCanopy, speciesColors } from '../tree-growth'
import { prefersReducedMotion } from './particles'
import { getRenderOptions } from './options'
import type { FruitMark } from '../fruits'
import { getFoliageMarks, paintFoliage } from './foliage'
import { FULL_STYLE, branchAlpha, trunkProfileMult, viewTransform } from './style'
import type { WoodStyle } from './style'
import { paintBarkAndCollars, paintBranchSegment, paintBranches, paintCulmJoints, paintGround, paintRoots, paintSeed, screenBranchWidths } from './wood'

function paintAll(
  g: Graphics,
  state: TreeGrowthState,
  fruits: FruitMark[] = [],
  width: number,
  height: number,
  style: WoodStyle = FULL_STYLE,
): void {
  const { s, ox, oy } = viewTransform(width, height)
  const color = speciesColors(state.species).trunk

  paintGround(g, width, height)

  // Seed fallback for any ungrown/stalled single-node tree, not just stage 0.
  if (state.nodes.length <= 1) {
    paintSeed(g, s, ox, oy, color, speciesColors(state.species).leaf)
    return
  }

  paintRoots(g, state, width, height, style.wood)

  const mult = 1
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
  const { s, ox, oy } = viewTransform(width, height)
  const color = speciesColors(state.species).trunk

  paintGround(g, width, height)

  if (state.nodes.length <= 1) {
    paintSeed(g, s, ox, oy, color, speciesColors(state.species).leaf)
    return
  }

  paintRoots(g, state, width, height, style.wood)

  const mult = 1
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
  if (prefersReducedMotion() || !getRenderOptions().wind) {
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
  const canopy = getSpeciesCanopy(state.species)
  const { s, ox, oy } = viewTransform(width, height)
  const color = speciesColors(state.species).trunk
  const mult = 1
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
  const meshOn = getRenderOptions().branchMesh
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
    paintSeed(g, s, ox, oy, color, speciesColors(state.species).leaf)
    return
  }

  paintRoots(g, state, width, height, style.wood)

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
