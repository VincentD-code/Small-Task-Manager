import { describe, it, expect, beforeEach } from 'vitest'
import {
  advanceTreeToStage,
  createNewTree,
  deriveLeafClusters,
  getSpeciesCanopy,
  growTree,
  leafFamilyFor,
  MAX_LEAF_MARKS,
  shedWeakTwigs,
  MAX_SHED_PER_GROWTH,
  type GrowthNode,
} from './tree-growth'
import { SPECIES } from '../lib/species'
import { sanitizeTree, useTreeGrowthStore } from '../store/treeGrowthStore'

function orderInvariants(nodes: GrowthNode[]): void {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const n of nodes) {
    expect(n.order).toBeGreaterThanOrEqual(0)
    expect(n.order).toBeLessThanOrEqual(3)
    if (n.parentId === null) {
      expect(n.order).toBe(0)
    } else {
      const parent = byId.get(n.parentId)
      expect(parent).toBeDefined()
      expect(n.order).toBeGreaterThanOrEqual(parent!.order)
      expect(n.order).toBeLessThanOrEqual(parent!.order + 1)
    }
  }
}

describe('branch orders', () => {
  it('holds the fork invariant on full growth for every species', () => {
    for (const sp of SPECIES) {
      const grown = advanceTreeToStage(createNewTree(sp.id, 99), 10, 8).state
      expect(grown.nodes.length).toBeGreaterThan(1)
      orderInvariants(grown.nodes)
    }
  })

  it('forks actually occur (orders above 0 exist)', () => {
    const grown = advanceTreeToStage(createNewTree('oak', 99), 10, 8).state
    const maxOrder = Math.max(...grown.nodes.map((n) => n.order))
    expect(maxOrder).toBeGreaterThanOrEqual(1)
  })

  it('never exceeds order 3 even on the largest canopy', () => {
    const grown = advanceTreeToStage(createNewTree('yggdrasil', 99), 10, 8).state
    expect(Math.max(...grown.nodes.map((n) => n.order))).toBeLessThanOrEqual(3)
  })
})

describe('multi-lobe envelopes', () => {
  it('every species has at least one lobe', () => {
    for (const sp of SPECIES) {
      const lobes = getSpeciesCanopy(sp.id).lobes
      expect(lobes.length).toBeGreaterThanOrEqual(1)
      for (const l of lobes) {
        expect(l.rx).toBeGreaterThan(0)
        expect(l.ry).toBeGreaterThan(0)
      }
    }
  })

  it('pines grow tiered lobes, oaks grow spread lobes', () => {
    expect(getSpeciesCanopy('pine').lobes.length).toBeGreaterThanOrEqual(3)
    expect(getSpeciesCanopy('oak').lobes.length).toBeGreaterThanOrEqual(3)
    expect(getSpeciesCanopy('bamboo').lobes.length).toBe(1)
  })

  it('all crown points fall inside the lobe union', () => {
    const tree = createNewTree('oak', 42)
    const lobes = getSpeciesCanopy('oak').lobes
    for (const p of tree.points) {
      if (p.type !== 'crown') continue
      const inside = lobes.some((l) => {
        const dx = (p.x - l.cx) / l.rx
        const dy = (p.y - l.cy) / l.ry
        return dx * dx + dy * dy <= 1.01 && p.y < l.cy + l.ry * 0.7 + 0.01
      })
      expect(inside).toBe(true)
    }
  })

  it('canopy params stay sane (apical/replenish ranges)', () => {
    for (const sp of SPECIES) {
      const c = getSpeciesCanopy(sp.id)
      expect(c.apical).toBeGreaterThanOrEqual(0)
      expect(c.apical).toBeLessThanOrEqual(1)
      expect(c.replenish).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('continuous growth (replenishment + twigs)', () => {
  it('oak advances every stage to 10 and ends larger than it started', () => {
    let tree = createNewTree('oak', 99)
    const initial = tree.nodes.length
    for (let stage = 1; stage <= 10; stage++) {
      tree = growTree(tree, 8).state
      // Shed/twig turnover may net-zero a single call, but the stage must
      // never stall: every grow increments while below the cap.
      expect(tree.growthStage).toBe(stage)
    }
    expect(tree.isFullyGrown).toBe(true)
    expect(tree.nodes.length).toBeGreaterThan(initial)
  })

  it('previously stalling species now reach stage 10', () => {
    for (const id of ['sakura', 'maple', 'lotus']) {
      const grown = advanceTreeToStage(createNewTree(id, 99), 10, 8).state
      expect(grown.growthStage).toBe(10)
      expect(grown.isFullyGrown).toBe(true)
    }
  })

  it('twig fill adds order 2-3 detail without breaking invariants', () => {
    const grown = advanceTreeToStage(createNewTree('oak', 99), 10, 8).state
    orderInvariants(grown.nodes)
    const twigs = grown.nodes.filter((n) => n.order === 3)
    expect(twigs.length).toBeGreaterThan(0)
  })
})

describe('shedWeakTwigs', () => {
  it('removes only low shaded twig tips, capped per call', () => {
    const canopy = getSpeciesCanopy('oak')
    const lowLine = canopy.crown.cy + canopy.crown.ry * 0.25
    const nodes: GrowthNode[] = [
      { id: 0, parentId: null, x: 50, y: 88, area: 1, thickness: 3, isTip: false, order: 0 },
    ]
    // 14 filler trunk nodes (shed skips small trees) + 10 low order-3 tips
    // (only 4 may go) + 1 high order-3 tip (kept).
    for (let i = 1; i <= 14; i++) {
      nodes.push({ id: i, parentId: i - 1, x: 50, y: 88 - i, area: 1, thickness: 2, isTip: false, order: 0 })
    }
    for (let i = 15; i <= 24; i++) {
      nodes.push({ id: i, parentId: 14, x: 40 + i, y: lowLine + 5, area: 1, thickness: 1, isTip: true, order: 3 })
    }
    nodes.push({ id: 25, parentId: 14, x: 50, y: lowLine - 20, area: 1, thickness: 1, isTip: true, order: 3 })
    const removed = shedWeakTwigs(nodes, canopy)
    expect(removed).toBe(MAX_SHED_PER_GROWTH)
    expect(nodes.length).toBe(26 - MAX_SHED_PER_GROWTH)
    expect(nodes.some((n) => n.id === 25)).toBe(true)
  })

  it('leaves small trees alone', () => {
    const nodes: GrowthNode[] = [
      { id: 0, parentId: null, x: 50, y: 88, area: 1, thickness: 2, isTip: false, order: 0 },
      { id: 1, parentId: 0, x: 50, y: 80, area: 1, thickness: 1, isTip: true, order: 3 },
    ]
    expect(shedWeakTwigs(nodes, getSpeciesCanopy('oak'))).toBe(0)
    expect(nodes.length).toBe(2)
  })
})

describe('leaf families and clusters', () => {
  it('maps every species to a family', () => {
    const families = new Set(SPECIES.map((sp) => leafFamilyFor(sp.id)))
    expect(families.has('needle')).toBe(true)
    expect(families.has('lance')).toBe(true)
    expect(families.has('blossom')).toBe(true)
    expect(families.has('broadleaf')).toBe(true)
    expect(leafFamilyFor('pine')).toBe('needle')
    expect(leafFamilyFor('bamboo')).toBe('lance')
    expect(leafFamilyFor('sakura')).toBe('blossom')
    expect(leafFamilyFor('oak')).toBe('broadleaf')
  })

  it('derives bounded deterministic clusters with spread angles', () => {
    const grown = advanceTreeToStage(createNewTree('oak', 99), 8, 8).state
    const a = deriveLeafClusters(grown.nodes, grown.seed, grown.growthStage, 'oak')
    const b = deriveLeafClusters(grown.nodes, grown.seed, grown.growthStage, 'oak')
    expect(a).toEqual(b)
    expect(a.length).toBeGreaterThan(0)
    expect(a.length).toBeLessThanOrEqual(MAX_LEAF_MARKS)
    // Petiole gap: leaflet centers sit off their tips.
    const byId = new Map(grown.nodes.map((n) => [n.id, n]))
    for (const m of a.slice(0, 20)) {
      const tip = byId.get(m.tipId)
      expect(tip).toBeDefined()
      expect(Math.hypot(m.x - tip!.x, m.y - tip!.y)).toBeGreaterThan(0.5)
      expect(m.shade).toBeGreaterThanOrEqual(0.85)
      expect(m.shade).toBeLessThanOrEqual(1.15)
    }
    // Golden-angle spread: leaflets of one tip face different directions.
    const tipGroups = new Map<number, number[]>()
    for (const m of a) {
      const list = tipGroups.get(m.tipId) ?? []
      list.push(m.angle)
      tipGroups.set(m.tipId, list)
    }
    const multi = [...tipGroups.values()].find((angles) => angles.length >= 3)
    expect(multi).toBeDefined()
    const span = Math.max(...multi!) - Math.min(...multi!)
    expect(span).toBeGreaterThan(1)
  })

  it('is empty for seeds and stage-0 trees', () => {
    const seed = createNewTree('oak', 99)
    expect(deriveLeafClusters(seed.nodes, seed.seed, 0, 'oak')).toEqual([])
  })
})

describe('legacy order sanitize', () => {
  beforeEach(() => {
    localStorage.clear()
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
  })

  it('derives orders for pre-order saves', () => {
    const clean = sanitizeTree({
      species: 'oak',
      seed: 1,
      rngCursor: 0,
      growthStage: 2,
      maxGrowthStage: 10,
      isFullyGrown: false,
      nodes: [
        { id: 0, parentId: null, x: 50, y: 88, area: 2, thickness: 2, isTip: false },
        { id: 1, parentId: 0, x: 50, y: 80, area: 1, thickness: 1, isTip: false },
        { id: 2, parentId: 1, x: 48, y: 72, area: 1, thickness: 1, isTip: true },
      ],
      points: [{ x: 50, y: 30, alive: true, type: 'crown' }],
    })
    expect(clean).not.toBeNull()
    const byId = new Map(clean!.nodes.map((n) => [n.id, n]))
    expect(byId.get(0)!.order).toBe(0)
    for (const n of clean!.nodes) {
      expect(n.order).toBeGreaterThanOrEqual(0)
      expect(n.order).toBeLessThanOrEqual(3)
    }
  })

  it('keeps valid stored orders', () => {
    const clean = sanitizeTree({
      species: 'oak',
      seed: 1,
      rngCursor: 0,
      growthStage: 2,
      maxGrowthStage: 10,
      isFullyGrown: false,
      nodes: [
        { id: 0, parentId: null, x: 50, y: 88, area: 2, thickness: 2, isTip: false, order: 0 },
        { id: 1, parentId: 0, x: 50, y: 80, area: 1, thickness: 1, isTip: true, order: 1 },
      ],
      points: [{ x: 50, y: 30, alive: true, type: 'crown' }],
    })
    expect(clean!.nodes.find((n) => n.id === 1)!.order).toBe(1)
  })
})
