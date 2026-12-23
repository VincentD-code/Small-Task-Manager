import { describe, expect, it } from 'vitest'
import { hemisphereFor, MAX_WEATHER_PARTICLES, seasonOf, weatherParticles } from './weather'

describe('seasonal weather', () => {
  it('maps months to seasons, six months apart in the south', () => {
    expect(seasonOf(11, 'north')).toBe('winter') // December
    expect(seasonOf(3, 'north')).toBe('spring')
    expect(seasonOf(6, 'north')).toBe('summer')
    expect(seasonOf(9, 'north')).toBe('autumn')
    expect(seasonOf(11, 'south')).toBe('summer')
    expect(seasonOf(6, 'south')).toBe('winter')
  })

  it('auto guesses the hemisphere from the time zone; a choice wins', () => {
    expect(hemisphereFor('auto', 'Pacific/Auckland')).toBe('south')
    expect(hemisphereFor('auto', 'Australia/Sydney')).toBe('south')
    expect(hemisphereFor('auto', 'America/Argentina/Buenos_Aires')).toBe('south')
    expect(hemisphereFor('auto', 'Europe/Berlin')).toBe('north')
    expect(hemisphereFor('auto', 'America/Los_Angeles')).toBe('north')
    expect(hemisphereFor('south', 'Europe/Berlin')).toBe('south')
  })

  it('particles are deterministic, capped and on the stage', () => {
    for (const s of ['winter', 'spring', 'summer', 'autumn'] as const) {
      const a = weatherParticles(s, 7)
      expect(a).toEqual(weatherParticles(s, 7))
      expect(a.length).toBeLessThanOrEqual(MAX_WEATHER_PARTICLES)
      for (const p of a) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(100)
        expect(p.duration).toBeGreaterThan(0)
        expect(p.delay).toBeLessThanOrEqual(0)
      }
    }
  })
})
