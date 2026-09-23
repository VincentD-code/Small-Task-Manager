import { describe, it, expect, beforeEach } from 'vitest'
import { useTreeGrowthStore } from './treeGrowthStore'
import { SCA_STEPS_PER_GROWTH } from '../engine/tree-growth'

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

  it('advance plants a fresh tree when the species changes', () => {
    useTreeGrowthStore.getState().advance('oak', 6, SCA_STEPS_PER_GROWTH)
    useTreeGrowthStore.getState().advance('willow', 0, SCA_STEPS_PER_GROWTH)
    const tree = useTreeGrowthStore.getState().tree!
    expect(tree.species).toBe('willow')
    expect(tree.growthStage).toBe(0)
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