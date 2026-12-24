import { describe, expect, it } from 'vitest'
import { GROVE_SPECIES, LEGACY_PIXEL, PIXEL_RECIPES } from '../engine/pixel/recipes'
import {
  evaluateUnlocks,
  sanitizeUnlocked,
  SPECIES_LADDER,
  speciesName,
  speciesStatuses,
  unlockContextFrom,
  type SeasonSummary,
} from './species-unlocks'

const fruits = (n: number, difficulty = 5) => Array.from({ length: n }, () => ({ difficulty }))
const season = (stage: number, n = 0, difficulty = 5): SeasonSummary => ({ stage, fruits: fruits(n, difficulty) })

describe('species ladder', () => {
  it('starts at grove and the ladder and the recipes list the same species', () => {
    expect(SPECIES_LADDER[0].species).toBe(GROVE_SPECIES)
    expect(SPECIES_LADDER.map((m) => m.species).sort()).toEqual(Object.keys(PIXEL_RECIPES).sort())
    for (const id of Object.keys(LEGACY_PIXEL)) expect(SPECIES_LADDER.some((m) => m.species === id)).toBe(false)
    expect(new Set(SPECIES_LADDER.map((m) => m.species)).size).toBe(SPECIES_LADDER.length)
  })

  it('a fresh player has only grove', () => {
    expect(evaluateUnlocks(unlockContextFrom([], 0, { stage: 0, fruits: [] }))).toEqual(['grove'])
  })

  it('each milestone unlocks at its threshold, not before', () => {
    const at = (ctx: { seasonsArchived: number; seasons: SeasonSummary[] }) => new Set(evaluateUnlocks(ctx))
    expect(at({ seasonsArchived: 1, seasons: [season(3)] }).has('maple')).toBe(true)
    expect(at({ seasonsArchived: 0, seasons: [season(3, 24)] }).has('willow')).toBe(false)
    expect(at({ seasonsArchived: 0, seasons: [season(3, 25)] }).has('willow')).toBe(true)
    expect(at({ seasonsArchived: 0, seasons: [season(5)] }).has('pine')).toBe(false)
    expect(at({ seasonsArchived: 0, seasons: [season(6)] }).has('pine')).toBe(true)
    expect(at({ seasonsArchived: 0, seasons: [season(2, 4, 9), season(2, 4, 10)] }).has('cherry_blossom')).toBe(false)
    expect(at({ seasonsArchived: 0, seasons: [season(2, 5, 9)] }).has('cherry_blossom')).toBe(true)
    expect(at({ seasonsArchived: 3, seasons: [] }).has('juniper')).toBe(true)
    expect(at({ seasonsArchived: 0, seasons: [season(10)] }).has('redwood')).toBe(true)
    expect(at({ seasonsArchived: 0, seasons: [season(1, 100), season(1, 49)] }).has('baobab')).toBe(false)
    expect(at({ seasonsArchived: 0, seasons: [season(1, 100), season(1, 50)] }).has('baobab')).toBe(true)
    expect(at({ seasonsArchived: 0, seasons: [season(10), season(10), season(9)] }).has('sakura')).toBe(false)
    const six = Array.from({ length: 6 }, () => season(10))
    expect(at({ seasonsArchived: 6, seasons: six }).has('yggdrasil')).toBe(true)
  })

  it('statuses clamp progress and honour persisted unlocks', () => {
    const ctx = unlockContextFrom([], 0, { stage: 8, fruits: fruits(3) })
    const st = speciesStatuses(ctx, new Set(['grove', 'baobab']))
    const by = Object.fromEntries(st.map((s) => [s.species, s]))
    expect(by.pine).toMatchObject({ unlocked: true, value: 6 })
    expect(by.redwood).toMatchObject({ unlocked: false, value: 8, goal: 10 })
    expect(by.willow).toMatchObject({ unlocked: false, value: 3 })
    expect(by.baobab.unlocked).toBe(true) // persisted even though history no longer shows it
  })

  it('context counts the archive and the current season', () => {
    const ctx = unlockContextFrom([{ finalGrowthStage: 10, fruits: fruits(2) }, { finalGrowthStage: 4 }], 5, { stage: 1, fruits: [] })
    expect(ctx.seasonsArchived).toBe(5)
    expect(ctx.seasons.map((s) => s.stage)).toEqual([10, 4, 1])
  })

  it('sanitizeUnlocked keeps known ids in ladder order with grove first', () => {
    expect(sanitizeUnlocked(['pine', 'nope', 3, 'maple', 'pine', 'oak'])).toEqual(['grove', 'maple', 'pine'])
    expect(sanitizeUnlocked(undefined)).toEqual(['grove'])
  })

  it('names species', () => {
    expect(speciesName('cherry_blossom')).toBe('Cherry Blossom')
    expect(speciesName('lotus')).toBe('Lotus')
  })
})
