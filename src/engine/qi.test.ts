import { describe, it, expect } from 'vitest'
import { calculateQiReward, calculateStreakOrStreakBreak, calculateDropChance, rollQiType } from './qi'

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
    expect(boosted).toBeGreaterThan(normal)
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

describe('calculateDropChance', () => {
  it('returns ~0.39 for difficulty 1, no streak', () => {
    const chance = calculateDropChance(1, 0)
    expect(chance).toBeCloseTo(0.39, 2)
  })

  it('returns ~0.75 for max difficulty, no streak', () => {
    const chance = calculateDropChance(10, 0)
    expect(chance).toBeCloseTo(0.75, 2)
  })

  it('gets streak bonus at >= 5 streak', () => {
    const base = calculateDropChance(1, 0)
    const withStreak = calculateDropChance(1, 5)
    expect(withStreak).toBeCloseTo(base + 0.05, 2)
  })

  it('caps at 0.95', () => {
    const chance = calculateDropChance(10, 30)
    expect(chance).toBeLessThanOrEqual(0.95)
  })
})

describe('rollQiType', () => {
  // Deterministic sweep RNG: covers the full [0, 1) range so both branches
  // are hit without any probabilistic flakiness.
  const sweep = () => {
    let i = 0
    return () => (i++ % 100) / 100
  }

  it('sometimes returns null (drop chance miss)', () => {
    let nulls = 0
    const rng = sweep()
    for (let i = 0; i < 100; i++) {
      if (rollQiType(1, 0, rng) === null) nulls++
    }
    expect(nulls).toBeGreaterThan(0)
  })

  it('sometimes returns a QiTypeInfo (drop chance hit)', () => {
    let hits = 0
    const rng = sweep()
    for (let i = 0; i < 100; i++) {
      if (rollQiType(10, 30, rng) !== null) hits++
    }
    expect(hits).toBeGreaterThan(0)
  })
})
