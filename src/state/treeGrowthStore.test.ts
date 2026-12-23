import { describe, it, expect, beforeEach } from 'vitest'
import { deriveMissingOrders, sanitizeTree, useTreeGrowthStore } from './treeGrowthStore'
import { createNewTree, SCA_STEPS_PER_GROWTH } from '../engine/tree-growth'

describe('treeGrowthStore', () => {
  beforeEach(() => {
    localStorage.clear()
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
  })

  it('advance creates a tree and grows it to the target stage', () => {
    const store = useTreeGrowthStore.getState()
    expect(store.tree).toBeNull()

    store.advance('oak', 5, SCA_STEPS_PER_GROWTH)
    const tree = useTreeGrowthStore.getState().tree
    expect(tree).not.toBeNull()
    expect(tree!.species).toBe('oak')
    expect(tree!.growthStage).toBe(5)
    expect(tree!.nodes.length).toBeGreaterThan(1)
  })

  it('advance does not regrow when already at or past the target stage', () => {
    useTreeGrowthStore.getState().advance('oak', 4, SCA_STEPS_PER_GROWTH)
    const at4 = useTreeGrowthStore.getState().tree!.nodes.length

    useTreeGrowthStore.getState().advance('oak', 4, SCA_STEPS_PER_GROWTH)
    expect(useTreeGrowthStore.getState().tree!.nodes.length).toBe(at4)
  })

  it('advance archives the grown tree when the species changes', () => {
    useTreeGrowthStore.getState().advance('oak', 6, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().advance('willow', 0, SCA_STEPS_PER_GROWTH)
    const state = useTreeGrowthStore.getState()
    expect(state.tree!.species).toBe('willow')
    expect(state.tree!.growthStage).toBe(0)
    // Grown oak must reach the Spirit Garden instead of being dropped.
    expect(state.archive.length).toBe(1)
    expect(state.archive[0].species).toBe('oak')
    expect(state.generation).toBe(1)
  })

  it('advance with species change at seed stage does not inflate generation', () => {
    useTreeGrowthStore.getState().advance('oak', 0, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().advance('willow', 0, SCA_STEPS_PER_GROWTH)
    const state = useTreeGrowthStore.getState()
    expect(state.archive.length).toBe(0)
    expect(state.generation).toBe(0)
  })

  it('archiveAndReset at seed stage does not bump generation', () => {
    useTreeGrowthStore.getState().advance('oak', 0, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().archiveAndReset('maple')
    const state = useTreeGrowthStore.getState()
    expect(state.archive.length).toBe(0)
    expect(state.generation).toBe(0)
    expect(state.tree!.species).toBe('maple')
  })

  it('archiveAndReset archives the grown tree and plants a fresh seed', () => {
    useTreeGrowthStore.getState().advance('oak', 8, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().archiveAndReset('maple')

    const state = useTreeGrowthStore.getState()
    expect(state.archive.length).toBe(1)
    expect(state.archive[0].species).toBe('oak')
    expect(state.archive[0].generation).toBe(0)
    expect(state.archive[0].finalGrowthStage).toBeGreaterThanOrEqual(1)
    expect(state.archive[0].finalGrowthStage).toBeLessThanOrEqual(8)
    expect(state.archive[0].nodes.length).toBeGreaterThan(1)
    expect(state.tree!.species).toBe('maple')
    expect(state.tree!.growthStage).toBe(0)
    expect(state.generation).toBe(1)
  })

  it('clear resets everything', () => {
    useTreeGrowthStore.getState().advance('oak', 3, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().archiveAndReset('pine')
    useTreeGrowthStore.getState().clear()

    const state = useTreeGrowthStore.getState()
    expect(state.tree).toBeNull()
    expect(state.archive).toEqual([])
    expect(state.generation).toBe(0)
  })
})

describe('sanitizeTree hardening', () => {
  it('drops duplicate ids and repairs dangling parents', () => {
    const base = createNewTree('oak', 42)
    const dup = { ...base.nodes[0] }
    const raw = {
      ...base,
      nodes: [...base.nodes, dup, { id: 999, parentId: 12345, x: 50, y: 50, area: 1, thickness: 1, isTip: true }],
    }
    const clean = sanitizeTree(raw)
    expect(clean).not.toBeNull()
    const ids = clean!.nodes.map((n) => n.id)
    expect(new Set(ids).size).toBe(ids.length)
    const byId = new Map(clean!.nodes.map((n) => [n.id, n]))
    for (const n of clean!.nodes) {
      if (n.parentId !== null) expect(byId.has(n.parentId)).toBe(true)
    }
  })

  it('breaks parent cycles instead of hanging', () => {
    const raw = {
      version: 1,
      species: 'oak',
      seed: 1,
      rngCursor: 1,
      growthStage: 0,
      maxGrowthStage: 10,
      isFullyGrown: false,
      nodes: [
        { id: 0, parentId: 1, x: 50, y: 88, area: 1, thickness: 1, isTip: false },
        { id: 1, parentId: 0, x: 50, y: 80, area: 1, thickness: 1, isTip: false },
      ],
      points: [{ x: 50, y: 30, alive: true, type: 'crown' as const }],
    }
    const clean = sanitizeTree(raw)
    expect(clean).not.toBeNull()
    // At least one link must have been re-rooted to break the cycle.
    expect(clean!.nodes.some((n) => n.parentId === null)).toBe(true)
  })

  it('caps oversized nodes arrays', () => {
    const base = createNewTree('oak', 7)
    const big = Array.from({ length: 6000 }, (_, i) => ({
      id: i,
      parentId: i === 0 ? null : i - 1,
      x: 50,
      y: 88,
      area: 1,
      thickness: 1,
      isTip: i === 5999,
    }))
    const clean = sanitizeTree({ ...base, nodes: big })
    expect(clean).not.toBeNull()
    expect(clean!.nodes.length).toBeLessThanOrEqual(5000)
  })

  it('refuses payloads from a newer inner-tree schema', () => {
    const base = createNewTree('grove', 7)
    expect(sanitizeTree({ ...base, version: 999 })).toBeNull()
    expect(sanitizeTree({ ...base, version: 1 })).not.toBeNull()
  })
})
describe('archive branch order (schema v5)', () => {
  beforeEach(() => {
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
  })

  it('archived nodes keep the live tree branch orders', () => {
    useTreeGrowthStore.getState().advance('grove', 6, SCA_STEPS_PER_GROWTH)
    const live = useTreeGrowthStore.getState().tree!.nodes
    useTreeGrowthStore.getState().startNewSeason()
    const archived = useTreeGrowthStore.getState().archive[0].nodes
    expect(archived.map((n) => n.order)).toEqual(live.map((n) => n.order))
    expect(archived.some((n) => n.order > 0)).toBe(true)
  })

  it('migrating a v4 archive (no order) derives orders by depth', () => {
    const opts = useTreeGrowthStore.persist.getOptions()
    const v4 = {
      tree: null,
      generation: 1,
      archive: [
        {
          seed: 7,
          generation: 0,
          species: 'grove',
          fruits: [],
          finalGrowthStage: 3,
          archivedAt: 1,
          nodes: [
            { id: 0, parentId: null, x: 50, y: 88, thickness: 3 },
            { id: 1, parentId: 0, x: 50, y: 70, thickness: 2 },
            { id: 2, parentId: 1, x: 45, y: 60, thickness: 1 },
            { id: 3, parentId: 2, x: 40, y: 50, thickness: 1 },
            { id: 4, parentId: 3, x: 35, y: 45, thickness: 1 },
          ],
        },
      ],
    }
    const migrated = opts.migrate!(v4, 4) as unknown as { archive: { nodes: { order: number }[] }[] }
    expect(migrated.archive[0].nodes.map((n) => n.order)).toEqual([0, 1, 2, 3, 3])
  })

  it('keeps persisted orders and clamps tampered ones', () => {
    const opts = useTreeGrowthStore.persist.getOptions()
    const migrated = opts.migrate!(
      {
        archive: [
          {
            nodes: [
              { id: 0, parentId: null, x: 50, y: 88, thickness: 3, order: 0 },
              { id: 1, parentId: 0, x: 50, y: 70, thickness: 2, order: 0 },
              { id: 2, parentId: 1, x: 45, y: 60, thickness: 1, order: 99 },
            ],
          },
        ],
      },
      5,
    ) as unknown as { archive: { nodes: { order: number }[] }[] }
    expect(migrated.archive[0].nodes.map((n) => n.order)).toEqual([0, 0, 3])
  })

  it('deriveMissingOrders handles forests and orphans', () => {
    const nodes = [
      { id: 0, parentId: null, order: NaN },
      { id: 1, parentId: 0, order: NaN },
      { id: 5, parentId: null, order: 0 },
      { id: 6, parentId: 5, order: NaN },
      { id: 9, parentId: 42, order: NaN },
    ]
    expect(deriveMissingOrders(nodes).map((n) => n.order)).toEqual([0, 1, 0, 1, 3])
  })
})

describe('species unlocks in the store', () => {
  beforeEach(() => {
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0, unlockedSpecies: ['grove'] })
  })

  it('unlockSpecies is monotonic and reports only new ids', () => {
    const s = useTreeGrowthStore.getState()
    expect(s.unlockSpecies(['grove', 'maple', 'bogus'])).toEqual(['maple'])
    expect(useTreeGrowthStore.getState().unlockSpecies(['maple'])).toEqual([])
    expect(useTreeGrowthStore.getState().unlockedSpecies).toEqual(['grove', 'maple'])
  })

  it('startNewSeason plants an unlocked species, and grove for a locked one', () => {
    useTreeGrowthStore.getState().grow(4)
    useTreeGrowthStore.getState().startNewSeason([], 'redwood')
    expect(useTreeGrowthStore.getState().tree!.species).toBe('grove')
    useTreeGrowthStore.getState().unlockSpecies(['pine'])
    useTreeGrowthStore.getState().grow(4)
    useTreeGrowthStore.getState().startNewSeason([], 'pine')
    expect(useTreeGrowthStore.getState().tree!.species).toBe('pine')
  })

  it('grow keeps the season species and never archives it', () => {
    useTreeGrowthStore.getState().unlockSpecies(['pine'])
    useTreeGrowthStore.getState().grow(2)
    useTreeGrowthStore.getState().startNewSeason([], 'pine')
    const before = useTreeGrowthStore.getState().archive.length
    useTreeGrowthStore.getState().grow(5)
    const s = useTreeGrowthStore.getState()
    expect(s.tree!.species).toBe('pine')
    expect(s.tree!.growthStage).toBeGreaterThanOrEqual(1)
    expect(s.archive.length).toBe(before)
    const stage = s.tree!.growthStage
    useTreeGrowthStore.getState().grow(stage) // no-op when already there
    expect(useTreeGrowthStore.getState().tree).toBe(s.tree)
  })

  it('migrate sanitizes persisted unlocks; clear resets them', () => {
    const opts = useTreeGrowthStore.persist.getOptions()
    const m = opts.migrate!({ unlockedSpecies: ['sakura', 'x'] }, 4) as unknown as { unlockedSpecies: string[] }
    expect(m.unlockedSpecies).toEqual(['grove', 'sakura'])
    useTreeGrowthStore.getState().unlockSpecies(['maple'])
    useTreeGrowthStore.getState().clear()
    expect(useTreeGrowthStore.getState().unlockedSpecies).toEqual(['grove'])
  })

  it('v10: carryPoints migrates to 0 from older saves and is clamped', () => {
    const opts = useTreeGrowthStore.persist.getOptions()
    const old = opts.migrate!({ generation: 2 }, 9) as unknown as { carryPoints: number }
    expect(old.carryPoints).toBe(0)
    const big = opts.migrate!({ carryPoints: 500 }, 9) as unknown as { carryPoints: number }
    expect(big.carryPoints).toBe(16)
    const bad = opts.migrate!({ carryPoints: 'lots' }, 9) as unknown as { carryPoints: number }
    expect(bad.carryPoints).toBe(0)
  })

  it('v11: reflections migrate to {} and set/clear per week', () => {
    const opts = useTreeGrowthStore.persist.getOptions()
    const old = opts.migrate!({ generation: 1 }, 10) as unknown as { reflections: Record<string, string> }
    expect(old.reflections).toEqual({})
    useTreeGrowthStore.getState().setReflection('2026-12-21', '  A calm week ')
    expect(useTreeGrowthStore.getState().reflections).toEqual({ '2026-12-21': 'A calm week' })
    useTreeGrowthStore.getState().setReflection('2026-12-21', '   ')
    expect(useTreeGrowthStore.getState().reflections).toEqual({})
  })

  it('v12: the season goal moves into the archive when the season ends', () => {
    const opts = useTreeGrowthStore.persist.getOptions()
    const old = opts.migrate!({ generation: 1, archive: [] }, 11) as unknown as { seasonGoal: unknown }
    expect(old.seasonGoal).toBeNull()
    useTreeGrowthStore.getState().clear()
    useTreeGrowthStore.getState().grow(4)
    useTreeGrowthStore.getState().setSeasonGoal({ name: ' Exam block GEE ', endDay: '2027-02-12' })
    expect(useTreeGrowthStore.getState().seasonGoal).toEqual({ name: 'Exam block GEE', endDay: '2027-02-12' })
    useTreeGrowthStore.getState().startNewSeason([], 'grove')
    expect(useTreeGrowthStore.getState().archive[0].goal).toEqual({ name: 'Exam block GEE', endDay: '2027-02-12' })
    expect(useTreeGrowthStore.getState().seasonGoal).toBeNull()
  })
})
