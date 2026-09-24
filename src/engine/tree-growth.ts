export interface GrowthNode {
  id: number
  parentId: number | null
  x: number
  y: number
  area: number
  thickness: number
  isTip: boolean
}

export type AttractionPointType = 'trunk' | 'crown'

export interface AttractionPoint {
  x: number
  y: number
  alive: boolean
  type: AttractionPointType
}

export interface TreeGrowthState {
  version: number
  species: string
  seed: number
  rngCursor: number
  growthStage: number
  maxGrowthStage: number
  isFullyGrown: boolean
  nodes: GrowthNode[]
  points: AttractionPoint[]
}

export interface SpeciesCanopy {
  crown: { cx: number; cy: number; rx: number; ry: number }
  influenceRadius: number
  killRadius: number
  segmentLength: number
  sunlightBias: number
  jitter: number
  maxThickness: number
  thicknessScale: number
  crownPoints: number
  trunkGuideTop: number
  rootCount: number
  rootDepth: number
  rootSpread: number
}

export const WORLD_WIDTH = 100
export const WORLD_HEIGHT = 100
export const GROUND_Y = 88
export const TRUNK_X = 50
export const MAX_GROWTH_STAGE = 10
export const SCA_STEPS_PER_GROWTH = 5

const SPECIES_CANOPY: Record<string, SpeciesCanopy> = {
  oak: { crown: { cx: 50, cy: 30, rx: 30, ry: 22 }, influenceRadius: 30, killRadius: 4, segmentLength: 3.5, sunlightBias: 0.35, jitter: 0.15, maxThickness: 6, thicknessScale: 0.8, crownPoints: 320, trunkGuideTop: 38, rootCount: 4, rootDepth: 8, rootSpread: 14 },
  willow: { crown: { cx: 50, cy: 33, rx: 37, ry: 26 }, influenceRadius: 32, killRadius: 4, segmentLength: 3.2, sunlightBias: -0.2, jitter: 0.18, maxThickness: 5, thicknessScale: 0.8, crownPoints: 340, trunkGuideTop: 42, rootCount: 4, rootDepth: 7, rootSpread: 18 },
  cherry_blossom: { crown: { cx: 50, cy: 29, rx: 30, ry: 21 }, influenceRadius: 30, killRadius: 4, segmentLength: 3.4, sunlightBias: 0.32, jitter: 0.16, maxThickness: 5, thicknessScale: 0.75, crownPoints: 330, trunkGuideTop: 38, rootCount: 3, rootDepth: 6, rootSpread: 12 },
  pine: { crown: { cx: 50, cy: 22, rx: 13, ry: 26 }, influenceRadius: 26, killRadius: 3.5, segmentLength: 3, sunlightBias: 0.5, jitter: 0.12, maxThickness: 5, thicknessScale: 0.75, crownPoints: 300, trunkGuideTop: 28, rootCount: 3, rootDepth: 6, rootSpread: 10 },
  bamboo: { crown: { cx: 50, cy: 25, rx: 5, ry: 30 }, influenceRadius: 24, killRadius: 3, segmentLength: 4, sunlightBias: 0.85, jitter: 0.05, maxThickness: 3, thicknessScale: 0.6, crownPoints: 120, trunkGuideTop: 18, rootCount: 2, rootDepth: 4, rootSpread: 6 },
  maple: { crown: { cx: 50, cy: 31, rx: 34, ry: 24 }, influenceRadius: 32, killRadius: 4, segmentLength: 3.6, sunlightBias: 0.3, jitter: 0.2, maxThickness: 6, thicknessScale: 0.8, crownPoints: 330, trunkGuideTop: 38, rootCount: 4, rootDepth: 8, rootSpread: 15 },
  juniper: { crown: { cx: 50, cy: 35, rx: 24, ry: 16 }, influenceRadius: 26, killRadius: 4, segmentLength: 3, sunlightBias: 0.22, jitter: 0.28, maxThickness: 5, thicknessScale: 0.7, crownPoints: 260, trunkGuideTop: 44, rootCount: 3, rootDepth: 7, rootSpread: 12 },
  redwood: { crown: { cx: 50, cy: 17, rx: 15, ry: 30 }, influenceRadius: 28, killRadius: 3.5, segmentLength: 3, sunlightBias: 0.45, jitter: 0.1, maxThickness: 7, thicknessScale: 0.85, crownPoints: 300, trunkGuideTop: 24, rootCount: 3, rootDepth: 6, rootSpread: 11 },
  bonsai: { crown: { cx: 50, cy: 36, rx: 18, ry: 12 }, influenceRadius: 22, killRadius: 4, segmentLength: 2.6, sunlightBias: 0.3, jitter: 0.18, maxThickness: 4, thicknessScale: 0.7, crownPoints: 220, trunkGuideTop: 48, rootCount: 3, rootDepth: 5, rootSpread: 10 },
  ginseng: { crown: { cx: 50, cy: 34, rx: 20, ry: 13 }, influenceRadius: 24, killRadius: 4, segmentLength: 2.8, sunlightBias: 0.3, jitter: 0.2, maxThickness: 5, thicknessScale: 0.75, crownPoints: 240, trunkGuideTop: 46, rootCount: 5, rootDepth: 9, rootSpread: 14 },
  lotus: { crown: { cx: 50, cy: 27, rx: 24, ry: 19 }, influenceRadius: 28, killRadius: 4, segmentLength: 3.2, sunlightBias: 0.5, jitter: 0.14, maxThickness: 5, thicknessScale: 0.75, crownPoints: 300, trunkGuideTop: 34, rootCount: 3, rootDepth: 6, rootSpread: 12 },
  yggdrasil: { crown: { cx: 50, cy: 23, rx: 40, ry: 30 }, influenceRadius: 38, killRadius: 4.5, segmentLength: 3.8, sunlightBias: 0.4, jitter: 0.16, maxThickness: 7, thicknessScale: 0.9, crownPoints: 380, trunkGuideTop: 30, rootCount: 5, rootDepth: 10, rootSpread: 18 },
  baobab: { crown: { cx: 50, cy: 37, rx: 38, ry: 12 }, influenceRadius: 30, killRadius: 4.5, segmentLength: 3, sunlightBias: 0.25, jitter: 0.16, maxThickness: 7, thicknessScale: 0.9, crownPoints: 320, trunkGuideTop: 46, rootCount: 5, rootDepth: 8, rootSpread: 20 },
  sakura: { crown: { cx: 50, cy: 29, rx: 32, ry: 21 }, influenceRadius: 30, killRadius: 4, segmentLength: 3.4, sunlightBias: 0.3, jitter: 0.18, maxThickness: 5, thicknessScale: 0.75, crownPoints: 330, trunkGuideTop: 38, rootCount: 3, rootDepth: 6, rootSpread: 12 },
}

export function getSpeciesCanopy(species: string): SpeciesCanopy {
  return SPECIES_CANOPY[species] ?? SPECIES_CANOPY.oak
}

export function makeSeed(): number {
  try {
    const cryptoObj = (globalThis as unknown as { crypto?: { getRandomValues?: (a: Uint32Array) => void; randomUUID?: () => string } }).crypto
    if (cryptoObj?.getRandomValues) {
      const arr = new Uint32Array(1)
      cryptoObj.getRandomValues(arr)
      return arr[0] >>> 0
    }
  } catch {
    // fall through to Math.random fallback
  }
  return (Date.now() ^ Math.floor(Math.random() * 4294967295)) >>> 0
}

export class SeededRandom {
  private state: number

  constructor(cursor: number) {
    this.state = cursor >>> 0
  }

  next(): number {
    this.state |= 0
    this.state = this.state + 1831565813 | 0
    let t = Math.imul(this.state ^ this.state >>> 15, 1 | this.state)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min)
  }

  chance(p: number): boolean {
    return this.next() < p
  }

  getCursor(): number {
    return this.state
  }
}

/**
 * Trunk guide points + uniform elliptical crown samples.
 * Crown rejection (`py < cy + ry*0.7`) trims the bottom fringe so branches
 * don't start inside the ground; `sunlightBias` (>0 pulls up, <0 weeps down
 * e.g. willow -0.2) is applied per crown pull in scaIteration.
 */
function generateAttractionPoints(rng: SeededRandom, canopy: SpeciesCanopy): AttractionPoint[] {
  const points: AttractionPoint[] = []

  for (let y = GROUND_Y - 5; y > canopy.trunkGuideTop; y -= 5) {
    points.push({ x: TRUNK_X + rng.range(-1, 1), y, alive: true, type: 'trunk' })
  }

  const { cx, cy, rx, ry } = canopy.crown
  let generated = 0
  while (generated < canopy.crownPoints) {
    const u = rng.next()
    const v = rng.next()
    const r = Math.sqrt(u)
    const theta = v * 2 * Math.PI

    const px = cx + r * Math.cos(theta) * rx
    const py = cy + r * Math.sin(theta) * ry

    if (py < cy + ry * 0.7) {
      points.push({ x: px, y: py, alive: true, type: 'crown' })
      generated++
    }
  }

  return points
}

export function createNewTree(species: string, seed = makeSeed()): TreeGrowthState {
  const rng = new SeededRandom(seed)
  const canopy = getSpeciesCanopy(species)
  const points = generateAttractionPoints(rng, canopy)
  return {
    version: 1,
    species,
    seed,
    rngCursor: rng.getCursor(),
    growthStage: 0,
    maxGrowthStage: MAX_GROWTH_STAGE,
    isFullyGrown: false,
    nodes: [{ id: 0, parentId: null, x: TRUNK_X, y: GROUND_Y, area: 1, thickness: Math.max(1, Math.min(canopy.maxThickness, Math.sqrt(1) * canopy.thicknessScale)), isTip: true }],
    points,
  }
}

function updateThickness(nodes: GrowthNode[], canopy: SpeciesCanopy): void {
  const byId = new Map<number, GrowthNode>()
  for (const n of nodes) {
    n.area = 0
    n.isTip = true
    // Last write wins on duplicate ids; sanitizeTree guarantees uniqueness.
    byId.set(n.id, n)
  }
  // Mark internal nodes (order-independent). Dangling parents are ignored.
  for (const n of nodes) {
    if (n.parentId !== null) {
      const parent = byId.get(n.parentId)
      if (parent) parent.isTip = false
    }
  }
  // Depth of each node via parent-chain walk with cycle guard, so accumulation
  // does not depend on array order (corrupt/out-of-order saves).
  const depthCache = new Map<number, number>()
  const depthOf = (n: GrowthNode): number => {
    const cached = depthCache.get(n.id)
    if (cached !== undefined) return cached
    let depth = 0
    let cur: GrowthNode | undefined = n
    const seen = new Set<number>()
    while (cur && cur.parentId !== null) {
      if (seen.has(cur.id)) break // cycle: stop climbing
      seen.add(cur.id)
      const parent = byId.get(cur.parentId)
      if (!parent || parent.id === cur.id) break
      depth++
      cur = parent
      if (depth > nodes.length) break // degenerate chain guard
    }
    depthCache.set(n.id, depth)
    return depth
  }
  const ordered = [...nodes].sort((a, b) => depthOf(b) - depthOf(a))
  for (const n of ordered) {
    if (n.area === 0) n.area = 1
    if (n.parentId !== null) {
      const parent = byId.get(n.parentId)
      if (!parent) continue
      parent.area += n.area
    }
  }
  for (const n of nodes) {
    n.thickness = Math.max(1, Math.min(canopy.maxThickness, Math.sqrt(n.area) * canopy.thicknessScale))
  }
}

function buildSpatialGrid(nodes: GrowthNode[], cellSize: number): Map<string, number[]> {
  const grid = new Map<string, number[]>()
  const safeCell = cellSize > 0 && Number.isFinite(cellSize) ? cellSize : 10
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    const key = `${Math.floor(n.x / safeCell)},${Math.floor(n.y / safeCell)}`
    const bucket = grid.get(key)
    if (bucket) bucket.push(i)
    else grid.set(key, [i])
  }
  return grid
}

function scaIteration(
  nodes: GrowthNode[],
  points: AttractionPoint[],
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  newNodes: GrowthNode[],
  nextIdRef: { next: number },
): boolean {
  const activePoints = points.filter((p) => p.alive)
  if (activePoints.length === 0 || nodes.length === 0) return false

  const pulls: ({ x: number; y: number } | null)[] = new Array(nodes.length).fill(null)
  // Uniform grid: any node within influenceRadius must live in the 3x3
  // neighbourhood when cellSize == influenceRadius.
  const grid = buildSpatialGrid(nodes, canopy.influenceRadius)
  const cell = canopy.influenceRadius > 0 ? canopy.influenceRadius : 10

  for (const p of activePoints) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      p.alive = false
      continue
    }
    let closestIdx = -1
    let minDist = canopy.influenceRadius

    const pcx = Math.floor(p.x / cell)
    const pcy = Math.floor(p.y / cell)
    const candidates: number[] = []
    for (let gx = pcx - 1; gx <= pcx + 1; gx++) {
      for (let gy = pcy - 1; gy <= pcy + 1; gy++) {
        const bucket = grid.get(`${gx},${gy}`)
        if (bucket) candidates.push(...bucket)
      }
    }
    // Ascending index order preserves brute-force tie-breaking (first wins).
    candidates.sort((a, b) => a - b)
    if (candidates.length === 0) continue

    for (const i of candidates) {
      const n = nodes[i]
      const dist = Math.hypot(n.x - p.x, n.y - p.y)
      if (dist < minDist) {
        minDist = dist
        closestIdx = i
      }
    }

    if (closestIdx !== -1) {
      if (minDist <= canopy.killRadius) {
        p.alive = false
      } else if (minDist > 1e-9) {
        if (!pulls[closestIdx]) pulls[closestIdx] = { x: 0, y: 0 }
        const dx = (p.x - nodes[closestIdx].x) / minDist
        let dy = (p.y - nodes[closestIdx].y) / minDist
        if (p.type === 'crown') dy -= canopy.sunlightBias
        const pull = pulls[closestIdx]
        if (pull) {
          pull.x += dx
          pull.y += dy
        }
      }
    }
  }

  let madeProgress = false
  for (let i = 0; i < pulls.length; i++) {
    const pull = pulls[i]
    if (!pull) continue
    const parent = nodes[i]
    const len = Math.hypot(pull.x, pull.y)
    if (!(len > 0)) continue
    madeProgress = true
    const dirX = pull.x / len
    const dirY = pull.y / len
    const angle = Math.atan2(dirY, dirX) + rng.range(-canopy.jitter, canopy.jitter)

    // Clamp to world bounds so branches never render underground/outside.
    const nx = Math.min(WORLD_WIDTH, Math.max(0, parent.x + Math.cos(angle) * canopy.segmentLength))
    const ny = Math.min(GROUND_Y, Math.max(0, parent.y + Math.sin(angle) * canopy.segmentLength))

    const node: GrowthNode = {
      id: nextIdRef.next++,
      parentId: parent.id,
      x: nx,
      y: ny,
      area: 0,
      thickness: 1,
      isTip: true,
    }
    nodes.push(node)
    newNodes.push(node)
  }

  if (madeProgress) updateThickness(nodes, canopy)
  return madeProgress
}

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value)
  return JSON.parse(JSON.stringify(value)) as T
}

export function growTree(state: TreeGrowthState, stepsPerStage = SCA_STEPS_PER_GROWTH): { state: TreeGrowthState; newNodes: GrowthNode[] } {
  const maxStage = Number.isFinite(state.maxGrowthStage) ? Math.max(0, Math.floor(state.maxGrowthStage)) : MAX_GROWTH_STAGE
  if (state.isFullyGrown || state.growthStage >= maxStage || state.nodes.length === 0) {
    // New object (never the same reference) so Zustand/React detects the update.
    return { state: { ...state, maxGrowthStage: maxStage }, newNodes: [] }
  }
  const safeSteps = Number.isFinite(stepsPerStage) ? Math.max(0, Math.floor(stepsPerStage)) : SCA_STEPS_PER_GROWTH

  const rng = new SeededRandom(Number.isFinite(state.rngCursor) ? state.rngCursor : 0)
  const nodes: GrowthNode[] = deepClone(state.nodes)
  const points: AttractionPoint[] = deepClone(state.points)
  const canopy = getSpeciesCanopy(state.species)
  const newNodes: GrowthNode[] = []
  const nextIdRef = { next: nodes.reduce((m, n) => Math.max(m, n.id), -1) + 1 }

  let step = 0
  let madeProgress = true
  let everProgress = false
  while (step < safeSteps && madeProgress) {
    madeProgress = scaIteration(nodes, points, rng, canopy, newNodes, nextIdRef)
    if (madeProgress) everProgress = true
    step++
  }

  const growthStage = everProgress ? state.growthStage + 1 : state.growthStage
  const aliveCount = points.filter((p) => p.alive).length
  const isFullyGrown = growthStage >= maxStage || (aliveCount === 0 && (everProgress || nodes.length > 1))

  return {
    state: {
      ...state,
      rngCursor: rng.getCursor(),
      nodes,
      points,
      growthStage,
      isFullyGrown,
    },
    newNodes,
  }
}

export function advanceTreeToStage(state: TreeGrowthState, targetStage: number, stepsPerStage = SCA_STEPS_PER_GROWTH): { state: TreeGrowthState; newNodes: GrowthNode[] } {
  let current = state
  const newNodes: GrowthNode[] = []
  const cap = Number.isFinite(current.maxGrowthStage) ? Math.max(0, Math.floor(current.maxGrowthStage)) : MAX_GROWTH_STAGE
  const rawTarget = Number.isFinite(targetStage) ? Math.floor(targetStage) : current.growthStage
  const safeTarget = Math.min(Math.max(0, rawTarget), cap)
  // Iteration cap: a stalled tree (no progress, still not "grown", e.g. from
  // corrupt points outside every influence radius) must terminate.
  let guard = 0
  const maxIterations = Math.max(0, safeTarget - current.growthStage) + cap + 1
  while (current.growthStage < safeTarget && !current.isFullyGrown && guard < maxIterations) {
    const grown = growTree(current, stepsPerStage)
    // Stall break: growTree made no progress (same stage, no new nodes).
    if (grown.newNodes.length === 0 && grown.state.growthStage === current.growthStage) {
      current = grown.state
      break
    }
    current = grown.state
    newNodes.push(...grown.newNodes)
    guard++
  }
  return { state: current, newNodes }
}

export function countAlivePoints(state: TreeGrowthState): number {
  return state.points.filter((p) => p.alive).length
}