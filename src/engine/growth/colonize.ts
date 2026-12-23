/**
 * Seeded space-colonization growth: attraction points, crown lobes, culms,
 * twig fill, shedding, thickness, and the grow/advance entry points.
 */
import { SeededRandom, nodeHash, makeSeed } from './rng'
import { getSpeciesCanopy } from './species'
import { GROUND_Y, MAX_GROWTH_STAGE, SCA_STEPS_PER_GROWTH, TRUNK_X, WORLD_WIDTH } from './types'
import type { AttractionPoint, BranchDistribution, CrownLobe, GrowthNode, SpeciesCanopy, TreeGrowthState } from './types'

/** Lobes to sample, falling back to the single crown envelope. */
function canopyLobes(canopy: SpeciesCanopy): CrownLobe[] {
  return canopy.lobes.length > 0 ? canopy.lobes : [{ ...canopy.crown }]
}

/**
 * Every maximal order-0 path: each starts at the root or at an order-0
 * node whose parent is not order-0 (bamboo grows several culms from one
 * root), then follows order-0 children to the apex. Branch order steps up
 * on forks, so paths never branch; ambiguous legacy saves fall back to the
 * lowest child id. Pure for testing — drives unified wood strips.
 */
export function orderZeroChains(
  nodes: { id: number; parentId: number | null; order?: number }[],
): number[][] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const orderOf = (id: number): number => byId.get(id)?.order ?? 0
  // Lowest order-0 child per parent: later siblings head their own chains
  // (bamboo grows several culms from one root; only the first continues it).
  const firstKid = new Map<number, number>()
  for (const n of nodes) {
    if ((n.order ?? 0) !== 0 || n.parentId === null) continue
    const prev = firstKid.get(n.parentId)
    if (prev === undefined || n.id < prev) firstKid.set(n.parentId, n.id)
  }
  const heads = nodes
    .filter((n) => {
      if ((n.order ?? 0) !== 0) return false
      if (n.parentId === null) return true
      if (orderOf(n.parentId) !== 0) return true
      return firstKid.get(n.parentId) !== n.id
    })
    .sort((a, b) => a.id - b.id)
  const chains: number[][] = []
  const covered = new Set<number>()
  for (const head of heads) {
    if (covered.has(head.id)) continue
    const chain = [head.id]
    const seen = new Set([head.id])
    let cur = head
    for (let guard = 0; guard < nodes.length; guard++) {
      const kids = nodes
        .filter((n) => n.parentId === cur.id && (n.order ?? 0) === 0 && !seen.has(n.id))
        .sort((a, b) => a.id - b.id)
      if (kids.length === 0) break
      cur = kids[0]
      chain.push(cur.id)
      seen.add(cur.id)
    }
    for (const id of chain) covered.add(id)
    chains.push(chain)
  }
  return chains
}

/**
 * Order-0 leader chain (the trunk): root id → … → apex id following
 * order-0 children. Branch order steps up on forks, so the leader is
 * unbranched by construction; ambiguous legacy saves fall back to the
 * lowest child id. Pure for testing — drives the unified trunk strip.
 */
export function trunkChainIds(
  nodes: { id: number; parentId: number | null; order?: number }[],
): number[] {
  return orderZeroChains(nodes)[0] ?? []
}

/** Pick a lobe weighted by ellipse area (rx*ry), shaped by distribution. */
export function pickLobe(
  rng: SeededRandom,
  lobes: CrownLobe[],
  distribution: BranchDistribution = 'even',
): CrownLobe {
  if (lobes.length === 0) throw new Error('pickLobe needs at least one lobe')
  if (distribution === 'random' || lobes.length === 1) {
    return lobes[Math.floor(rng.next() * lobes.length)] ?? lobes[0]
  }
  let weight = (l: CrownLobe): number => Math.max(0.01, l.rx * l.ry)
  if (distribution === 'topHeavy') {
    const top = Math.min(...lobes.map((l) => l.cy))
    const bottom = Math.max(...lobes.map((l) => l.cy))
    const span = Math.max(1, bottom - top)
    weight = (l) => Math.max(0.01, l.rx * l.ry) * (1 + 1.2 * (1 - (l.cy - top) / span))
  }
  let total = 0
  for (const l of lobes) total += weight(l)
  let roll = rng.next() * total
  for (const l of lobes) {
    roll -= weight(l)
    if (roll <= 0) return l
  }
  return lobes[lobes.length - 1]
}

/** Uniform sample inside a lobe; null when rejected by the ground fringe. */
function sampleLobe(rng: SeededRandom, lobe: CrownLobe, minRadius = 0): { x: number; y: number } | null {
  const { cx, cy, rx, ry } = lobe
  const u = rng.next()
  const v = rng.next()
  const r = Math.sqrt(minRadius + (1 - minRadius) * u)
  const theta = v * 2 * Math.PI
  const px = cx + r * Math.cos(theta) * rx
  const py = cy + r * Math.sin(theta) * ry
  if (py >= cy + ry * 0.7) return null
  return { x: px, y: py }
}

/**
 * Trunk guide points + multi-lobe crown samples.
 * Crown rejection (`py < cy + ry*0.7`) trims the bottom fringe so branches
 * don't start inside the ground; `sunlightBias` (>0 pulls up, <0 weeps down
 * e.g. willow -0.2) is applied per crown pull in scaIteration.
 */
function generateAttractionPoints(rng: SeededRandom, canopy: SpeciesCanopy): AttractionPoint[] {
  const points: AttractionPoint[] = []

  for (let y = GROUND_Y - 5; y > canopy.trunkGuideTop; y -= 5) {
    points.push({ x: TRUNK_X + rng.range(-1, 1), y, alive: true, type: 'trunk' })
  }

  const lobes = canopyLobes(canopy)
  const dist = canopy.distribution ?? 'even'
  let generated = 0
  let guard = 0
  while (generated < canopy.crownPoints && guard < canopy.crownPoints * 20) {
    guard++
    const s = sampleLobe(rng, pickLobe(rng, lobes, dist))
    if (!s) continue
    points.push({ x: s.x, y: s.y, alive: true, type: 'crown' })
    generated++
  }

  return points
}

/**
 * Continuous growth: drip fresh points every SCA iteration. Two crown feeds:
 * - interior: uniform lobe samples. Useless in a densely packed crown (they
 *   die in kill radius on contact) but productive wherever shedding opened
 *   gaps — this is the self-organizing loop (grow → shed → regrow).
 * - shell: just outside the lobes (1.0-1.12x). Draws the frontier outward
 *   slowly; modest so the mass can't ratchet across the world.
 * Plus a trunk feed (2/iter along the trunk line) so a tree missing its
 * guides rebuilds instead of bricking. Deterministic in the shared stream.
 */
/**
 * Highest (largest y) live node near the trunk line: the tip of the grown
 * trunk to extend. Null when no usable trunk node exists.
 */
function trunkBase(nodes: GrowthNode[]): number | null {
  let best: number | null = null
  for (const n of nodes) {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    if (Math.abs(n.x - TRUNK_X) > 6) continue
    if (best === null || n.y > best) best = n.y
  }
  return best
}

function replenishPoints(
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  count: number,
  nodes: GrowthNode[],
): AttractionPoint[] {
  const points: AttractionPoint[] = []
  const lobes = canopyLobes(canopy)
  // Ceiling for upward attraction: pads must not ratchet past the envelope
  // top (probed: willow piled at y=0). Above-canopy mass finds these points
  // inside kill range (harmless); below-canopy mass gets pulled up.
  let topLimit = Infinity
  for (const l of lobes) topLimit = Math.min(topLimit, l.cy - l.ry)
  topLimit -= 2
  const want = Math.max(0, Math.floor(count))
  let guard = 0
  while (points.length < want && guard < want * 20 + 10) {
    guard++
    if (rng.next() < 0.5) {
      const s = sampleLobe(rng, pickLobe(rng, lobes, canopy.distribution ?? 'even'))
      if (!s) continue
      points.push({ x: s.x, y: s.y, alive: true, type: 'crown' })
    } else {
      const lobe = pickLobe(rng, lobes, canopy.distribution ?? 'even')
      const theta = rng.next() * 2 * Math.PI
      const rr = 1.0 + rng.next() * 0.12
      const px = lobe.cx + Math.cos(theta) * lobe.rx * rr
      const py = lobe.cy + Math.sin(theta) * lobe.ry * rr
      if (py >= lobe.cy + lobe.ry * 0.7) continue
      // No upward ratchet past the envelope top (probed: willow piled at
      // y=0); the interior feed already covers the space below.
      if (py < topLimit) continue
      points.push({ x: px, y: py, alive: true, type: 'crown' })
    }
  }
  // Trunk feed: extend from the live trunk tip when one exists (guaranteed
  // in pull range: 8-22 units above it), else fall back to full-range guides
  // (a healthy complete trunk kills these on contact — harmless).
  const base = trunkBase(nodes)
  for (let i = 0; i < 2; i++) {
    const y = base === null
      ? rng.range(canopy.trunkGuideTop, GROUND_Y)
      : Math.min(GROUND_Y - 1, Math.max(canopy.trunkGuideTop, base - (8 + rng.next() * 14)))
    points.push({ x: TRUNK_X + rng.range(-1, 1), y, alive: true, type: 'trunk' })
  }
  return points
}

/** Per-iteration drip: at least a handful even for sparse species. */
function dripCount(canopy: SpeciesCanopy): number {
  const flow = Number.isFinite(canopy.replenish) ? Math.max(0, Math.floor(canopy.replenish)) : 0
  return Math.max(5, Math.ceil(flow / 3))
}

/** Max culms on a bamboo stand (3 base + up to 2 with maturity). */
export const MAX_CULMS = 5

/**
 * Jointed-culm growth (bamboo architecture): vertical segmented stalks with
 * slight per-culm lean, extended 2 segments per call, plus short side
 * branches at new joints. New culms sprout from the root while below the
 * maturity cap. Deterministic in the shared rng stream. Returns progress.
 */
export function growCulms(
  nodes: GrowthNode[],
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  growthStage: number,
  nextIdRef: { next: number },
  newNodes: GrowthNode[],
): boolean {
  if (nodes.length === 0) return false
  const root = nodes.find((n) => n.parentId === null) ?? nodes[0]
  let madeProgress = false
  const spawn = (parentId: number, x: number, y: number, order: number): GrowthNode => {
    const node: GrowthNode = {
      id: nextIdRef.next++,
      parentId,
      x: Math.min(WORLD_WIDTH, Math.max(0, x)),
      y: Math.min(GROUND_Y, Math.max(0, y)),
      area: 0,
      thickness: 1,
      isTip: true,
      order,
    }
    nodes.push(node)
    newNodes.push(node)
    madeProgress = true
    return node
  }
  // Extend every living culm apex by two joints. The apex is the order-0 node
  // with no order-0 children — side branches (order 1+) must NOT freeze the
  // culm (real bamboo grows full height, then branches).
  const childOrders = new Map<number, Set<number>>()
  for (const n of nodes) {
    if (n.parentId === null) continue
    const set = childOrders.get(n.parentId) ?? new Set<number>()
    set.add(n.order)
    childOrders.set(n.parentId, set)
  }
  const apexes = nodes.filter((n) => {
    if (n.order !== 0 || n.id === root.id) return false
    const kids = childOrders.get(n.id)
    if (kids) {
      for (const o of kids) if (o === 0) return false
    }
    return true
  })
  for (const tip of apexes) {
    let x = tip.x
    let y = tip.y
    let parentId = tip.id
    const lean = (nodeHash(tip.id, tip.id * 31 + 7) - 0.5) * 3
    for (let s = 0; s < 2; s++) {
      const jx = rng.range(-canopy.jitter, canopy.jitter) * 8 + lean * 0.15
      x = Math.min(WORLD_WIDTH, Math.max(0, x + jx))
      y = Math.max(0, y - canopy.segmentLength)
      const joint = spawn(parentId, x, y, 0)
      parentId = joint.id
      // Side branch at the new joint (about half the time).
      if (rng.chance(0.5)) {
        const dir = rng.next() < 0.5 ? -1 : 1
        const bx = Math.min(WORLD_WIDTH, Math.max(0, x + dir * canopy.segmentLength * 0.7))
        const by = Math.max(0, y - canopy.segmentLength * 0.3)
        const side = spawn(joint.id, bx, by, 1)
        if (rng.chance(0.5)) {
          spawn(
            side.id,
            Math.min(WORLD_WIDTH, Math.max(0, bx + dir * canopy.segmentLength * 0.5)),
            Math.max(0, by - canopy.segmentLength * 0.4),
            2,
          )
        }
      }
    }
  }
  // New culms from the root while below the maturity cap.
  const culms = nodes.filter((n) => n.parentId === root.id && n.order === 0).length
  const maxCulms = Math.min(MAX_CULMS, 3 + Math.floor(Math.max(0, growthStage) / 2))
  if (culms < maxCulms && (culms === 0 || rng.chance(0.4))) {
    spawn(root.id, root.x + rng.range(-4, 4), Math.max(0, root.y - canopy.segmentLength), 0)
  }
  if (madeProgress) updateThickness(nodes, canopy)
  return madeProgress
}

/** Cap on direct twig additions per growth call. */
export const MAX_TWIGS_PER_GROWTH = 60

/**
 * Direct twig fill on order 1-2 laterals with room to grow: short children
 * in the parent's growth direction (plus upward bias and jitter) wherever no
 * existing node sits within 0.7x kill radius. No attraction points involved,
 * so this always finds work in a mature crown and every growth stage keeps
 * changing geometry. Order-0 leaders are exempt (clean trunks); tiny trees
 * are exempt (SCA owns early growth).
 */
export function twigFill(
  nodes: GrowthNode[],
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  nextIdRef: { next: number },
  newNodes: GrowthNode[],
): boolean {
  if (nodes.length <= 15) return false
  // Twig ceiling: detail stays inside the species envelope (and off the
  // world edge). Unbounded twig chains ratchet to y=0 and pile at the clamp
  // (probed: pine and willow both hit minY=0).
  let twigTop = Infinity
  for (const l of canopyLobes(canopy)) twigTop = Math.min(twigTop, l.cy - l.ry)
  twigTop -= 2
  const byId = new Map<number, GrowthNode>()
  const childCount = new Map<number, number>()
  for (const n of nodes) {
    byId.set(n.id, n)
    if (n.parentId !== null) childCount.set(n.parentId, (childCount.get(n.parentId) ?? 0) + 1)
  }
  // Below kill spacing so twigs can nestle between SCA branches; the parent
  // itself is excluded (it sits 0.8x segment away by construction).
  const minDist = canopy.killRadius * 0.6
  const grid = buildSpatialGrid(nodes, Math.max(1, canopy.killRadius))
  const cell = Math.max(1, canopy.killRadius)
  function neighborDist(x: number, y: number, parentId: number): number {
    let min = Infinity
    const gx = Math.floor(x / cell)
    const gy = Math.floor(y / cell)
    for (let ix = gx - 1; ix <= gx + 1; ix++) {
      for (let iy = gy - 1; iy <= gy + 1; iy++) {
        const bucket = grid.get(`${ix},${iy}`)
        if (!bucket) continue
        for (const idx of bucket) {
          const m = nodes[idx]
          if (m.id === parentId) continue
          if (Math.abs(m.x - x) > minDist && Math.abs(m.y - y) > minDist) continue
          const d = Math.hypot(m.x - x, m.y - y)
          if (d < min) min = d
        }
      }
    }
    return min
  }
  function twigTarget(parent: GrowthNode): { nx: number; ny: number } {
    const grand = parent.parentId !== null ? byId.get(parent.parentId) : undefined
    const dx = grand ? parent.x - grand.x : 0
    const dy = grand ? parent.y - grand.y : -1
    const len = Math.hypot(dx, dy) || 1
    const jitter = rng.range(-canopy.jitter, canopy.jitter)
    const cos = Math.cos(jitter)
    const sin = Math.sin(jitter)
    // Parent direction, rotated by jitter, biased upward (light seeking).
    let vx = (dx / len) * cos - (dy / len) * sin
    let vy = (dx / len) * sin + (dy / len) * cos - canopy.sunlightBias * 0.5
    const vlen = Math.hypot(vx, vy) || 1
    vx /= vlen
    vy /= vlen
    return {
      nx: Math.min(WORLD_WIDTH, Math.max(0, parent.x + vx * canopy.segmentLength * 0.8)),
      ny: Math.min(GROUND_Y, Math.max(0, parent.y + vy * canopy.segmentLength * 0.8)),
    }
  }
  function sprout(parent: GrowthNode, order: number, nx: number, ny: number): void {
    nodes.push({
      id: nextIdRef.next++,
      parentId: parent.id,
      x: nx,
      y: ny,
      area: 0,
      thickness: 1,
      isTip: true,
      order: Math.min(3, order + 1),
    })
    newNodes.push(nodes[nodes.length - 1])
    childCount.set(parent.id, (childCount.get(parent.id) ?? 0) + 1)
    added++
    madeProgress = true
  }
  // Least-crowded fallback: if room checks fail everywhere, the single best
  // spot still sprouts — progress is guaranteed while any order 1-3 node
  // with fewer than 3 children exists (tips always qualify).
  let best: { parent: GrowthNode; order: number; nx: number; ny: number; dist: number } | null = null
  let added = 0
  let madeProgress = false
  for (const parent of nodes) {
    if (added >= MAX_TWIGS_PER_GROWTH) break
    const order = Number.isInteger(parent.order) ? parent.order : 1
    // Order-3 laterals may also sprout (capped at 3); order-0 leaders stay
    // clean so trunks read as trunks.
    if (order < 1 || order > 3) continue
    if ((childCount.get(parent.id) ?? 0) >= 3) continue
    if (!rng.chance(order >= 3 ? 0.2 : 0.3 + 0.04 * order)) continue
    const spot = twigTarget(parent)
    // Stay inside the envelope and off the sky clamp: upward chains past the
    // lobes (or piling at y=0) read as glitches, not growth.
    if (spot.ny < twigTop) continue
    if (spot.ny < 2 && spot.ny <= parent.y) continue
    const d = neighborDist(spot.nx, spot.ny, parent.id)
    if (d <= minDist) {
      if (!best || d > best.dist) best = { parent, order, nx: spot.nx, ny: spot.ny, dist: d }
      continue
    }
    sprout(parent, order, spot.nx, spot.ny)
  }
  if (!madeProgress && best) sprout(best.parent, best.order, best.nx, best.ny)
  if (madeProgress) updateThickness(nodes, canopy)
  return madeProgress
}

/** Cap on twig removals per shed pass (shedding is thinning, not clearing). */
export const MAX_SHED_PER_GROWTH = 4

/**
 * Crown self-organization lite (Takenaka/Pałubicki-inspired). Three rules,
 * never touching order-0 leaders; small trees (≤20 nodes) never touched:
 * - shade: low-interior twig tips (order ≥ 2 below the crown's lower fringe)
 *   so the crown lifts and the bole reads (tip removal, no orphans);
 * - tip density: crowded tips thinned, most-crowded first;
 * - interior thin: crowded NON-tip junctions (order ≥ 1) removed with
 *   children reparented to the victim's parent — no orphans, and opens the
 *   interior gaps that keep pull-band points alive for regrowth. Without
 *   this, a saturated crown kills every fresh point on contact and growth
 *   stalls with a full world (probed).
 * Returns the removal count.
 */
const DENSE_NEIGHBORS = 6

const INTERIOR_NEIGHBORS = 10

export function shedWeakTwigs(nodes: GrowthNode[], canopy: SpeciesCanopy): number {
  if (nodes.length <= 20) return 0
  const victims: GrowthNode[] = []
  const victimIds = new Set<number>()
  const { cy, ry } = canopy.crown
  const shadeLine = cy + ry * 0.25
  const shaded = nodes.filter(
    (n) => n.isTip && (n.order ?? 3) >= 2 && n.parentId !== null && n.y > shadeLine,
  )
  shaded.sort((a, b) => b.y - a.y)
  for (const v of shaded.slice(0, MAX_SHED_PER_GROWTH)) {
    victims.push(v)
    victimIds.add(v.id)
  }
  const radius = canopy.killRadius + 1
  const countNeighbors = (n: GrowthNode): number => {
    let neighbors = 0
    for (const m of nodes) {
      if (m.id === n.id || victimIds.has(m.id)) continue
      if (Math.abs(m.x - n.x) > radius || Math.abs(m.y - n.y) > radius) continue
      if (Math.hypot(m.x - n.x, m.y - n.y) <= radius) neighbors++
      if (neighbors > INTERIOR_NEIGHBORS) break
    }
    return neighbors
  }
  if (victims.length < MAX_SHED_PER_GROWTH) {
    const crowded: { node: GrowthNode; neighbors: number }[] = []
    for (const n of nodes) {
      if (!n.isTip || (n.order ?? 3) < 1 || n.parentId === null || victimIds.has(n.id)) continue
      const neighbors = countNeighbors(n)
      if (neighbors > DENSE_NEIGHBORS) crowded.push({ node: n, neighbors })
    }
    crowded.sort((a, b) => b.neighbors - a.neighbors)
    for (const c of crowded.slice(0, MAX_SHED_PER_GROWTH - victims.length)) {
      victims.push(c.node)
      victimIds.add(c.node.id)
    }
  }
  if (victims.length < MAX_SHED_PER_GROWTH) {
    const dense: { node: GrowthNode; neighbors: number }[] = []
    for (const n of nodes) {
      if (n.isTip || (n.order ?? 3) < 1 || n.parentId === null || victimIds.has(n.id)) continue
      const neighbors = countNeighbors(n)
      if (neighbors > INTERIOR_NEIGHBORS) dense.push({ node: n, neighbors })
    }
    dense.sort((a, b) => b.neighbors - a.neighbors)
    for (const d of dense.slice(0, MAX_SHED_PER_GROWTH - victims.length)) {
      victims.push(d.node)
      victimIds.add(d.node.id)
    }
  }
  if (victims.length === 0) return 0
  const dead = victimIds
  // Reparent orphaned children to the victim's parent (interior rule only
  // creates orphans; tip removals have no children by definition).
  for (const v of victims) {
    if (v.isTip) continue
    for (const n of nodes) {
      if (n.parentId === v.id && !dead.has(n.id)) n.parentId = v.parentId
    }
  }
  const kept = nodes.filter((n) => !dead.has(n.id))
  nodes.length = 0
  nodes.push(...kept)
  updateThickness(nodes, canopy)
  return victims.length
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
    nodes: [{ id: 0, parentId: null, x: TRUNK_X, y: GROUND_Y, area: 1, thickness: Math.max(1, Math.min(canopy.maxThickness, Math.sqrt(1) * canopy.thicknessScale)), isTip: true, order: 0 }],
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
  // Children per parent for fork detection (order assignment below).
  const childCount = new Map<number, number>()
  for (const n of nodes) {
    if (n.parentId !== null) childCount.set(n.parentId, (childCount.get(n.parentId) ?? 0) + 1)
  }
  for (let i = 0; i < pulls.length; i++) {
    const pull = pulls[i]
    if (!pull) continue
    const parent = nodes[i]
    const len = Math.hypot(pull.x, pull.y)
    if (!(len > 0)) continue
    madeProgress = true
    const dirX = pull.x / len
    const dirY = pull.y / len
    // Apical control: high-apical species grow straight leaders (damped
    // jitter on order-0 nodes); low-apical species bush out.
    const parentOrder = Number.isInteger(parent.order) ? parent.order : 1
    const jitterScale = parentOrder === 0 ? Math.max(0.2, 1.3 - canopy.apical) : 1
    const angle = Math.atan2(dirY, dirX) + rng.range(-canopy.jitter * jitterScale, canopy.jitter * jitterScale)

    // Clamp to world bounds so branches never render underground/outside.
    const nx = Math.min(WORLD_WIDTH, Math.max(0, parent.x + Math.cos(angle) * canopy.segmentLength))
    const ny = Math.min(GROUND_Y, Math.max(0, parent.y + Math.sin(angle) * canopy.segmentLength))

    // Branch order: extend the parent's order, unless this forks the parent
    // (it already has a child) — then step up one level, capped at 3 (twig).
    const siblings = childCount.get(parent.id) ?? 0
    const order = siblings > 0 ? Math.min(3, parentOrder + 1) : Math.min(3, parentOrder)
    childCount.set(parent.id, siblings + 1)

    const node: GrowthNode = {
      id: nextIdRef.next++,
      parentId: parent.id,
      x: nx,
      y: ny,
      area: 0,
      thickness: 1,
      isTip: true,
      order,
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

  const drip = dripCount(canopy)

  // Pre-shed: open gaps FIRST so the SCA loop finds pull-band points even in
  // a packed crown. Without this, all fresh points die in kill radius on
  // contact and late stages stall with zero progress.
  if (nodes.length > 20) shedWeakTwigs(nodes, canopy)

  let step = 0
  let madeProgress = true
  let everProgress = false
  if (canopy.architecture === 'culms') {
    // Jointed stalks instead of colonization (bamboo): drip and SCA are
    // skipped — unconsumed points would just bloat the pool.
    if (growCulms(nodes, rng, canopy, state.growthStage, nextIdRef, newNodes)) everProgress = true
  } else {
    while (step < safeSteps && madeProgress) {
      // Continuous growth: fresh points every iteration so later stages keep
      // changing geometry instead of stalling on an exhausted budget.
      points.push(...replenishPoints(rng, canopy, drip, nodes))
      madeProgress = scaIteration(nodes, points, rng, canopy, newNodes, nextIdRef)
      if (madeProgress) everProgress = true
      step++
    }
  }

  // Twig fill: guaranteed late-stage detail. Attraction alone cannot promise
  // progress in a saturated crown (every fresh point dies in kill radius on
  // contact), so laterals (order 1-2) sprout short twig children directly
  // wherever free space allows — the recursive-organs half of the hybrid
  // model (SCA skeleton + recursive detail). Deterministic in-stream.
  if (twigFill(nodes, rng, canopy, nextIdRef, newNodes)) everProgress = true

  // Cull dead points past the cap (oldest first). Without this the array
  // balloons with corpses (probed: 475→1036 in 8 grows, alive→0) and every
  // iteration pays filter/sort over the dead. Deterministic: relative order
  // of survivors is preserved.
  const MAX_RETAINED_POINTS = 1500
  if (points.length > MAX_RETAINED_POINTS) {
    const aliveCount = points.reduce((c, p) => c + (p.alive ? 1 : 0), 0)
    let deadToDrop = points.length - MAX_RETAINED_POINTS
    // Never drop below the alive pool: only corpses are culled.
    deadToDrop = Math.min(deadToDrop, points.length - aliveCount)
    if (deadToDrop > 0) {
      const kept: AttractionPoint[] = []
      for (const p of points) {
        if (!p.alive && deadToDrop > 0) {
          deadToDrop--
          continue
        }
        kept.push(p)
      }
      points.length = 0
      points.push(...kept)
    }
  }

  const growthStage = everProgress ? state.growthStage + 1 : state.growthStage
  // Fully-grown means stage-capped only. With the per-iteration drip an empty
  // pool is transient (next grow re-seeds), so it must not latch growth shut;
  // true stalls still terminate via advanceTreeToStage's no-progress break.
  const isFullyGrown = growthStage >= maxStage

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
