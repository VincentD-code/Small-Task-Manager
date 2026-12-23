import { describe, expect, it } from 'vitest'
import { mixColor, WILT_COLOR, wiltLeaf } from './style'
import { wiltLevel } from '../../domain/wilt'

describe('gentle wilt (I-G7)', () => {
  it('level grows with overdue tasks and caps at 5', () => {
    expect(wiltLevel(0)).toBe(0)
    expect(wiltLevel(-1)).toBe(0)
    expect(wiltLevel(2)).toBeCloseTo(0.4)
    expect(wiltLevel(9)).toBe(1)
  })

  it('is the identity at 0, and only ever turns leaves toward hanging down', () => {
    expect(wiltLeaf(0.3, 0x44aa44, 0)).toEqual({ angle: 0.3, color: 0x44aa44 })
    const up = wiltLeaf(-Math.PI / 2, 0x44aa44, 1) // pointing straight up
    const right = wiltLeaf(0, 0x44aa44, 1)
    expect(right.angle).toBeCloseTo((Math.PI / 2) * 0.45) // part-way to down
    expect(Math.abs(up.angle - Math.PI / 2)).toBeLessThan(Math.PI) // turned, not flipped
    expect(right.color).toBe(mixColor(0x44aa44, WILT_COLOR, 0.35))
  })

  it('mixColor blends channels and clamps', () => {
    expect(mixColor(0x000000, 0xffffff, 0.5)).toBe(0x808080)
    expect(mixColor(0x123456, 0xffffff, -1)).toBe(0x123456)
    expect(mixColor(0x123456, 0xabcdef, 2)).toBe(0xabcdef)
  })
})
