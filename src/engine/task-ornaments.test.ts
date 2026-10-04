import { describe, it, expect } from 'vitest'
import { deriveFruitMarks, targetStageForFruitCount, FRUITS_PER_STAGE } from './task-ornaments'

const NODES = [
  { id: 0, x: 50, y: 88, isTip: false, parentId: null },
  { id: 1, x: 48, y: 60, isTip: true, parentId: 0 },
  { id: 2, x: 52, y: 58, isTip: true, parentId: 0 },
]

function fruit(id: string, difficulty = 5) {
  return { id, difficulty: difficulty as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 }
}

describe('targetStageForFruitCount', () => {
  it('needs FRUITS_PER_STAGE fruits per stage, capped at 10', () => {
    expect(targetStageForFruitCount(0)).toBe(0)
    expect(targetStageForFruitCount(4)).toBe(0)
    expect(targetStageForFruitCount(FRUITS_PER_STAGE)).toBe(1)
    expect(targetStageForFruitCount(FRUITS_PER_STAGE * 10)).toBe(10)
    expect(targetStageForFruitCount(9999)).toBe(10)
    expect(targetStageForFruitCount(NaN)).toBe(0)
  })
})

describe('deriveFruitMarks', () => {
  it('returns nothing without fruits or without a grown tree', () => {
    expect(deriveFruitMarks(NODES, 7, [])).toEqual([])
    expect(deriveFruitMarks([{ id: 0, x: 50, y: 88 }], 7, [fruit('a')])).toEqual([])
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
