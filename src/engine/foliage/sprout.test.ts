import { describe, expect, it } from 'vitest'
import { MAX_SPROUT_LEAVES, sproutGeometry, sproutSpec } from './sprout'
import { SPECIES } from '../growth/species-registry'
import { deriveLeafClusters, saplingLeafScale } from './leaves'
import { advanceTreeToStage, createNewTree } from '../tree-growth'

const playable = Object.entries(SPECIES).filter(([, d]) => !d.legacy).map(([id]) => id)

describe('species seedlings (I-V6)', () => {
  it('every playable species has its own seedling', () => {
    const recipes = playable.map((id) => JSON.stringify(sproutSpec(id)))
    expect(new Set(recipes).size).toBe(playable.length)
  })

  it('keeps the leaf cap and finite geometry for every species, legacy included', () => {
    for (const id of [...Object.keys(SPECIES), 'unknown-species']) {
      const geo = sproutGeometry(id, 4, 10, 5)
      expect(geo.leaves.length).toBeGreaterThan(0)
      expect(geo.leaves.length).toBeLessThanOrEqual(MAX_SPROUT_LEAVES)
      for (const l of geo.leaves) expect(l.points.every(Number.isFinite)).toBe(true)
      // The stem grows up out of the seed.
      expect(geo.stem.y1).toBeLessThan(geo.stem.y0)
    }
  })

  it('signatures: conifer needles, willow hangs, blossom buds, a stout baobab', () => {
    expect(sproutSpec('pine').leaves.every((l) => l.wid < 0.2)).toBe(true)
    expect(sproutSpec('willow').leaves.every((l) => Math.abs(l.tilt) > Math.PI / 2)).toBe(true)
    expect(sproutSpec('sakura').bud?.color).toBe(SPECIES.sakura.colors.leaf)
    expect(sproutSpec('baobab').stemWidth).toBeGreaterThan(sproutSpec('grove').stemWidth)
  })
})

describe('sapling leaves (I-V6)', () => {
  it('young trees carry larger leaves, full-grown ones are unchanged', () => {
    expect(saplingLeafScale(1)).toBeGreaterThan(saplingLeafScale(2))
    expect(saplingLeafScale(2)).toBeGreaterThan(1)
    expect(saplingLeafScale(3)).toBe(1)
    expect(saplingLeafScale(0)).toBe(1)
  })

  it('stage-1 leaflets are larger than the same anchors would get at stage 3', () => {
    const tree = advanceTreeToStage(createNewTree('grove', 5), 1).state
    const young = deriveLeafClusters(tree.nodes, tree.seed, 1, 'grove')
    const asOld = deriveLeafClusters(tree.nodes, tree.seed, 3, 'grove')
    expect(young.length).toBeGreaterThan(0)
    expect(young[0].len).toBeCloseTo(asOld[0].len * saplingLeafScale(1))
  })
})
