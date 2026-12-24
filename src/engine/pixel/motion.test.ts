import { describe, expect, it } from 'vitest'
import type { PixelFruit } from './fruits'
import { SeededRandom } from '../rng'
import { burstSparks, fruitMotions, landingY, kickBranch, MAX_TREE_PARTICLES, popScale, shedLeaves, shedRate, stepFruits, stepParticles, type TreeParticle } from './motion'
import { createPose, poseAt } from './pose'
import { createBuffer, rasterTree } from './raster'
import { PIXEL_RECIPES } from './recipes'
import { generateSkeleton } from './skeleton'
import { createWind, gustAt, stepWind, WIND_DT } from './wind'

const recipe = PIXEL_RECIPES.grove
const skel = generateSkeleton(recipe, 11)
const pose = poseAt(skel, recipe, 100, createPose(skel))
const anchor = (id: string, seg = skel.clumps[0].seg): PixelFruit => ({ fruitId: id, seg, difficulty: 5, color: 0x00ff00, size: 2 })

describe('gusts', () => {
  it('are bounded, repeatable, and come at uneven times with calm between', () => {
    const at = Array.from({ length: 3000 }, (_, i) => gustAt(0, i / 10))
    expect(Math.min(...at)).toBe(0)
    expect(Math.max(...at)).toBeLessThanOrEqual(1.5)
    expect(gustAt(0, 42.5)).toBe(gustAt(0, 42.5))
    const starts = at.flatMap((g, i) => (i > 0 && g > 0 && at[i - 1] === 0 ? [i] : []))
    expect(starts.length).toBeGreaterThan(8)
    const gaps = starts.slice(1).map((s, i) => s - starts[i])
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(20)
  })
})

describe('fruit motion', () => {
  it('pops in once: nothing before it roots, an overshoot, then exactly full size', () => {
    expect(popScale(-0.1)).toBe(0)
    expect(popScale(0)).toBe(0)
    expect(Math.max(...Array.from({ length: 70 }, (_, i) => popScale(i / 100)))).toBeGreaterThan(1.05)
    expect(popScale(5)).toBe(1)
    expect(popScale(Infinity)).toBe(1)
  })

  it('keeps moving fruits, leaves known ones hanging and staggers new ones', () => {
    const first = fruitMotions([anchor('a')], [], () => true)
    expect(first[0].age).toBe(Infinity)
    const next = fruitMotions([anchor('new1'), anchor('a'), anchor('new2')], first, () => false, 2)
    expect(next[1]).toBe(first[0])
    expect(next[0].age).toBe(-2)
    expect(next[2].age).toBeLessThan(-2)
    const many = fruitMotions(Array.from({ length: 200 }, (_, i) => anchor(`f${i}`)), [], () => false)
    expect(Math.min(...many.map((m) => m.age))).toBeGreaterThanOrEqual(-1.21)
  })

  it('reports each rooting once and stays bounded in strong wind', () => {
    const anchors = [anchor('a'), anchor('b')]
    const ms = fruitMotions(anchors, [], (id) => id === 'a', 0.5)
    const rooted: number[] = []
    for (let i = 0; i < 1200; i++) rooted.push(...stepFruits(ms, anchors, pose, i * WIND_DT, 3, WIND_DT))
    expect(rooted).toEqual([1])
    for (const m of ms) expect(Math.abs(m.swing)).toBeLessThanOrEqual(1.1)
    // Calm again: it comes to rest hanging straight down.
    for (let i = 0; i < 900; i++) stepFruits(ms, anchors, pose, i * WIND_DT, 0, WIND_DT)
    for (const m of ms) expect(Math.abs(m.swing)).toBeLessThan(0.01)
  })

  it('a landing fruit bounces its branch, which settles again', () => {
    const p = createPose(skel)
    const wind = createWind(skel)
    const seg = skel.clumps[0].seg
    kickBranch(wind, skel, seg, 3)
    let peak = 0
    for (let i = 0; i < 900; i++) {
      poseAt(skel, recipe, 100, p, wind.theta)
      stepWind(wind, skel, p, recipe, 0)
      peak = Math.max(peak, Math.abs(wind.theta[seg]))
    }
    expect(peak).toBeGreaterThan(0.02)
    expect(peak).toBeLessThan(1)
    expect(Math.abs(wind.theta[seg])).toBeLessThan(0.01)
  })
})

describe('falling leaves and sparks', () => {
  it('never exceed the cap', () => {
    const ps: TreeParticle[] = []
    const rng = new SeededRandom(1)
    shedLeaves(ps, skel, pose, recipe, rng, 500)
    burstSparks(ps, 0, 50, [0xffffff], rng, 500)
    expect(ps.length).toBe(MAX_TREE_PARTICLES)
  })

  it('come from open leaves only, land on the ground at their own spot, and all go away', () => {
    const rng = new SeededRandom(2)
    const none: TreeParticle[] = []
    shedLeaves(none, skel, poseAt(skel, recipe, 0, createPose(skel)), recipe, rng, 50)
    expect(none).toEqual([])
    const ps: TreeParticle[] = []
    shedLeaves(ps, skel, pose, recipe, rng, 60)
    let landed = 0
    let sane = true
    for (let i = 0; i < 60 * 16; i++) {
      stepParticles(ps, i * WIND_DT, 0.3, WIND_DT)
      for (const p of ps) {
        if (p.y === landingY(p)) landed++
        if (!(p.y >= landingY(p)) || !Number.isFinite(p.x + p.y)) sane = false
      }
    }
    expect(sane).toBe(true)
    expect(landed).toBeGreaterThan(0)
    expect(ps).toEqual([])
  })

  it('gusts loosen more leaves than a breeze, no wind none, and pines hold theirs', () => {
    const times = Array.from({ length: 600 }, (_, i) => i / 10)
    const calm = times.find((t) => gustAt(0, t) === 0)!
    const gust = times.find((t) => gustAt(0, t) > 0.5)!
    expect(shedRate(recipe, gust, 1)).toBeGreaterThan(shedRate(recipe, calm, 1) * 5)
    expect(shedRate(recipe, gust, 0)).toBe(0)
    expect(shedRate(PIXEL_RECIPES.pine, gust, 1)).toBeLessThan(shedRate(recipe, gust, 1))
  })
})

describe('raster with motion', () => {
  it('hides a fruit that has not rooted yet and draws particles', () => {
    const opts = { lightSign: 1 as const, t: 0, wind: 0 }
    const draw = (extra: object) => {
      const buf = createBuffer(200, 200)
      rasterTree(buf, skel, pose, recipe, { ...opts, ...extra })
      return buf.data
    }
    const bare = draw({})
    const fruits = [anchor('a')]
    const waiting = fruitMotions(fruits, [], () => false, 1)
    expect(draw({ fruits, fruitMotion: waiting })).toEqual(bare)
    expect(draw({ fruits })).not.toEqual(bare)
    const spark: TreeParticle = { kind: 'spark', x: -80, y: 160, vx: 0, vy: 0, phase: 0, life: 1, color: 0xff0000 }
    expect(draw({ particles: [spark] }).filter((w, i) => w !== bare[i])).toHaveLength(1)
  })
})
