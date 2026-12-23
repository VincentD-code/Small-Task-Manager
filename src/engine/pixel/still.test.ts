import { describe, expect, it } from 'vitest'
import { abgr } from './raster'
import { PIXEL_RECIPES } from './recipes'
import { archivePoints, FIT_HEIGHT, pixelLayout, renderPixelStill } from './still'

describe('pixel tree stills', () => {
  it('lays out whole pixels per tree pixel, shrinking the tree only for small targets', () => {
    expect(pixelLayout(1200, 1200)).toMatchObject({ scale: 5, bufW: 240, bufH: 240, treeScale: 1 })
    const thumb = pixelLayout(192, 192)
    expect(thumb.scale).toBe(1)
    expect(thumb.treeScale).toBeCloseTo(192 / FIT_HEIGHT)
  })

  it('shows a Grove season at least at its final stage', () => {
    expect(archivePoints({ fruits: [], finalGrowthStage: 4 })).toBe(16)
    expect(archivePoints({ fruits: [{ difficulty: 10 }, { difficulty: 10 }], finalGrowthStage: 1 })).toBeGreaterThan(1)
    expect(archivePoints({ fruits: [], finalGrowthStage: 10 })).toBe(100)
  })

  it('renders the same picture every time, with bark and leaves', () => {
    const spec = { species: 'maple', seed: 5, points: 49, fruits: [] }
    const a = renderPixelStill(spec, 120, 120)
    const b = renderPixelStill(spec, 120, 120)
    expect(a.data).toEqual(b.data)
    expect(a.data.includes(abgr(PIXEL_RECIPES.maple.bark.outline))).toBe(true)
    expect(a.data.some((v, i) => a.leaf[i] > 0 && v !== 0)).toBe(true)
  })
})
