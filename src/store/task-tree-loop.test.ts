import { describe, it, expect, beforeEach } from 'vitest'
import { useFruitStore } from './fruitStore'
import { useTreeGrowthStore } from './treeGrowthStore'
import { GROVE_SPECIES, SCA_STEPS_PER_GROWTH } from '../engine/tree-growth'
import { FRUITS_PER_STAGE, targetStageForFruitCount } from '../engine/task-ornaments'

/**
 * Locks the new core loop: completions → fruits → canopy growth →
 * manual season → Grove archive with fruit snapshot.
 */
describe('task-tree loop', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
  })

  it('every completion grows the canopy one stage up to World Tree', () => {
    // Walkthrough: completions 1..11 through the real pipeline
    // (fruit → target stage → advance), locking the 1:1 growth curve:
    // every completion moves the canopy (never a silent one).
    for (let i = 1; i <= 11; i++) {
      useFruitStore.getState().addFruit({
        taskId: `w${i}`,
        taskName: `Walk ${i}`,
        difficulty: ((i % 10) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10,
        completedAt: `2026-02-${String(i).padStart(2, '0')}T00:00:00.000Z`,
      })
      const count = useFruitStore.getState().fruits.length
      expect(count).toBe(i)
      const stage = targetStageForFruitCount(count)
      expect(stage).toBe(Math.min(i, 10))
      useTreeGrowthStore.getState().advance(GROVE_SPECIES, stage, SCA_STEPS_PER_GROWTH)
      expect(useTreeGrowthStore.getState().tree?.growthStage).toBe(Math.min(i, 10))
    }
    expect(useTreeGrowthStore.getState().tree!.nodes.length).toBeGreaterThan(1)
  })

  it('1 fruit grows the canopy one stage', () => {
    for (let i = 0; i < FRUITS_PER_STAGE; i++) {
      useFruitStore.getState().addFruit({
        taskId: `t${i}`,
        taskName: `Task ${i}`,
        difficulty: ((i % 10) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10,
        completedAt: `2026-01-0${i + 1}T00:00:00.000Z`,
      })
    }
    const count = useFruitStore.getState().fruits.length
    expect(targetStageForFruitCount(count)).toBe(1)
    useTreeGrowthStore.getState().advance(GROVE_SPECIES, targetStageForFruitCount(count), SCA_STEPS_PER_GROWTH)
    const tree = useTreeGrowthStore.getState().tree
    expect(tree?.species).toBe(GROVE_SPECIES)
    expect(tree?.growthStage).toBe(1)
    expect(tree!.nodes.length).toBeGreaterThan(1)
  })

  it('un-completing removes the fruit but never shrinks the tree', () => {
    const store = useFruitStore.getState()
    for (let i = 0; i < FRUITS_PER_STAGE; i++) {
      store.addFruit({ taskId: `t${i}`, taskName: `T${i}`, difficulty: 5, completedAt: `2026-01-0${i + 1}T00:00:00.000Z` })
    }
    useTreeGrowthStore.getState().advance(GROVE_SPECIES, 1, SCA_STEPS_PER_GROWTH)
    const nodes = useTreeGrowthStore.getState().tree!.nodes.length
    useFruitStore.getState().removeLatestForTask('t0')
    expect(useFruitStore.getState().fruits.length).toBe(FRUITS_PER_STAGE - 1)
    expect(useTreeGrowthStore.getState().tree!.nodes.length).toBe(nodes)
  })

  it('a new season archives the tree with its fruits and plants a fresh seed', () => {
    const store = useFruitStore.getState()
    for (let i = 0; i < FRUITS_PER_STAGE; i++) {
      store.addFruit({ taskId: `t${i}`, taskName: `T${i}`, difficulty: 9, completedAt: `2026-01-0${i + 1}T00:00:00.000Z` })
    }
    useTreeGrowthStore.getState().advance(GROVE_SPECIES, 1, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits)
    useFruitStore.getState().clear()
    const state = useTreeGrowthStore.getState()
    expect(state.archive.length).toBe(1)
    expect(state.archive[0].fruits.length).toBe(FRUITS_PER_STAGE)
    expect(state.generation).toBe(1)
    expect(state.tree!.growthStage).toBe(0)
    expect(useFruitStore.getState().fruits.length).toBe(0)
  })

  it('clearing fruits before the season archives an empty snapshot (order locked)', () => {
    const store = useFruitStore.getState()
    for (let i = 0; i < FRUITS_PER_STAGE; i++) {
      store.addFruit({ taskId: `t${i}`, taskName: `T${i}`, difficulty: 9, completedAt: `2026-01-0${i + 1}T00:00:00.000Z` })
    }
    useTreeGrowthStore.getState().advance(GROVE_SPECIES, 1, SCA_STEPS_PER_GROWTH)
    // Wrong order: clear first, then archive — the snapshot is empty.
    useFruitStore.getState().clear()
    useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits)
    expect(useTreeGrowthStore.getState().archive[0].fruits).toEqual([])
  })

  it('a seed-stage season rollover archives nothing and keeps the season', () => {
    useTreeGrowthStore.getState().advance(GROVE_SPECIES, 0, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().startNewSeason([])
    const state = useTreeGrowthStore.getState()
    expect(state.archive).toEqual([])
    expect(state.generation).toBe(0)
  })

  it('the Grove keeps at most 12 seasons', () => {
    for (let s = 0; s < 14; s++) {
      useFruitStore.getState().addFruit({
        taskId: `s${s}`,
        taskName: `S${s}`,
        difficulty: 5,
        completedAt: `2026-01-${String(s + 1).padStart(2, '0')}T00:00:00.000Z`,
      })
      useTreeGrowthStore.getState().advance(GROVE_SPECIES, 1, SCA_STEPS_PER_GROWTH)
      useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits)
      useFruitStore.getState().clear()
    }
    const state = useTreeGrowthStore.getState()
    expect(state.archive.length).toBe(12)
    expect(state.generation).toBe(14)
  })
})
