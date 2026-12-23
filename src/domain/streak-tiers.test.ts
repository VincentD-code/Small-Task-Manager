import { describe, expect, it } from 'vitest'
import { nextStreakTier, streakTier, streakTitle } from './streak-tiers'

describe('streak tiers', () => {
  it('names each tier at its threshold', () => {
    expect(streakTier(0)).toBeNull()
    expect(streakTier(1)?.name).toBe('Fresh')
    expect(streakTier(4)?.name).toBe('Fresh')
    expect(streakTier(5)?.name).toBe('Warming up')
    expect(streakTier(15)?.name).toBe('Committed')
    expect(streakTier(30)?.name).toBe('Rooted')
    expect(streakTier(365)?.name).toBe('Legendary')
  })

  it('says how far the next tier is', () => {
    expect(nextStreakTier(12)).toEqual({ tier: { name: 'Committed', min: 15 }, daysLeft: 3 })
    expect(nextStreakTier(100)).toBeNull()
    expect(streakTitle(14)).toBe('14-day streak · Warming up — 1 more day for Committed')
    expect(streakTitle(120)).toBe('120-day streak · Legendary — the highest tier')
  })
})
