import { describe, expect, it } from 'vitest'
import type { Difficulty } from '../../domain/types'
import { PIXEL_RECIPES } from './recipes'
import { generateSkeleton } from './skeleton'
import { createPose, poseAt } from './pose'
import { abgr, createBuffer, rasterTree } from './raster'
import { MAX_PIXEL_FRUITS, pixelFruitAnchors } from './fruits'

const fruit = (i: number, difficulty: Difficulty) => ({
  id: `f${i}`,
  difficulty,
  completedAt: new Date(2026, 11, 1, 9, i).toISOString(),
})

describe('pixel fruit anchors', () => {
  const recipe = PIXEL_RECIPES.grove
  const skel = generateSkeleton(recipe, 77)

  it('never moves a fruit when more tasks are completed', () => {
    const all = Array.from({ length: 40 }, (_, i) => fruit(i, ((i % 10) + 1) as Difficulty))
    const early = pixelFruitAnchors(skel, all.slice(0, 10))
    const late = pixelFruitAnchors(skel, all)
    for (const f of early) expect(late.find((g) => g.fruitId === f.fruitId)?.seg).toBe(f.seg)
  })

  it('hangs each fruit on wood already grown when it was earned', () => {
    const all = Array.from({ length: 12 }, (_, i) => fruit(i, 5))
    const anchors = pixelFruitAnchors(skel, all)
    const pose = createPose(skel)
    // After the first three D5s (≈ 15 points) their branches are grown.
    poseAt(skel, recipe, 15, pose)
    for (const f of anchors.slice(0, 3)) expect(pose.grown[f.seg]).toBeGreaterThan(0)
  })

  it('caps the fruit count and ignores input order', () => {
    const many = Array.from({ length: MAX_PIXEL_FRUITS + 50 }, (_, i) => fruit(i, 1))
    expect(pixelFruitAnchors(skel, many)).toHaveLength(MAX_PIXEL_FRUITS)
    const few = many.slice(0, 20)
    expect(pixelFruitAnchors(skel, [...few].reverse())).toEqual(pixelFruitAnchors(skel, few))
  })

  it('draws a fruit in its difficulty colour', () => {
    const anchors = pixelFruitAnchors(skel, [fruit(0, 10), fruit(1, 10), fruit(2, 10)])
    const pose = createPose(skel)
    poseAt(skel, recipe, 30, pose)
    const buf = createBuffer(200, 200)
    rasterTree(buf, skel, pose, recipe, { lightSign: 1, t: 0, wind: 0, fruits: anchors })
    expect(buf.data.includes(abgr(anchors[0].color))).toBe(true)
  })
})
