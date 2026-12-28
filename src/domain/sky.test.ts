import { describe, expect, it } from 'vitest'
import { DEFAULT_SKY_HOURS, formatSkyHours, isBrightSky, isSkyHours, localHour, parseSkyHours, parseSkyPref, skyPhase, skyStops, SKY_BACKGROUND } from './sky'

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

describe('the hours of the day', () => {
  const at = (h: number, m = 0) => h * 60 + m

  it('follows get-up and sleep times, also past midnight', () => {
    const late = { sun: at(10), moon: at(1) }
    expect([8, 9, 10, 22, 0, 2].map((h) => skyPhase('auto', h, late))).toEqual(['dawn', 'dawn', 'day', 'day', 'dusk', 'night'])
    const nightShift = { sun: at(18), moon: at(10) }
    expect([20, 3, 9, 12].map((h) => skyPhase('auto', h, nightShift))).toEqual(['day', 'day', 'dusk', 'night'])
  })

  it('saves and repairs them', () => {
    const mine = { sun: at(6, 15), moon: at(23, 45) }
    expect(parseSkyHours(formatSkyHours(mine))).toEqual(mine)
    for (const bad of [null, '', '450', '450-450', '450-480', '9999-10', 'x-y']) expect(parseSkyHours(bad)).toEqual(DEFAULT_SKY_HOURS)
    expect(isSkyHours({ sun: NaN, moon: 60 })).toBe(false)
  })

  it('gives calendar stops in order that cover the whole day, whatever the hours', () => {
    for (let sun = 0; sun < 1440; sun += 45) {
      for (let moon = 0; moon < 1440; moon += 45) {
        if (!isSkyHours({ sun, moon })) continue
        const stops = skyStops({ sun, moon })
        expect(stops[0].at).toBeLessThanOrEqual(0)
        expect(stops.at(-1)!.at).toBeGreaterThanOrEqual(1440)
        expect(stops.every((s, i) => i === 0 || s.at >= stops[i - 1].at)).toBe(true)
        // Night never touches clear day without a warm edge.
        expect(stops.every((s, i) => i === 0 || s.tint === stops[i - 1].tint || s.tint === 'warm' || stops[i - 1].tint === 'warm')).toBe(true)
      }
    }
  })
})
