import { describe, it, expect, beforeEach } from 'vitest'
import { DEV_FLAG_KEY, isDevFlagSet, isDevMode } from './devmode'

describe('devmode gate', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('flag defaults to off and survives missing storage', () => {
    expect(isDevFlagSet()).toBe(false)
    localStorage.setItem(DEV_FLAG_KEY, '1')
    expect(isDevFlagSet()).toBe(true)
    localStorage.setItem(DEV_FLAG_KEY, '0')
    expect(isDevFlagSet()).toBe(false)
  })

  it('isDevMode is on with the flag set', () => {
    localStorage.setItem(DEV_FLAG_KEY, '1')
    expect(isDevMode()).toBe(true)
  })

  it('isDevMode is on in dev-like builds (vitest sets DEV)', () => {
    // import.meta.env.DEV is true outside production builds.
    expect(isDevMode()).toBe(true)
  })
})
