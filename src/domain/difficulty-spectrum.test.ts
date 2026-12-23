import { describe, it, expect } from 'vitest'
import { spectrumFor, fullSpectrum, hueToHex } from './difficulty-spectrum'

describe('difficulty spectrum', () => {
  it('covers difficulties 1-10 with increasing size', () => {
    const all = fullSpectrum()
    expect(all.length).toBe(10)
    for (let d = 1; d <= 10; d++) {
      expect(spectrumFor(d).difficulty).toBe(d)
    }
    for (let i = 1; i < all.length; i++) {
      expect(all[i].size).toBeGreaterThanOrEqual(all[i - 1].size)
    }
  })

  it('clamps out-of-range difficulties', () => {
    expect(spectrumFor(0).difficulty).toBe(1)
    expect(spectrumFor(99).difficulty).toBe(10)
    expect(spectrumFor(NaN).difficulty).toBe(1)
  })

  it('sweeps hue red → magenta', () => {
    expect(spectrumFor(1).hue).toBe(0)
    expect(spectrumFor(10).hue).toBe(310)
  })

  it('only D9+ glows', () => {
    expect(fullSpectrum().filter((s) => s.glow).map((s) => s.difficulty)).toEqual([9, 10])
  })

  it('hueToHex returns valid 24-bit colors', () => {
    for (const s of fullSpectrum()) {
      const hex = hueToHex(s.hue)
      expect(Number.isInteger(hex)).toBe(true)
      expect(hex).toBeGreaterThanOrEqual(0)
      expect(hex).toBeLessThanOrEqual(0xffffff)
    }
    // Red stays reddish, blue stays bluish.
    expect(hueToHex(0) >> 16).toBeGreaterThan(hueToHex(0) & 0xff)
    expect(hueToHex(215) & 0xff).toBeGreaterThan(hueToHex(215) >> 16)
  })
})
