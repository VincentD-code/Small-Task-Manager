import { describe, expect, it } from 'vitest'
import { durationLabel, elapsedSeconds, isOverEstimate, trackedLabel } from './time-tracking'

describe('time tracking labels', () => {
  it('adds a running timer to the tracked time', () => {
    const start = Date.UTC(2026, 11, 23, 10)
    expect(elapsedSeconds({ trackedSeconds: 600, timerStartedAt: new Date(start).toISOString() }, start + 300_000)).toBe(900)
    expect(elapsedSeconds({ trackedSeconds: 600, timerStartedAt: null })).toBe(600)
  })

  it('reads against the estimate', () => {
    expect(durationLabel(30)).toBe('< 1 min')
    expect(durationLabel(3900)).toBe('1 h 05 min')
    expect(trackedLabel(1500, 120)).toBe('25 min of 2 h')
    expect(trackedLabel(1500, 90)).toBe('25 min of 1 h 30 min')
    expect(trackedLabel(1500, 0)).toBe('25 min')
    expect(isOverEstimate(7300, 120)).toBe(true)
    expect(isOverEstimate(7300, 0)).toBe(false)
  })
})
