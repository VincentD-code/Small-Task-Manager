import { describe, it, expect, beforeEach } from 'vitest'
import { useFruitStore } from './fruitStore'
import { useTreeGrowthStore } from './treeGrowthStore'
import { GROVE_SPECIES, SCA_STEPS_PER_GROWTH } from '../engine/tree-growth'
import { growthPointsFor, targetStageForFruits } from '../engine/task-ornaments'
import type { Difficulty } from '../domain/types'

/**
 * Locks the weighted core loop: completions → growth points → canopy stage
 * (quadratic thresholds, diminishing returns) → manual season → Grove
 * archive with fruit snapshot.
 */
describe('task-tree loop', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
  })

  function complete(taskId: string, difficulty: Difficulty, day: string): void {
    useFruitStore.getState().addFruit({
      taskId,
      taskName: `Task ${taskId}`,
      difficulty,
      completedAt: `2026-03-${day}T00:00:00.000Z`,
    })
    const fruits = useFruitStore.getState().fruits
    useTreeGrowthStore.getState().advance(GROVE_SPECIES, targetStageForFruits(fruits), SCA_STEPS_PER_GROWTH)
  }

  it('the first completion completes the Sprout', () => {
    complete('t0', 1, '01')
    const fruits = useFruitStore.getState().fruits
    expect(growthPointsFor(fruits)).toBe(1)
    expect(targetStageForFruits(fruits)).toBe(1)
    const tree = useTreeGrowthStore.getState().tree
    expect(tree?.species).toBe(GROVE_SPECIES)
    expect(tree?.growthStage).toBe(1)
    expect(tree!.nodes.length).toBeGreaterThan(1)
  })

  it('hard tasks advance faster than easy ones, late stages need many fruits', () => {
    // 4× D5 = 20 pts → stages 2, 3, 3, 4 (thresholds 1, 4, 9, 16):
    // the third D5 is honestly silent — diminishing returns.
    const seen: number[] = []
    for (let i = 1; i <= 4; i++) {
      complete(`m${i}`, 5, `0${i}`)
      seen.push(useTreeGrowthStore.getState().tree!.growthStage)
    }
    expect(seen).toEqual([2, 3, 3, 4])
    // 5× D1 = 5 more pts (25 total) → stage 5 (threshold 25).
    for (let i = 5; i <= 9; i++) complete(`e${i}`, 1, `${i}`)
    expect(useTreeGrowthStore.getState().tree!.growthStage).toBe(5)
    // A lone D1 no longer moves the canopy at stage 5 (needs 36).
    complete('stall', 1, '10')
    expect(useTreeGrowthStore.getState().tree!.growthStage).toBe(5)
    // 8× D10 = 80 more pts (106 total) → World Tree.
    for (let i = 11; i <= 18; i++) complete(`h${i}`, 10, `${i}`)
    expect(useTreeGrowthStore.getState().tree!.growthStage).toBe(10)
  })

  it('un-completing removes the fruit but never shrinks the tree', () => {
    complete('t0', 5, '01')
    const nodes = useTreeGrowthStore.getState().tree!.nodes.length
    useFruitStore.getState().removeLatestForTask('t0')
    expect(useFruitStore.getState().fruits.length).toBe(0)
    expect(useTreeGrowthStore.getState().tree!.nodes.length).toBe(nodes)
  })

  it('a new season archives the tree with its fruits and plants a fresh seed', () => {
    complete('t0', 9, '01')
    useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits)
    useFruitStore.getState().clear()
    const state = useTreeGrowthStore.getState()
    expect(state.archive.length).toBe(1)
    expect(state.archive[0].fruits.length).toBe(1)
    expect(state.generation).toBe(1)
    expect(state.tree!.growthStage).toBe(0)
    expect(useFruitStore.getState().fruits.length).toBe(0)
  })

  it('clearing fruits before the season archives an empty snapshot (order locked)', () => {
    complete('t0', 9, '01')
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
      complete(`s${s}`, 5, String(s + 1).padStart(2, '0'))
      useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits)
      useFruitStore.getState().clear()
    }
    const state = useTreeGrowthStore.getState()
    expect(state.archive.length).toBe(12)
    expect(state.generation).toBe(14)
  })
})
