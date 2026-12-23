import { describe, it, expect } from 'vitest'
import { deriveFruitMarks, fruitAtScreenPoint, growthPointsFor, minDifficultyForPoints, nearestFruitMark, pointsForStage, pointsToNextStage, targetStageForFruits } from './fruits'
import { viewTransform } from './render/style'

const NODES = [
  { id: 0, x: 50, y: 88, isTip: false, parentId: null },
  { id: 1, x: 48, y: 60, isTip: true, parentId: 0 },
  { id: 2, x: 52, y: 58, isTip: true, parentId: 0 },
]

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
    expect(pointsToNextStage(fruits)).toBe(1)
    expect(minDifficultyForPoints(1)).toBe(1)
    expect(minDifficultyForPoints(5)).toBe(5)
    // 19 pts short (stage 9→10) exceeds any single task.
    expect(minDifficultyForPoints(19)).toBeNull()
    expect(pointsToNextStage(d(10, 10))).toBe(0)
  })
})

describe('deriveFruitMarks', () => {
  it('returns nothing without fruits', () => {
    expect(deriveFruitMarks(NODES, 7, [])).toEqual([])
  })

  it('hangs fruits around the trunk top on a seed tree', () => {
    const marks = deriveFruitMarks([{ id: 0, x: 50, y: 88 }], 7, [fruit('a')])
    expect(marks.length).toBe(1)
    expect(marks[0].tipId).toBe(0)
    // Above the soil, inside the world, near the trunk.
    expect(marks[0].y).toBeLessThan(88)
    expect(marks[0].x).toBeGreaterThanOrEqual(0)
    expect(marks[0].x).toBeLessThanOrEqual(100)
    expect(Math.abs(marks[0].x - 50)).toBeLessThan(10)
  })

  it('assigns one mark per fruit, deterministic', () => {
    const fruits = [fruit('a:1', 1), fruit('b:2', 10), fruit('c:3', 5)]
    const a = deriveFruitMarks(NODES, 7, fruits)
    const b = deriveFruitMarks(NODES, 7, fruits)
    expect(a).toEqual(b)
    expect(a.length).toBe(3)
    // Harder fruit renders bigger.
    expect(a.find((m) => m.fruitId === 'b:2')!.size).toBeGreaterThan(
      a.find((m) => m.fruitId === 'a:1')!.size,
    )
    // D10 glows, D1 does not.
    expect(a.find((m) => m.fruitId === 'b:2')!.glow).toBe(true)
    expect(a.find((m) => m.fruitId === 'a:1')!.glow).toBe(false)
  })

  it('fans out fruits sharing a tip instead of stacking', () => {
    const fruits = Array.from({ length: 6 }, (_, i) => fruit(`f:${i}`))
    const marks = deriveFruitMarks(NODES, 7, fruits)
    const positions = new Set(marks.map((m) => `${m.x.toFixed(3)},${m.y.toFixed(3)}`))
    expect(positions.size).toBe(6)
  })
})

describe('fruitAtScreenPoint', () => {
  const marks = deriveFruitMarks(NODES, 7, [fruit('a:1', 1), fruit('b:2', 10)])

  it('maps a screen point to the fruit under it and back to its screen anchor', () => {
    const w = 800
    const h = 500
    const t = viewTransform(w, h)
    const m = marks[0]
    const sx = m.x * t.s + t.ox
    const sy = m.y * t.s + t.oy
    const hit = fruitAtScreenPoint(marks, sx + 1, sy, w, h)
    expect(hit?.mark.fruitId).toBe(m.fruitId)
    expect(hit?.x).toBeCloseTo(sx)
    expect(hit?.y).toBeCloseTo(sy)
    expect(fruitAtScreenPoint(marks, 0, 0, w, h)).toBeNull()
  })

  it('returns null without marks or a size', () => {
    expect(fruitAtScreenPoint([], 10, 10, 100, 100)).toBeNull()
    expect(fruitAtScreenPoint(marks, 10, 10, 0, 100)).toBeNull()
  })
})

describe('nearestFruitMark', () => {
  const marks = deriveFruitMarks(NODES, 7, [fruit('a:1', 1), fruit('b:2', 10)])

  it('hits the fruit center and its padded radius', () => {
    const target = marks[0]
    expect(nearestFruitMark(marks, target.x, target.y)?.fruitId).toBe(target.fruitId)
    expect(nearestFruitMark(marks, target.x + target.size, target.y)?.fruitId).toBe(target.fruitId)
  })

  it('misses far-away points and non-finite input', () => {
    expect(nearestFruitMark(marks, -100, -100)).toBeNull()
    expect(nearestFruitMark(marks, NaN, 0)).toBeNull()
    expect(nearestFruitMark([], 50, 50)).toBeNull()
  })

  it('picks the nearer fruit when radii overlap', () => {
    const close = [
      { fruitId: 'x', tipId: 1, x: 50, y: 50, color: 0, size: 1.5, shape: 'dot' as const, glow: false },
      { fruitId: 'y', tipId: 2, x: 51, y: 50, color: 0, size: 1.5, shape: 'dot' as const, glow: false },
    ]
    expect(nearestFruitMark(close, 50.2, 50)?.fruitId).toBe('x')
    expect(nearestFruitMark(close, 50.8, 50)?.fruitId).toBe('y')
  })

  it('scales the hit radius', () => {
    const target = marks[0]
    const far = { x: target.x + (target.size + 1.4) * 2 + 0.5, y: target.y }
    expect(nearestFruitMark([target], far.x, far.y)).toBeNull()
    expect(nearestFruitMark([target], far.x, far.y, 3)?.fruitId).toBe(target.fruitId)
  })

  it('keeps fruits inside the world and above the soil', () => {
    const fruits = Array.from({ length: 40 }, (_, i) => fruit(`f:${i}`, ((i % 10) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10))
    for (const m of deriveFruitMarks(NODES, 7, fruits)) {
      expect(m.x).toBeGreaterThanOrEqual(0)
      expect(m.x).toBeLessThanOrEqual(100)
      expect(m.y).toBeLessThan(88)
      expect(Number.isInteger(m.tipId)).toBe(true)
    }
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
