import { describe, it, expect } from 'vitest'
import { rollMutations } from './mutations'

describe('rollMutations', () => {
  it('returns an empty array with no qi history', () => {
    const result = rollMutations([], 0)
    expect(result).toEqual([])
  })

  it('returns at least one mutation when qi history exists', () => {
    const result = rollMutations(['Fire', 'Fire', 'Lava'], 1)
    expect(result.length).toBeGreaterThanOrEqual(1)
  })

  it('prioritizes fire-related mutations with fire qi history', () => {
    const results = Array.from({ length: 50 }, () =>
      rollMutations(['Fire', 'Fire', 'Fire', 'Fire', 'Fire'], 2),
    )
    const fireMutations = results.flat().filter(m =>
      m.name.toLowerCase().includes('fire') ||
      m.name.toLowerCase().includes('ember') ||
      m.name.toLowerCase().includes('lava'),
    )
    expect(fireMutations.length).toBeGreaterThan(0)
  })

  it('higher mutation weight increases rare tiers', () => {
    const lowWeight = Array.from({ length: 100 }, () => rollMutations(['Chaos'], 0))
    const highWeight = Array.from({ length: 100 }, () => rollMutations(['Chaos'], 10))
    const lowLegendary = lowWeight.flat().filter(m => m.tier === 'legendary' || m.tier === 'mythic').length
    const highLegendary = highWeight.flat().filter(m => m.tier === 'legendary' || m.tier === 'mythic').length
    expect(highLegendary).toBeGreaterThanOrEqual(lowLegendary)
  })
})
