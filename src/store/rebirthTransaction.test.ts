import { describe, it, expect, beforeEach } from 'vitest'
import { useCultivationStore } from './cultivationStore'
import { useQiStore } from './qiStore'
import { useRebirthStore } from './rebirthStore'
import { useTreeGrowthStore } from './treeGrowthStore'
import { useCollectionStore } from './collectionStore'
import { performRebirthTransaction, previewRebirth } from './rebirthTransaction'

function resetAll() {
  localStorage.clear()
  useCultivationStore.setState({
    progress: { realmRank: 5 as never, subLevel: 0, dantianQi: 1000, dantianCapacity: 1000, currentCap: 5, cycleQi: 500 },
  })
  useRebirthStore.setState({
    count: 0,
    spiritEssence: 0,
    currentSpecies: 'oak',
    currentMutations: [],
    statUpgrades: {
      realmCap: 0, qiAbsorption: 0, streakGrace: 0, subRealmGain: 0,
      mutationWeight: 0, insightRate: 0, luck: 0, rebirthEssence: 0, difficultyBonus: 0,
    },
  })
  useQiStore.setState({ inventory: { Fire: 2, Water: 1 } })
  useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
  useCollectionStore.setState({ entries: [] })
}

describe('rebirthTransaction', () => {
  beforeEach(resetAll)

  it('preview reflects essence + cap math', () => {
    const p = previewRebirth()
    expect(p.atCap).toBe(true)
    expect(p.essenceGain).toBeGreaterThan(0)
    expect(p.newCap).toBeGreaterThan(5)
  })

  it('performs full reset: essence, cap, qi cleared, tree archived', () => {
    useTreeGrowthStore.getState().advance('oak', 3)
    expect(useTreeGrowthStore.getState().tree).not.toBeNull()

    const result = performRebirthTransaction('pine')

    expect(result.species).toBe('pine')
    expect(result.newCap).toBeGreaterThan(5)
    expect(useRebirthStore.getState().count).toBe(1)
    expect(useRebirthStore.getState().spiritEssence).toBeGreaterThan(0)
    expect(useRebirthStore.getState().currentSpecies).toBe('pine')
    expect(useCultivationStore.getState().progress.currentCap).toBe(result.newCap)
    expect(useCultivationStore.getState().progress.cycleQi).toBe(0)
    expect(useCultivationStore.getState().progress.dantianQi).toBe(0)
    expect(Object.values(useQiStore.getState().inventory).every((v) => v === 0)).toBe(true)
    expect(useTreeGrowthStore.getState().generation).toBe(1)
    expect(useTreeGrowthStore.getState().archive.length).toBe(1)
    expect(useTreeGrowthStore.getState().tree?.species).toBe('pine')
  })

  it('throws when not at cap', () => {
    useCultivationStore.setState({
      progress: { realmRank: 1 as never, subLevel: 0, dantianQi: 0, dantianCapacity: 1000, currentCap: 5, cycleQi: 10 },
    })
    expect(() => performRebirthTransaction('oak')).toThrow()
  })

  it('throws on unknown species', () => {
    expect(() => performRebirthTransaction('not-a-tree')).toThrow()
  })
})
