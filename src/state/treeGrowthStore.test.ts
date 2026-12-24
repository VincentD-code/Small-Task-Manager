import { describe, it, expect, beforeEach } from 'vitest'
import { sanitizeTree, useTreeGrowthStore, type ArchivedTree, type TreeState } from './treeGrowthStore'

const store = () => useTreeGrowthStore.getState()
const fruit = (id: string, difficulty: number) => ({
  id, taskId: id, taskName: `Task ${id}`, difficulty: difficulty as 1, completedAt: '2026-12-01T10:00:00.000Z',
})

describe('treeGrowthStore', () => {
  beforeEach(() => {
    localStorage.clear()
    store().clear()
  })

  it('grow plants a grove, only ever rises, and stops at World Tree', () => {
    expect(store().tree).toBeNull()
    store().grow(0)
    const seed = store().tree!.seed
    expect(store().tree).toMatchObject({ species: 'grove', grownPoints: 0 })
    store().grow(25)
    store().grow(4)
    expect(store().tree!.grownPoints).toBe(25)
    store().grow(NaN)
    expect(store().tree!.grownPoints).toBe(25)
    store().grow(763)
    expect(store().tree).toEqual({ species: 'grove', seed, grownPoints: 100 })
  })

  it('archiveAndReset archives a grown tree and plants a fresh seed', () => {
    store().grow(64)
    const seed = store().tree!.seed
    store().archiveAndReset('maple')
    expect(store().archive).toHaveLength(1)
    expect(store().archive[0]).toMatchObject({ seed, species: 'grove', generation: 0, finalPoints: 64, finalGrowthStage: 8 })
    expect(store().tree).toMatchObject({ species: 'maple', grownPoints: 0 })
    expect(store().generation).toBe(1)
  })

  it('a seed that never sprouted is replanted, not archived', () => {
    store().grow(0)
    store().archiveAndReset('maple')
    expect(store().archive).toEqual([])
    expect(store().generation).toBe(0)
    expect(store().tree!.species).toBe('maple')
  })

  it('archives the carry with its season, so its fruits keep their branches', () => {
    useTreeGrowthStore.setState({ carryPoints: 9 })
    store().grow(9)
    store().startNewSeason([fruit('a', 7)])
    expect(store().archive[0]).toMatchObject({ carry: 9, finalPoints: 16, finalGrowthStage: 4 })
    expect(store().carryPoints).toBe(0)
  })
})

describe('schema v13: trees are species + seed + growth', () => {
  const migrate = (state: unknown, version = 12) =>
    useTreeGrowthStore.persist.getOptions().migrate!(state, version) as unknown as { tree: TreeState | null; archive: ArchivedTree[]; generation: number }
  const nodes = [
    { id: 0, parentId: null, x: 50, y: 88, thickness: 3, order: 0 },
    { id: 1, parentId: 0, x: 50, y: 70, thickness: 2, order: 0 },
  ]

  it('a v12 live tree keeps species, seed and stage, and drops its nodes', () => {
    const m = migrate({ tree: { version: 1, species: 'maple', seed: 1482577893, rngCursor: 5, growthStage: 9, nodes, points: [] }, archive: [], generation: 2 })
    expect(m.tree).toEqual({ species: 'maple', seed: 1482577893, grownPoints: 81 })
    expect(m.generation).toBe(2)
  })

  it('a v12 archive gets its final points from its fruits, at least its stage, at most 100', () => {
    const entry = (over: object) => ({ seed: 7, generation: 0, species: 'pine', fruits: [], finalGrowthStage: 3, archivedAt: 5, nodes, ...over })
    const m = migrate({
      archive: [
        entry({ fruits: [fruit('a', 10), fruit('b', 4)] }),
        entry({ finalGrowthStage: 6, goal: { name: 'Exams', endDay: '2027-02-12' } }),
        entry({ finalGrowthStage: 10, fruits: Array.from({ length: 15 }, (_, i) => fruit(`f${i}`, 10)) }),
      ],
    })
    expect(m.archive.map((a) => a.finalPoints)).toEqual([14, 36, 100])
    expect(m.archive.map((a) => a.finalGrowthStage)).toEqual([3, 6, 10])
    expect(m.archive.every((a) => a.carry === 0 && !('nodes' in a) && a.seed === 7 && a.species === 'pine')).toBe(true)
    expect(m.archive[0].fruits).toHaveLength(2)
    expect(m.archive[1].goal).toEqual({ name: 'Exams', endDay: '2027-02-12' })
  })

  it('a v13 save loads back unchanged', async () => {
    store().clear()
    store().grow(30)
    store().startNewSeason([fruit('a', 8)])
    store().grow(12)
    const before = { tree: store().tree, archive: store().archive }
    const raw = localStorage.getItem('tree-growth-store')!
    expect(raw).not.toContain('nodes')
    expect(migrate(JSON.parse(raw).state)).toMatchObject(before)
    await useTreeGrowthStore.persist.rehydrate()
    expect(store()).toMatchObject(before)
  })

  it('repairs tampered values and refuses a newer schema', () => {
    expect(sanitizeTree(null)).toBeNull()
    expect(sanitizeTree({ species: 'grove' })).toBeNull()
    expect(sanitizeTree({ seed: -1, species: 'constructor', grownPoints: 1e9 })).toEqual({ species: 'grove', seed: 4294967295, grownPoints: 100 })
    expect(sanitizeTree({ seed: 3, species: 'oak', grownPoints: 'x', growthStage: -4 })).toEqual({ species: 'oak', seed: 3, grownPoints: 0 })
    expect(migrate({ archive: ['junk', {}, { seed: 1, finalPoints: -5, carry: 99 }] }).archive).toMatchObject([{ finalPoints: 16, carry: 16 }])
    expect(migrate({ tree: { seed: 1 }, generation: 4 }, 99)).toMatchObject({ tree: null, generation: 0 })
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
    expect(s.tree!.grownPoints).toBe(5)
    expect(s.archive.length).toBe(before)
    useTreeGrowthStore.getState().grow(5) // no-op when already there
    useTreeGrowthStore.getState().grow(3) // never shrinks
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

describe('schema v14: backgrounds', () => {
  const migrate = (state: unknown, version = 13) =>
    useTreeGrowthStore.persist.getOptions().migrate!(state, version) as unknown as { scene: string; unlockedScenes: string[]; archive: ArchivedTree[] }

  beforeEach(() => {
    localStorage.clear()
    store().clear()
  })

  it('older saves and their Grove start in the meadow', () => {
    const m = migrate({ tree: { species: 'maple', seed: 5, grownPoints: 30 }, archive: [{ seed: 9, species: 'pine', finalPoints: 40, finalGrowthStage: 6, archivedAt: 1 }] })
    expect(m.scene).toBe('meadow')
    expect(m.unlockedScenes).toEqual(['meadow'])
    expect(m.archive[0].scene).toBe('meadow')
  })

  it('repairs unknown and locked backgrounds', () => {
    expect(migrate({ scene: 'moon', unlockedScenes: ['beach', 'atlantis', 3] }, 14)).toMatchObject({ scene: 'meadow', unlockedScenes: ['meadow', 'beach'] })
    expect(migrate({ scene: 'beach', unlockedScenes: ['beach'] }, 14).scene).toBe('beach')
  })

  it('shows only unlocked backgrounds, and a season keeps the one it ended in', () => {
    store().setScene('beach')
    expect(store().scene).toBe('meadow')
    expect(store().unlockScenes(['beach', 'atlantis'])).toEqual(['beach'])
    expect(store().unlockScenes(['beach'])).toEqual([])
    store().setScene('beach')
    store().grow(20)
    store().startNewSeason([fruit('a', 5)])
    store().setScene('meadow')
    expect(store().archive[0].scene).toBe('beach')
    expect(store().scene).toBe('meadow')
  })
})
