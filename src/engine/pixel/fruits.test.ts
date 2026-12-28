import { describe, expect, it } from 'vitest'
import type { Difficulty } from '../../domain/types'
import { PIXEL_RECIPES } from './recipes'
import { generateSkeleton } from './skeleton'
import { createPose, poseAt } from './pose'
import { abgr, createBuffer, rasterTree } from './raster'
import { fruitGrowth } from '../../domain/growth'
import { fruitIdForBud, isFruitOfBud, MAX_PIXEL_FRUITS, pixelBud, pixelFruitAnchors } from './fruits'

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

describe('focus bud', () => {
  const skel = generateSkeleton(PIXEL_RECIPES.grove, 77)
  const done = Array.from({ length: 8 }, (_, i) => fruit(i, 5))

  it('swells from small and pale into its fruit, on one branch', () => {
    const at = (share: number) => pixelBud(skel, { id: 'a:focus:1', difficulty: 7, share }, 40, 100)
    expect(at(0).seg).toBe(at(1).seg)
    expect(at(0).size).toBeLessThan(at(0.5).size)
    expect(at(0.5).size).toBeLessThan(at(1).size)
    expect(at(0).color).not.toBe(at(1).color)
  })

  it('the fruit roots exactly where the bud hung, however long the task took', () => {
    for (let i = 0; i < 40; i++) {
      const bud = `t${i}:focus`
      const next = { ...fruit(99, 10), minutes: 10 + i * 20 }
      const id = fruitIdForBud(skel, bud, fruitGrowth(next), 40, 40)
      expect(isFruitOfBud(id, bud)).toBe(true)
      const root = pixelFruitAnchors(skel, [...done, { ...next, id }]).at(-1)!
      expect(root).toEqual({ ...pixelBud(skel, { id: bud, difficulty: 10, share: 1 }, 40, 40), fruitId: id })
    }
  })

  it('only ever hangs on wood that has grown', () => {
    const pose = createPose(skel)
    for (const points of [3, 10, 40, 90]) {
      poseAt(skel, PIXEL_RECIPES.grove, points, pose)
      for (let i = 0; i < 30; i++) expect(pose.grown[pixelBud(skel, { id: `b${i}`, difficulty: 10, share: 0.5 }, points, points).seg]).toBeGreaterThan(0)
    }
  })
})
