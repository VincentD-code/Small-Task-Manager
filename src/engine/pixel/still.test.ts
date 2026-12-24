import { describe, expect, it } from 'vitest'
import { abgr } from './raster'
import { PIXEL_RECIPES } from './recipes'
import { FIT_HEIGHT, FIT_WIDTH, pixelLayout, renderPixelStill } from './still'

describe('pixel tree stills', () => {
  it('lays out whole pixels per tree pixel, shrinking the tree only for small targets', () => {
    expect(pixelLayout(1200, 1200)).toMatchObject({ scale: 5, bufW: 240, bufH: 240, treeScale: 1 })
    const thumb = pixelLayout(192, 192)
    expect(thumb.scale).toBe(1)
    expect(thumb.treeScale).toBeCloseTo(192 / FIT_WIDTH)
  })

  it('never loses the tree in a view, and keeps wide crowns inside narrow ones', () => {
    for (let h = 240; h <= 2400; h += 37) {
      for (const w of [h * 0.6, h, h * 1.8]) {
        const l = pixelLayout(w, h)
        expect(Number.isInteger(l.scale)).toBe(true)
        expect(l.bufW).toBeGreaterThanOrEqual(FIT_WIDTH * l.treeScale - 1)
        expect(l.bufH).toBeGreaterThanOrEqual(FIT_HEIGHT * l.treeScale - 1)
        // The tighter side is filled to at least three quarters.
        expect(Math.min(l.bufW / FIT_WIDTH, l.bufH / FIT_HEIGHT) / l.treeScale).toBeLessThan(1.4)
      }
    }
  })

  it('renders the same picture every time, with bark and leaves', () => {
    const spec = { species: 'maple', seed: 5, points: 49, fruits: [] }
    const a = renderPixelStill(spec, 120, 120)
    const b = renderPixelStill(spec, 120, 120)
    expect(a.data).toEqual(b.data)
    expect(a.data.includes(abgr(PIXEL_RECIPES.maple.bark.outline))).toBe(true)
    expect(a.data.some((v, i) => a.leaf[i] > 0 && v !== 0)).toBe(true)
    // Scenery fills every pixel.
    expect(a.data.every((v) => v >>> 24 === 255)).toBe(true)
    expect(renderPixelStill({ ...spec, scene: 'desert' }, 120, 120).data).not.toEqual(a.data)
  })
})
