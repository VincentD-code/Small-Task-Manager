import { describe, expect, it } from 'vitest'
import { isBrightSky, localHour, parseSkyPref, skyPhase, SKY_BACKGROUND } from './sky'

describe('skyPhase', () => {
  it('follows the local clock in Auto', () => {
    expect(skyPhase('auto', 3)).toBe('night')
    expect(skyPhase('auto', 6)).toBe('dawn')
    expect(skyPhase('auto', 12)).toBe('day')
    expect(skyPhase('auto', 19)).toBe('dusk')
    expect(skyPhase('auto', 22)).toBe('night')
    expect(skyPhase('auto', 7.5)).toBe('day')
  })

  it('pins Day or Night when chosen', () => {
    expect(skyPhase('day', 2)).toBe('day')
    expect(skyPhase('night', 12)).toBe('night')
  })

  it('treats odd hours safely', () => {
    expect(skyPhase('auto', NaN)).toBe('day')
    expect(skyPhase('auto', 36)).toBe('day')
    expect(skyPhase('auto', -2)).toBe('night')
  })
})

describe('sky helpers', () => {
  it('reads the local hour with minutes', () => {
    expect(localHour(new Date(2026, 11, 23, 18, 30).getTime())).toBe(18.5)
  })

  it('parses the pref and marks only day as bright', () => {
    expect(parseSkyPref('day')).toBe('day')
    expect(parseSkyPref('nope')).toBe('auto')
    expect(parseSkyPref(null)).toBe('auto')
    expect(isBrightSky('day')).toBe(true)
    expect(isBrightSky('dusk')).toBe(false)
    expect(Object.keys(SKY_BACKGROUND).sort()).toEqual(['dawn', 'day', 'dusk', 'night'])
  })
})
