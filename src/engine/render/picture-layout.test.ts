import { describe, expect, it } from 'vitest'
import { clampPictureSize, MAX_PICTURE_SIDE, pictureLayout } from './picture-layout'

describe('pictureLayout', () => {
  it('centres a square tree on the short side of a wallpaper', () => {
    const l = pictureLayout(1920, 1080)
    expect(l.treeSize).toBe(Math.round(1080 * 0.88))
    expect(l.x).toBe(Math.round((1920 - l.treeSize) / 2))
    expect(l.y).toBe(Math.round((1080 - l.treeSize) / 2))
    expect(l.captionPx).toBeGreaterThanOrEqual(12)
    expect(l.captionX).toBeLessThan(1920)
    expect(l.captionY).toBeLessThan(1080)
  })

  it('drops the caption on tiny pictures', () => {
    expect(pictureLayout(250, 250).captionPx).toBe(0)
  })
})

describe('clampPictureSize', () => {
  it('keeps the aspect ratio and caps the long side', () => {
    const c = clampPictureSize(7680, 4320)
    expect(c.width).toBe(MAX_PICTURE_SIDE)
    expect(c.height).toBe(2160)
  })

  it('falls back to 1920×1080 for nonsense', () => {
    expect(clampPictureSize(NaN, -1)).toEqual({ width: 1920, height: 1080 })
  })
})
