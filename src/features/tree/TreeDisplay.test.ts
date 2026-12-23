import { describe, it, expect, beforeEach } from 'vitest'
import { readTaskwoodFlag, TASKWOOD_KEY } from '../../platform/flags'

describe('readTaskwoodFlag', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults to off', () => {
    expect(readTaskwoodFlag()).toBe(false)
  })

  it('reads the persisted flag and ignores corrupt values', () => {
    localStorage.setItem(TASKWOOD_KEY, 'on')
    expect(readTaskwoodFlag()).toBe(true)
    localStorage.setItem(TASKWOOD_KEY, 'yes')
    expect(readTaskwoodFlag()).toBe(false)
  })
})
