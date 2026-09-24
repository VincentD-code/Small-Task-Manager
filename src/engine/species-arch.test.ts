import { describe, it, expect } from 'vitest'
import {
  advanceTreeToStage,
  createNewTree,
  deriveStrands,
  getSpeciesCanopy,
  growTree,
  MAX_STRANDS,
} from './tree-growth'
import { trunkProfileMult } from './tree-renderer'
import { SPECIES } from '../lib/species'

describe('growth architectures', () => {
  it('only bamboo uses culms; everything else colonizes', () => {
    for (const sp of SPECIES) {
      expect(getSpeciesCanopy(sp.id).architecture).toBe(sp.id === 'bamboo' ? 'culms' : 'colonize')
    }
  })

  it('bamboo grows a narrow towering stand through all 10 stages', () => {
    let tree = createNewTree('bamboo', 99)
    for (let stage = 1; stage <= 10; stage++) {
      tree = growTree(tree, 8).state
      expect(tree.growthStage).toBe(stage)
    }
    const xs = tree.nodes.map((n) => n.x)
    const ys = tree.nodes.map((n) => n.y)
    // Columnar: narrow spread...
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(45)
    // ...but tall: reaches the upper third of the world.
    expect(Math.min(...ys)).toBeLessThan(35)
    // Multiple order-0 culms from the root (not a single trunk blob).
    const culms = tree.nodes.filter((n) => n.parentId === 0 && n.order === 0)
    expect(culms.length).toBeGreaterThanOrEqual(3)
  })

  it('bamboo is deterministic', () => {
    const a = advanceTreeToStage(createNewTree('bamboo', 7), 8, 8).state
    const b = advanceTreeToStage(createNewTree('bamboo', 7), 8, 8).state
    expect(a.nodes).toEqual(b.nodes)
  })
})

describe('deriveStrands', () => {
  it('willow at stage 4+ grows bounded deterministic strands', () => {
    const grown = advanceTreeToStage(createNewTree('willow', 99), 8, 8).state
    const a = deriveStrands(grown.nodes, grown.seed, grown.growthStage, 'willow')
    const b = deriveStrands(grown.nodes, grown.seed, grown.growthStage, 'willow')
    expect(a).toEqual(b)
    expect(a.length).toBeGreaterThan(0)
    expect(a.length).toBeLessThanOrEqual(MAX_STRANDS)
    for (const m of a) {
      expect(m.len).toBeGreaterThanOrEqual(8)
      expect(m.len).toBeLessThanOrEqual(18)
    }
  })

  it('is empty for non-willow, young trees, and seeds', () => {
    const grown = advanceTreeToStage(createNewTree('oak', 99), 8, 8).state
    expect(deriveStrands(grown.nodes, grown.seed, grown.growthStage, 'oak')).toEqual([])
    const young = advanceTreeToStage(createNewTree('willow', 99), 3, 8).state
    expect(deriveStrands(young.nodes, young.seed, young.growthStage, 'willow')).toEqual([])
    const seed = createNewTree('willow', 99)
    expect(deriveStrands(seed.nodes, seed.seed, 0, 'willow')).toEqual([])
  })
})

describe('trunkProfileMult', () => {
  it('swells only baobab, peaking low on the trunk', () => {
    expect(trunkProfileMult('oak', 58)).toBe(1)
    expect(trunkProfileMult('baobab', 58)).toBeGreaterThan(2)
    expect(trunkProfileMult('baobab', 58)).toBeGreaterThan(trunkProfileMult('baobab', 80))
    expect(trunkProfileMult('baobab', 58)).toBeGreaterThan(trunkProfileMult('baobab', 20))
  })
})
