import { describe, expect, it } from 'vitest'
import { clampDifficulty, clampInt, sanitizeFruit, sanitizeFruits } from './sanitize'

describe('sanitize', () => {
  it('clamps difficulty to an integer 1–10', () => {
    expect([clampDifficulty(0), clampDifficulty(11), clampDifficulty(4.9), clampDifficulty('7'), clampDifficulty(NaN)]).toEqual([1, 10, 4, 7, 1])
    expect(clampInt('x', 0, 5, 3)).toBe(3)
  })

  it('repairs fruits and drops ones without ids', () => {
    expect(sanitizeFruit({ id: 'a', taskId: 't', difficulty: 99 })).toMatchObject({ taskName: 'Untitled', difficulty: 10 })
    expect(sanitizeFruit({ id: 'a' })).toBeNull()
    expect(sanitizeFruits([{ id: 'a', taskId: 't' }, null, 'x'])).toHaveLength(1)
    expect(sanitizeFruits('nope')).toEqual([])
  })
})
