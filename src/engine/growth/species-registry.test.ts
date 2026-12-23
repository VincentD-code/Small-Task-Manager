import { describe, expect, it } from 'vitest'
import { SPECIES } from './species-registry'
import { getSpeciesCanopy, isKnownSpecies, leafFamilyFor, speciesColors } from './species'
import { SPECIES_LADDER } from '../../domain/species-unlocks'

describe('species registry', () => {
  it('has an entry, a canopy and non-legacy status for every unlockable species', () => {
    for (const { species } of SPECIES_LADDER) {
      expect(SPECIES[species], species).toBeDefined()
      expect(SPECIES[species].legacy, species).toBe(false)
      expect(SPECIES[species].canopy, species).toBeDefined()
    }
  })

  it('every non-legacy species is on the unlock ladder (no orphan rows)', () => {
    const ladder = new Set(SPECIES_LADDER.map((s) => s.species))
    for (const [id, def] of Object.entries(SPECIES)) if (!def.legacy) expect(ladder.has(id), id).toBe(true)
  })

  it('keeps legacy ids loadable and falls back to grove for unknown ones', () => {
    for (const id of ['oak', 'bamboo', 'bonsai', 'ginseng', 'lotus']) expect(isKnownSpecies(id)).toBe(true)
    expect(isKnownSpecies('nope')).toBe(false)
    expect(isKnownSpecies('constructor')).toBe(false)
    expect(speciesColors('nope')).toEqual(speciesColors('grove'))
    expect(leafFamilyFor('pine')).toBe('needle')
    expect(getSpeciesCanopy('oak')).toEqual(getSpeciesCanopy('grove'))
  })
})
