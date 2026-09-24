import { describe, it, expect, beforeEach } from 'vitest'
import {
  advanceTreeToStage,
  createNewTree,
  deriveAdornments,
  getSpeciesCanopy,
  MAX_ADORNMENTS,
} from './tree-growth'
import { SPECIES } from '../lib/species'
import { useCollectionStore } from '../store/collectionStore'
import { useTreeGrowthStore } from '../store/treeGrowthStore'

describe('species adornment table', () => {
  it('every known species has an adornment entry', () => {
    for (const sp of SPECIES) {
      const canopy = getSpeciesCanopy(sp.id)
      expect(canopy.adornment).toBeDefined()
      expect(canopy.adornment.density).toBeGreaterThanOrEqual(0)
      expect(canopy.adornment.density).toBeLessThanOrEqual(1)
    }
  })

  it('flowering and fruiting species exist on both sides', () => {
    const kinds = new Set(SPECIES.map((sp) => getSpeciesCanopy(sp.id).adornment.kind))
    expect(kinds.has('blossom')).toBe(true)
    expect(kinds.has('berry') || kinds.has('samara')).toBe(true)
  })
})

describe('deriveAdornments', () => {
  it('returns nothing before stage 4 or for seed trees', () => {
    const tree = createNewTree('sakura', 42)
    expect(deriveAdornments(tree.nodes, tree.seed, 0, 'sakura')).toEqual([])
    const grown = advanceTreeToStage(tree, 3, 5).state
    expect(deriveAdornments(grown.nodes, grown.seed, grown.growthStage, 'sakura')).toEqual([])
  })

  it('is deterministic for the same seed', () => {
    const a = advanceTreeToStage(createNewTree('sakura', 99), 8, 5).state
    const b = advanceTreeToStage(createNewTree('sakura', 99), 8, 5).state
    expect(deriveAdornments(a.nodes, a.seed, a.growthStage, 'sakura')).toEqual(
      deriveAdornments(b.nodes, b.seed, b.growthStage, 'sakura'),
    )
  })

  it('ramps density with maturity and caps output', () => {
    const grown = advanceTreeToStage(createNewTree('lotus', 7), 10, 5).state
    const early = deriveAdornments(grown.nodes, grown.seed, 5, 'lotus')
    const late = deriveAdornments(grown.nodes, grown.seed, 10, 'lotus')
    expect(late.length).toBeGreaterThanOrEqual(early.length)
    expect(late.length).toBeLessThanOrEqual(MAX_ADORNMENTS)
    expect(late.length).toBeGreaterThan(0)
  })

  it('mutation adornment overrides a barren species', () => {
    const grown = advanceTreeToStage(createNewTree('oak', 11), 8, 5).state
    expect(deriveAdornments(grown.nodes, grown.seed, grown.growthStage, 'oak')).toEqual([])
    const withMoon = deriveAdornments(grown.nodes, grown.seed, grown.growthStage, 'oak', {
      kind: 'blossom',
      density: 0.45,
      color: 0xe8f4ff,
    })
    expect(withMoon.length).toBeGreaterThan(0)
  })
})

describe('reproductive collections', () => {
  beforeEach(() => {
    localStorage.clear()
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
    useCollectionStore.setState({ entries: [] })
  })

  it('archiving a fully-grown flowering tree unlocks flowers', () => {
    // Deterministic seed (store.advance uses a random seed). Sakura exhausts
    // its points around stage 6 — maturity means fully grown, not stage 8.
    const grown = advanceTreeToStage(createNewTree('sakura', 99), 10, 5).state
    expect(grown.isFullyGrown).toBe(true)
    useTreeGrowthStore.setState({ tree: grown, archive: [], generation: 0 })
    useTreeGrowthStore.getState().archiveAndReset('oak')
    expect(useCollectionStore.getState().isUnlocked('flowers', 'sakura')).toBe(true)
  })

  it('archiving before stage 8 unlocks nothing', () => {
    useTreeGrowthStore.getState().advance('sakura', 5, 5)
    useTreeGrowthStore.getState().archiveAndReset('oak')
    expect(useCollectionStore.getState().isUnlocked('flowers', 'sakura')).toBe(false)
  })
})
