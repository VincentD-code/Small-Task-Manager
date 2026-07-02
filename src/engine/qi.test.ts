import { describe, it, expect } from 'vitest'
import { calculateQiReward, calculateStreakOrStreakBreak } from './qi'

describe('calculateQiReward', () => {
  it('returns a positive number for valid inputs', () => {
    const result = calculateQiReward(5, 0, 1, 70, 1)
    expect(result).toBeGreaterThan(0)
  })

  it('scales with difficulty', () => {
    const low = calculateQiReward(1, 0, 1, 70, 1)
    const high = calculateQiReward(10, 0, 1, 70, 1)
    expect(high).toBeGreaterThan(low)
  })

  it('reduces reward for low caps', () => {
    const capped = calculateQiReward(5, 0, 1, 7, 1)
    const uncapped = calculateQiReward(5, 0, 1, 70, 1)
    expect(capped).toBeLessThan(uncapped)
  })

  it('applies streak bonus', () => {
    const noStreak = calculateQiReward(5, 0, 1, 70, 1)
    const streaking = calculateQiReward(5, 100, 1, 70, 1)
    expect(streaking).toBeGreaterThan(noStreak)
  })

  it('applies qi absorption multiplier', () => {
    const normal = calculateQiReward(5, 0, 1, 70, 1)
    const boosted = calculateQiReward(5, 0, 1, 70, 2)
    expect(boosted).toBeGreaterThanOrEqual(normal * 2 - 40)
  })
})

describe('calculateStreakOrStreakBreak', () => {
  it('preserves streak when completed yesterday', () => {
    const now = new Date('2026-07-03')
    const yesterday = new Date('2026-07-02')
    const result = calculateStreakOrStreakBreak(yesterday, now, 5, 0)
    expect(result.streakDays).toBe(5)
    expect(result.broke).toBe(false)
  })

  it('breaks streak when too many days missed', () => {
    const now = new Date('2026-07-03')
    const old = new Date('2026-06-20')
    const result = calculateStreakOrStreakBreak(old, now, 5, 0)
    expect(result.streakDays).toBe(0)
    expect(result.broke).toBe(true)
  })

  it('grace days protect the streak', () => {
    const now = new Date('2026-07-03')
    const twoDaysAgo = new Date('2026-07-01')
    const result = calculateStreakOrStreakBreak(twoDaysAgo, now, 5, 3)
    expect(result.streakDays).toBe(5)
    expect(result.broke).toBe(false)
  })
})
