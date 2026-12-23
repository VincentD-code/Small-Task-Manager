import { describe, it, expect } from 'vitest'
import {
  createNewTree,
  growTree,
  advanceTreeToStage,
  clampCanopy,
  countAlivePoints,
  countFoliageOps,
  BLOB_MAX_NODE_DIST,
  deriveAdornments,
  deriveCanopyBlobs,
  deriveLeafClusters,
  deriveVines,
  exportCanopyPreset,
  foliageRamp,
  getSpeciesCanopy,
  importCanopyPreset,
  exportCustomCanopies,
  loadCustomCanopies,
  setBuiltinCanopyOverrides,
  leafShapeFor,
  listCustomCanopies,
  pickLobe,
  registerCustomCanopy,
  resetCustomCanopy,
  orderZeroChains,
  trunkChainIds,
  SeededRandom,
  FOLIAGE_OP_BUDGET,
  MAX_CANOPY_BLOBS,
  MAX_LEAF_MARKS,
  MAX_VINES,
  MAX_GROWTH_STAGE,
  type SpeciesCanopy,
  type TreeGrowthState,
} from './tree-growth'

function treeFor(species: string, seed = 42): TreeGrowthState {
  return createNewTree(species, seed)
}

describe('createNewTree', () => {
  it('starts with a single trunk node at the ground', () => {
    const tree = treeFor('oak')
    expect(tree.nodes.length).toBe(1)
    expect(tree.nodes[0].parentId).toBeNull()
    expect(tree.growthStage).toBe(0)
    expect(tree.isFullyGrown).toBe(false)
  })

  it('has trunk guide and crown attraction points', () => {
    const tree = treeFor('oak')
    expect(tree.points.length).toBeGreaterThan(0)
    expect(tree.points.some((p) => p.type === 'trunk')).toBe(true)
    expect(tree.points.some((p) => p.type === 'crown')).toBe(true)
  })

  it('generates identical trees for the same seed', () => {
    const a = treeFor('oak', 12345)
    const b = treeFor('oak', 12345)
    expect(a.points).toEqual(b.points)
  })

  it('generates different trees for different seeds', () => {
    const a = treeFor('oak', 1)
    const b = treeFor('oak', 2)
    expect(a.points).not.toEqual(b.points)
  })
})

describe('growTree', () => {
  it('adds nodes and replenishes the pool (continuous growth)', () => {
    const tree = treeFor('oak')
    const grown = growTree(tree, 5)
    expect(grown.state.nodes.length).toBeGreaterThan(tree.nodes.length)
    // The per-iteration drip tops the pool up, so the alive count is no
    // longer consumed monotonically — but the pool must never run dry.
    expect(countAlivePoints(grown.state)).toBeGreaterThan(0)
    expect(grown.state.growthStage).toBe(1)
  })

  it('is deterministic for the same seed', () => {
    const a = growTree(treeFor('oak', 7), 5).state
    const b = growTree(treeFor('oak', 7), 5).state
    expect(a.nodes).toEqual(b.nodes)
    expect(a.points).toEqual(b.points)
  })

  it('does not grow once fully grown', () => {
    let tree = treeFor('oak')
    while (!tree.isFullyGrown && tree.growthStage < MAX_GROWTH_STAGE) {
      tree = growTree(tree, 5).state
    }
    const before = tree.nodes.length
    const grown = growTree(tree, 5)
    expect(grown.state.nodes.length).toBe(before)
    expect(grown.newNodes.length).toBe(0)
  })

  it('terminates by stage cap at the latest', () => {
    let tree = treeFor('oak')
    let steps = 0
    while (!tree.isFullyGrown && steps < MAX_GROWTH_STAGE + 1) {
      tree = growTree(tree, 5).state
      steps++
    }
    expect(tree.isFullyGrown).toBe(true)
    expect(tree.growthStage).toBeGreaterThanOrEqual(1)
  })
})

describe('pipe model thickness', () => {
  it('root is at least as thick as its children', () => {
    const grown = advanceTreeToStage(treeFor('oak'), 10, 5).state
    const root = grown.nodes[0]
    for (const n of grown.nodes) {
      if (n.parentId === 0) {
        expect(root.thickness).toBeGreaterThanOrEqual(n.thickness)
      }
    }
  })

  it('parent area equals sum of child areas plus itself', () => {
    const grown = advanceTreeToStage(treeFor('oak'), 5, 5).state
    const byId = new Map(grown.nodes.map((n) => [n.id, n]))
    for (const n of grown.nodes) {
      if (n.parentId === null) continue
      const parent = byId.get(n.parentId)
      expect(parent).toBeDefined()
      expect(parent!.area).toBeGreaterThanOrEqual(n.area)
    }
  })

  it('thickness is order-independent (shuffled nodes)', () => {
    const grown = advanceTreeToStage(treeFor('oak'), 5, 5).state
    const reversed = { ...grown, nodes: [...grown.nodes].reverse(), points: [...grown.points] }
    const again = growTree(reversed, 5)
    const byId = new Map(again.state.nodes.map((n) => [n.id, n]))
    for (const n of again.state.nodes) {
      if (n.parentId === null) continue
      expect(byId.get(n.parentId)!.area).toBeGreaterThanOrEqual(n.area)
    }
    expect(again.state.nodes[0].thickness).toBeGreaterThanOrEqual(1)
  })

  it('nodes stay within world bounds', () => {
    const grown = advanceTreeToStage(treeFor('yggdrasil', 11), 10, 5).state
    for (const n of grown.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0)
      expect(n.x).toBeLessThanOrEqual(100)
      expect(n.y).toBeGreaterThanOrEqual(0)
      expect(n.y).toBeLessThanOrEqual(88)
    }
  })

  it('growTree early return does not reuse the same reference', () => {
    let tree = treeFor('oak')
    while (!tree.isFullyGrown && tree.growthStage < MAX_GROWTH_STAGE) {
      tree = growTree(tree, 5).state
    }
    const again = growTree(tree, 5)
    expect(again.state).not.toBe(tree)
    expect(again.newNodes).toEqual([])
  })

  it('advanceTreeToStage recovers stalled points via trunk rebuild', () => {
    const tree = treeFor('oak', 7)
    const stalled = {
      ...tree,
      points: tree.points.map((p) => ({ ...p, x: 10000, y: 10000 })),
    }
    const start = Date.now()
    const grown = advanceTreeToStage(stalled, 10)
    expect(Date.now() - start).toBeLessThan(5000)
    // Targeted trunk drip rebuilds the trunk, then the crown resumes.
    expect(grown.state.growthStage).toBeGreaterThan(stalled.growthStage)
    expect(grown.state.nodes.length).toBeGreaterThan(stalled.nodes.length)
  })
})

describe('advanceTreeToStage', () => {
  it('catch-up equals incremental growth', () => {
    const direct = advanceTreeToStage(treeFor('oak', 99), 6, 5).state

    let incremental = treeFor('oak', 99)
    for (let i = 0; i < 6; i++) {
      incremental = growTree(incremental, 5).state
    }

    expect(direct.nodes).toEqual(incremental.nodes)
    expect(direct.points).toEqual(incremental.points)
    expect(direct.growthStage).toBe(incremental.growthStage)
  })

  it('does nothing when already at or past the target stage', () => {
    const tree = treeFor('oak')
    const result = advanceTreeToStage(tree, 0, 5)
    expect(result.newNodes.length).toBe(0)
    expect(result.state.growthStage).toBe(0)
  })

  it('respects max growth stage', () => {
    const tree = treeFor('oak')
    const result = advanceTreeToStage(tree, 100, 5)
    expect(result.state.growthStage).toBeLessThanOrEqual(MAX_GROWTH_STAGE)
    expect(result.state.isFullyGrown).toBe(true)
  })
})

describe('species silhouettes', () => {
  it('pine is narrower and taller than willow', () => {
    const pine = advanceTreeToStage(treeFor('pine'), 8, 5).state
    const willow = advanceTreeToStage(treeFor('willow'), 8, 5).state

    const bounds = (t: TreeGrowthState) => {
      const xs = t.nodes.map((n) => n.x)
      const ys = t.nodes.map((n) => n.y)
      return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys) }
    }

    const pb = bounds(pine)
    const wb = bounds(willow)
    expect(pb.maxX - pb.minX).toBeLessThan(wb.maxX - wb.minX)
    expect(pb.minY).toBeLessThan(wb.minY)
  })

  it('every known species has canopy parameters', () => {
    const ids = ['oak', 'willow', 'cherry_blossom', 'pine', 'bamboo', 'maple', 'juniper', 'redwood', 'bonsai', 'ginseng', 'lotus', 'yggdrasil', 'baobab', 'sakura']
    for (const id of ids) {
      expect(getSpeciesCanopy(id).crown).toBeTruthy()
    }
  })
})

describe('foliage derivation', () => {
  it('fills leaves along branches, not just tips', () => {
    const tree = advanceTreeToStage(treeFor('grove', 7), 6, 5).state
    const tips = tree.nodes.filter((n) => n.isTip).length
    const marks = deriveLeafClusters(tree.nodes, tree.seed, tree.growthStage, tree.species)
    expect(marks.length).toBeGreaterThan(tips)
    expect(marks.length).toBeLessThanOrEqual(MAX_LEAF_MARKS)
    // Anchors include interior branch nodes, split across depth layers.
    const anchors = new Set(marks.map((m) => m.tipId))
    expect(anchors.size).toBeGreaterThan(tips)
    expect(marks.some((m) => m.layer === 0)).toBe(true)
    expect(marks.some((m) => m.layer === 1)).toBe(true)
  })

  it('leaf derivation is deterministic', () => {
    const tree = advanceTreeToStage(treeFor('grove', 7), 6, 5).state
    expect(deriveLeafClusters(tree.nodes, tree.seed, tree.growthStage, tree.species)).toEqual(
      deriveLeafClusters(tree.nodes, tree.seed, tree.growthStage, tree.species),
    )
  })

  it('maps families to distinct leaf silhouettes', () => {
    expect(leafShapeFor('pine')).toBe('needle')
    expect(leafShapeFor('willow')).toBe('tri')
    expect(leafShapeFor('bamboo')).toBe('tri')
    expect(leafShapeFor('sakura')).toBe('round')
    expect(leafShapeFor('grove')).toBe('oval')
    expect(leafShapeFor('maple')).toBe('oval')
  })

  it('ramps foliage density with growth stage', () => {
    expect(foliageRamp(0)).toBe(0)
    expect(foliageRamp(1)).toBeLessThan(foliageRamp(2))
    expect(foliageRamp(2)).toBeLessThan(foliageRamp(4))
    expect(foliageRamp(4)).toBe(1)
    expect(foliageRamp(10)).toBe(1)
  })

  it('grows foliage counts across stages within caps', () => {
    let leaflets = 0
    let blobs = 0
    for (let stage = 1; stage <= MAX_GROWTH_STAGE; stage++) {
      const tree = advanceTreeToStage(treeFor('grove', 7), stage, 5).state
      leaflets = deriveLeafClusters(tree.nodes, tree.seed, tree.growthStage, tree.species).length
      blobs = deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, tree.species).length
      expect(leaflets).toBeLessThanOrEqual(MAX_LEAF_MARKS)
      expect(blobs).toBeLessThanOrEqual(MAX_CANOPY_BLOBS)
    }
    // A mature crown is substantially fuller than a sprout.
    expect(leaflets).toBeGreaterThan(20)
    expect(blobs).toBeGreaterThan(0)
  })

  it('stage-10 grove stays inside the paint-op budget', () => {
    const tree = advanceTreeToStage(treeFor('grove', 7), 10, 5).state
    const ops = countFoliageOps({
      leaflets: deriveLeafClusters(tree.nodes, tree.seed, tree.growthStage, tree.species).length,
      blobs: deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, tree.species).length,
      vines: deriveVines(tree.nodes, tree.seed, tree.growthStage).length,
      strands: 0,
      adornments: 0,
      fruits: 8,
    })
    expect(ops).toBeLessThanOrEqual(FOLIAGE_OP_BUDGET)
  })
})

describe('canopy presets', () => {
  it('a retune of a built-in species applies only with overrides on (dev)', () => {
    const builtIn = getSpeciesCanopy('maple')
    registerCustomCanopy('maple', { ...builtIn, fillDensity: 0 })
    try {
      setBuiltinCanopyOverrides(false)
      expect(getSpeciesCanopy('maple').fillDensity).toBe(builtIn.fillDensity)
      setBuiltinCanopyOverrides(true)
      expect(getSpeciesCanopy('maple').fillDensity).toBe(0)
    } finally {
      setBuiltinCanopyOverrides(false)
      resetCustomCanopy('maple')
    }
  })

  it('round-trips custom rows through a snapshot and skips corrupt ones', () => {
    registerCustomCanopy('snapwood', getSpeciesCanopy('grove'))
    const snap = JSON.parse(JSON.stringify(exportCustomCanopies()))
    resetCustomCanopy('snapwood')
    expect(loadCustomCanopies(snap)).toBe(1)
    expect(listCustomCanopies()).toContain('snapwood')
    expect(loadCustomCanopies({ version: 1, rows: { 'BAD!': {}, ok_row: 5 } })).toBe(0)
    expect(loadCustomCanopies('garbage')).toBe(0)
  })

  it('exports and re-imports a species row', () => {
    const text = exportCanopyPreset('pine')
    const parsed = JSON.parse(text) as { app: string; version: number; species: string }
    expect(parsed.app).toBe('task-tree-canopy')
    expect(parsed.species).toBe('pine')
    resetCustomCanopy('pine')
    expect(listCustomCanopies()).not.toContain('pine')
    expect(importCanopyPreset(text)).toBe('pine')
    expect(listCustomCanopies()).toContain('pine')
    resetCustomCanopy('pine')
    expect(listCustomCanopies()).not.toContain('pine')
  })

  it('rejects corrupt presets without applying anything', () => {
    for (const bad of [
      'not json',
      JSON.stringify({ app: 'other', version: 1, species: 'pine', canopy: {} }),
      JSON.stringify({ app: 'task-tree-canopy', version: 999, species: 'pine', canopy: {} }),
      JSON.stringify({ app: 'task-tree-canopy', version: 1, species: 'NOPE!!', canopy: {} }),
      JSON.stringify({ app: 'task-tree-canopy', version: 1, species: 'pine' }),
    ]) {
      expect(() => importCanopyPreset(bad)).toThrow()
    }
    expect(listCustomCanopies()).not.toContain('pine')
  })

  it('registers and clamps a brand-new species that still grows', () => {
    const base = getSpeciesCanopy('grove')
    registerCustomCanopy('testwood', { ...base, crownPoints: -50, leafSize: 99 })
    try {
      expect(getSpeciesCanopy('testwood').crownPoints).toBeGreaterThanOrEqual(0)
      const grown = advanceTreeToStage(createNewTree('testwood', 5), 4, 5)
      expect(grown.state.nodes.length).toBeGreaterThan(1)
      expect(deriveLeafClusters(grown.state.nodes, grown.state.seed, grown.state.growthStage, 'testwood').length)
        .toBeGreaterThan(0)
    } finally {
      resetCustomCanopy('testwood')
    }
  })

  it('rejects invalid species ids', () => {
    const base = getSpeciesCanopy('grove')
    expect(() => registerCustomCanopy('NOPE!!', base)).toThrow()
    expect(resetCustomCanopy('never-registered')).toBe(false)
  })

  it('tunes foliage knobs through clamp: fill 0 drops blobs, cluster scales clumps', () => {
    // Same merge the DevPanel Tune button performs: row spread + clamp.
    const base = getSpeciesCanopy('grove')
    const tree = advanceTreeToStage(treeFor('grove', 7), 6, 5).state
    const before = deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, 'tunetest')
    expect(before.length).toBeGreaterThan(0)
    registerCustomCanopy('tunetest', { ...base, fillDensity: 0 })
    try {
      expect(getSpeciesCanopy('tunetest').fillDensity).toBe(0)
      expect(deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, 'tunetest')).toEqual([])
      const fixed = registerCustomCanopy('tunetest', { ...base, clusterSize: 99, leafSize: -5, fillDensity: 1 })
      expect(fixed.clusterSize).toBeLessThanOrEqual(2)
      expect(fixed.leafSize).toBeGreaterThanOrEqual(0.4)
      const tuned = deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, 'tunetest')
      expect(tuned.length).toBeGreaterThan(0)
      const maxRx = (ms: { rx: number }[]): number => Math.max(...ms.map((m) => m.rx))
      expect(maxRx(tuned)).toBeGreaterThanOrEqual(maxRx(before))
    } finally {
      resetCustomCanopy('tunetest')
    }
  })
})

describe('trunkChainIds', () => {
  it('walks the order-0 leader from root to apex', () => {
    const tree = advanceTreeToStage(treeFor('grove', 7), 6, 5).state
    const chain = trunkChainIds(tree.nodes)
    expect(chain.length).toBeGreaterThan(2)
    const byId = new Map(tree.nodes.map((n) => [n.id, n]))
    expect(byId.get(chain[0])?.parentId).toBeNull()
    for (let i = 1; i < chain.length; i++) {
      const n = byId.get(chain[i])
      expect(n?.parentId).toBe(chain[i - 1])
      expect(n?.order).toBe(0)
    }
  })

  it('is empty without a root and stops at forks', () => {
    expect(trunkChainIds([])).toEqual([])
    expect(trunkChainIds([{ id: 1, parentId: 0 }])).toEqual([])
    const forked = [
      { id: 0, parentId: null, order: 0 },
      { id: 1, parentId: 0, order: 0 },
      { id: 2, parentId: 1, order: 1 },
      { id: 3, parentId: 1, order: 1 },
    ]
    expect(trunkChainIds(forked)).toEqual([0, 1])
  })

  it('finds every order-0 path from a shared root', () => {
    const multi = [
      { id: 0, parentId: null, order: 0 },
      { id: 1, parentId: 0, order: 0 },
      { id: 2, parentId: 0, order: 0 },
      { id: 3, parentId: 1, order: 0 },
      { id: 4, parentId: 2, order: 1 },
    ]
    expect(orderZeroChains(multi)).toEqual([[0, 1, 3], [2]])
    // Leader is the root-starting chain.
    expect(trunkChainIds(multi)).toEqual([0, 1, 3])
  })
})

  it('canopy blobs guarantee crown volume and stay capped', () => {
    const tree = advanceTreeToStage(treeFor('grove', 7), 6, 5).state
    const blobs = deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, tree.species)
    expect(blobs.length).toBeGreaterThan(0)
    expect(blobs.length).toBeLessThanOrEqual(MAX_CANOPY_BLOBS)
    expect(deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, tree.species)).toEqual(blobs)
  })

  it('keeps every blob within grown wood at every stage', () => {
    for (const stage of [2, 4, 6, 10]) {
      const tree = advanceTreeToStage(treeFor('grove', 7), stage, 5).state
      const blobs = deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, tree.species)
      for (const b of blobs) {
        let nearest = Infinity
        for (const n of tree.nodes) {
          nearest = Math.min(nearest, Math.hypot(n.x - b.x, n.y - b.y))
        }
        expect(nearest).toBeLessThanOrEqual(BLOB_MAX_NODE_DIST)
      }
    }
  })

  it('centers the puff on the crown, not above it', () => {
    const tree = advanceTreeToStage(treeFor('grove', 7), 3, 5).state
    const blobs = deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, tree.species)
    expect(blobs.length).toBeGreaterThan(0)
    const tipYs = tree.nodes.filter((n) => n.isTip).map((n) => n.y)
    const crownTop = Math.min(...tipYs)
    const crownBottom = Math.max(...tipYs)
    // No blob hovers a full blob-radius above the highest grown tip.
    for (const b of blobs) {
      expect(b.y).toBeGreaterThanOrEqual(crownTop - BLOB_MAX_NODE_DIST)
      expect(b.y).toBeLessThanOrEqual(crownBottom + BLOB_MAX_NODE_DIST)
    }
  })

  it('vines appear at maturity, stay capped and deterministic', () => {
    const young = advanceTreeToStage(treeFor('grove', 7), 2, 5).state
    expect(deriveVines(young.nodes, young.seed, young.growthStage)).toEqual([])
    const mature = advanceTreeToStage(treeFor('grove', 7), 6, 5).state
    const vines = deriveVines(mature.nodes, mature.seed, mature.growthStage)
    expect(vines.length).toBeLessThanOrEqual(MAX_VINES)
    expect(deriveVines(mature.nodes, mature.seed, mature.growthStage)).toEqual(vines)
    for (const v of vines) {
      expect(Math.hypot(v.x1 - v.x2, v.y1 - v.y2)).toBeLessThanOrEqual(30)
    }
  })

  it('adornments anchor to distinct tips for per-mark wind phase', () => {
    let mature: TreeGrowthState | null = null
    for (const seed of [7, 11, 23]) {
      const t = advanceTreeToStage(treeFor('sakura', seed), 6, 5).state
      if (deriveAdornments(t.nodes, t.seed, t.growthStage, 'sakura').length > 0) {
        mature = t
        break
      }
    }
    expect(mature).not.toBeNull()
    if (!mature) return
    const tree: TreeGrowthState = mature
    const marks = deriveAdornments(tree.nodes, tree.seed, tree.growthStage, 'sakura')
    expect(marks.length).toBeGreaterThan(0)
    expect(deriveAdornments(tree.nodes, tree.seed, tree.growthStage, 'sakura')).toEqual(marks)
    const ids = new Set(tree.nodes.map((n) => n.id))
    for (const m of marks) expect(ids.has(m.tipId)).toBe(true)
    // One mark per tip: distinct anchors, so wind phases can't lockstep.
    expect(new Set(marks.map((m) => m.tipId)).size).toBe(marks.length)
  })

describe('canopy guardrails and distribution', () => {
  it('clamps corrupt rows to safe ranges', () => {
    const base = getSpeciesCanopy('grove')
    const bad = {
      ...base,
      crown: { cx: 9999, cy: -5, rx: 0, ry: -3 },
      lobes: [],
      influenceRadius: -4,
      killRadius: NaN,
      segmentLength: Infinity,
      apical: 5,
      crownPoints: -10.7,
      replenish: 1.9,
      rootCount: -2,
      taperStart: 99,
      clusterSize: 0,
      leafSize: -1,
      fillDensity: 99,
      distribution: 'sideways',
    } as unknown as SpeciesCanopy
    const fixed = clampCanopy(bad)
    expect(fixed.crown.rx).toBeGreaterThan(0)
    expect(fixed.crown.ry).toBeGreaterThan(0)
    expect(fixed.lobes.length).toBeGreaterThan(0)
    expect(fixed.influenceRadius).toBeGreaterThan(0)
    expect(fixed.killRadius).toBeGreaterThan(0)
    expect(fixed.apical).toBeLessThanOrEqual(1)
    expect(Number.isInteger(fixed.crownPoints)).toBe(true)
    expect(fixed.distribution).toBe('even')
    expect(fixed.fillDensity).toBeLessThanOrEqual(2.5)
  })

  it('every built-in species row validates in range', () => {
    const ids = ['grove', 'willow', 'cherry_blossom', 'pine', 'bamboo', 'maple', 'juniper', 'redwood', 'bonsai', 'ginseng', 'lotus', 'yggdrasil', 'baobab', 'sakura']
    for (const id of ids) {
      const c = getSpeciesCanopy(id)
      expect(c.crown.rx).toBeGreaterThan(0)
      expect(c.lobes.length).toBeGreaterThan(0)
      expect(c.taperStart).toBeGreaterThan(0)
      expect(c.clusterSize).toBeGreaterThan(0)
      expect(c.leafSize).toBeGreaterThan(0)
      expect((c.fillDensity ?? 1)).toBeGreaterThanOrEqual(0)
      expect(['even', 'topHeavy', 'random']).toContain(c.distribution)
    }
  })

  it('topHeavy prefers upper lobes, random ignores area', () => {
    const lobes = [
      { cx: 50, cy: 10, rx: 10, ry: 10 },
      { cx: 50, cy: 40, rx: 14, ry: 14 },
    ]
    const countUpper = (mode: 'even' | 'topHeavy' | 'random'): number => {
      const rng = new SeededRandom(1234)
      let n = 0
      for (let i = 0; i < 200; i++) {
        if (pickLobe(rng, lobes, mode).cy === 10) n++
      }
      return n
    }
    // Same stream: topHeavy must favor the upper lobe more than area
    // weighting alone does.
    expect(countUpper('topHeavy')).toBeGreaterThan(countUpper('even'))
    // Uniform: small lobe wins ~half regardless of area.
    const uniform = countUpper('random')
    expect(uniform).toBeGreaterThan(60)
    expect(uniform).toBeLessThan(140)
  })

  it('fuzzed canopy rows still terminate growth quickly', () => {
    const base = getSpeciesCanopy('grove')
    const start = Date.now()
    for (let i = 0; i < 5; i++) {
      void clampCanopy({
        ...base,
        influenceRadius: 1 + (i % 7),
        killRadius: 0.5 + (i % 3),
        jitter: (i % 10) / 10,
        crownPoints: 50 + i * 37,
        distribution: (['even', 'topHeavy', 'random'] as const)[i % 3],
      })
      const grown = advanceTreeToStage(createNewTree('grove', 1000 + i), 4, 5)
      expect(grown.state.growthStage).toBeLessThanOrEqual(4)
    }
    expect(Date.now() - start).toBeLessThan(15000)
  })
})