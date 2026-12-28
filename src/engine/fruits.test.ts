import { describe, it, expect } from 'vitest'
import { growthPointsFor, minDifficultyForPoints, pointsForStage, pointsToNextStage, targetStageForFruits } from './fruits'

function fruit(id: string, difficulty = 5) {
  return { id, difficulty: difficulty as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 }
}

describe('growth points and stages', () => {
  const d = (difficulty: number, n: number) =>
    Array.from({ length: n }, (_, i) => fruit(`d${difficulty}:${i}`, difficulty))

  it('weights difficulties linearly (D5 = five D1s)', () => {
    expect(growthPointsFor(d(1, 5))).toBe(5)
    expect(growthPointsFor(d(5, 1))).toBe(5)
    expect(growthPointsFor(d(10, 1))).toBe(10)
    expect(growthPointsFor([])).toBe(0)
  })

  it('thresholds are quadratic with diminishing returns', () => {
    expect(pointsForStage(0)).toBe(0)
    expect(pointsForStage(1)).toBe(1)
    expect(pointsForStage(4)).toBe(16)
    expect(pointsForStage(10)).toBe(100)
    expect(pointsForStage(99)).toBe(100)
    // Empty or invalid input stages at 0.
    expect(targetStageForFruits([])).toBe(0)
  })

  it('any first task completes the Sprout', () => {
    for (let difficulty = 1; difficulty <= 10; difficulty++) {
      expect(targetStageForFruits([fruit(`first:${difficulty}`, difficulty)])).toBeGreaterThanOrEqual(1)
    }
    // ...including the easiest possible task.
    expect(targetStageForFruits([fruit('d1', 1)])).toBe(1)
  })

  it('a debut D10 lands at stage 3, World Tree costs 100 pts', () => {
    expect(targetStageForFruits([fruit('big', 10)])).toBe(3)
    expect(targetStageForFruits(d(10, 9))).toBe(9)
    expect(targetStageForFruits(d(10, 10))).toBe(10)
    expect(targetStageForFruits(d(10, 50))).toBe(10)
    expect(targetStageForFruits(d(1, 99))).toBe(9)
    expect(targetStageForFruits(d(1, 100))).toBe(10)
  })

  it('reports the deficit and the easiest finishing difficulty', () => {
    // 8 pts → stage 2 (threshold 4), 1 pt short of stage 3 (threshold 9).
    const fruits = d(4, 2)
    expect(targetStageForFruits(fruits)).toBe(2)
    expect(pointsToNextStage(growthPointsFor(fruits))).toBe(1)
    expect(minDifficultyForPoints(1)).toBe(1)
    expect(minDifficultyForPoints(5)).toBe(5)
    // 19 pts short (stage 9→10) exceeds any single task.
    expect(minDifficultyForPoints(19)).toBeNull()
    expect(pointsToNextStage(growthPointsFor(d(10, 10)))).toBe(0)
  })
})

describe('season overflow carry (I-G1)', () => {
  it('keeps points past World Tree, capped at CARRY_CAP', async () => {
    const { carryOver, CARRY_CAP, clampCarry } = await import('./fruits')
    expect(carryOver(60)).toBe(0)
    expect(carryOver(100)).toBe(0)
    expect(carryOver(107)).toBe(7)
    expect(carryOver(763)).toBe(CARRY_CAP)
    expect(clampCarry('x')).toBe(0)
    expect(clampCarry(-3)).toBe(0)
    expect(clampCarry(99)).toBe(CARRY_CAP)
  })

  it('a carry counts toward the stage', () => {
    const d = (difficulty: number, n: number) =>
      Array.from({ length: n }, () => ({ difficulty: difficulty as 1 }))
    expect(targetStageForFruits([], 16)).toBe(4)
    expect(targetStageForFruits(d(1, 9), 0)).toBe(3)
    expect(targetStageForFruits(d(1, 9), 16)).toBe(5)
  })
})
