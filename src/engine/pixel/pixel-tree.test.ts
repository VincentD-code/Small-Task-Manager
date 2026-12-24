import { describe, expect, it } from 'vitest'
import { isKnownSpecies, PIXEL_RECIPES, pixelRecipeFor } from './recipes'
import { GROW_SPAN, generateSkeleton, MAX_PIXEL_CLUMPS, MAX_PIXEL_SEGMENTS } from './skeleton'
import { createPose, poseAt } from './pose'
import { createWind, stepWind } from './wind'
import { abgr, createBuffer, rasterTree, treeFrame } from './raster'

const species = Object.keys(PIXEL_RECIPES)

describe('pixel tree generator', () => {
  it('is deterministic for the same species and seed, different for another seed', () => {
    for (const id of species) {
      const r = PIXEL_RECIPES[id]
      expect(generateSkeleton(r, 42)).toEqual(generateSkeleton(r, 42))
      expect(generateSkeleton(r, 43).segments).not.toEqual(generateSkeleton(r, 42).segments)
    }
  })

  it('keeps its caps and finite geometry over many seeds', () => {
    for (const id of species) {
      for (let seed = 1; seed <= 12; seed++) {
        const skel = generateSkeleton(PIXEL_RECIPES[id], seed * 7919)
        expect(skel.segments.length).toBeLessThanOrEqual(MAX_PIXEL_SEGMENTS)
        expect(skel.clumps.length).toBeLessThanOrEqual(MAX_PIXEL_CLUMPS)
        expect(skel.segments.length).toBeGreaterThan(10)
        // Plain checks, one assertion per tree (a million expect calls is slow).
        const bad = skel.segments.filter(
          (s) => !(Number.isFinite(s.abs) && Number.isFinite(s.length) && s.birth >= 0 && s.birth <= 100 - GROW_SPAN),
        )
        expect(bad).toEqual([])
      }
    }
  })

  it('a parent is listed and born before its children (growth order)', () => {
    for (const id of species) {
      const skel = generateSkeleton(PIXEL_RECIPES[id], 99)
      for (const s of skel.segments) {
        if (s.parent < 0) continue
        expect(s.parent).toBeLessThan(s.id)
        expect(s.birth).toBeGreaterThanOrEqual(skel.segments[s.parent].birth)
      }
    }
  })

  it('unknown species fall back to grove', () => {
    expect(pixelRecipeFor('not-a-species').id).toBe('grove')
    expect(pixelRecipeFor('constructor').id).toBe('grove')
    expect(isKnownSpecies('not-a-species')).toBe(false)
    expect(isKnownSpecies('constructor')).toBe(false)
    expect(isKnownSpecies(7)).toBe(false)
  })

  it('every playable species has its own recipe; legacy ids borrow the nearest', () => {
    for (const id of species) expect(pixelRecipeFor(id).id).toBe(id)
    for (const id of ['oak', 'bamboo', 'bonsai', 'ginseng', 'lotus']) {
      expect(isKnownSpecies(id)).toBe(true)
      expect(species).toContain(pixelRecipeFor(id).id)
    }
    expect(pixelRecipeFor('lotus').id).toBe('sakura')
  })

  it('conifers grow their side limbs in tiers up the leader', () => {
    const skel = generateSkeleton(PIXEL_RECIPES.pine, 21)
    // Distinct trunk segments that carry a first-level limb.
    const tierParents = new Set(skel.segments.filter((s) => s.depth === 1 && skel.segments[s.parent]?.depth === 0).map((s) => s.parent))
    expect(tierParents.size).toBeGreaterThanOrEqual(5)
    // Each tier carries more than one limb (a ring, not single random buds).
    const perTier = [...tierParents].map((p) => skel.segments.filter((s) => s.parent === p && s.depth === 1).length)
    expect(Math.max(...perTier)).toBeGreaterThanOrEqual(2)
  })
})

describe('organic growth', () => {
  it('only ever adds: what is visible at P stays visible and grows at any larger P', () => {
    for (const id of species) {
      const r = PIXEL_RECIPES[id]
      const skel = generateSkeleton(r, 7)
      const a = createPose(skel)
      const b = createPose(skel)
      for (let p = 0; p < 100; p += 3.7) {
        poseAt(skel, r, p, a)
        poseAt(skel, r, p + 1.3, b)
        let shrank = 0
        for (let i = 0; i < a.n; i++) if (b.grown[i] < a.grown[i] || b.radius[i] + 1e-6 < a.radius[i]) shrank++
        for (let c = 0; c < skel.clumps.length; c++) if (b.clumpOpen[c] < a.clumpOpen[c]) shrank++
        expect(shrank).toBe(0)
      }
    }
  })

  it('starts as a seedling and is complete at 100', () => {
    const r = PIXEL_RECIPES.grove
    const skel = generateSkeleton(r, 5)
    const pose = createPose(skel)
    poseAt(skel, r, 0, pose)
    expect(Array.from(pose.grown).every((g) => g === 0)).toBe(true)
    poseAt(skel, r, 1, pose)
    const born = Array.from(pose.grown).filter((g) => g > 0).length
    expect(born).toBeGreaterThan(0)
    expect(born).toBeLessThan(skel.segments.length * 0.1)
    poseAt(skel, r, 100, pose)
    expect(Array.from(pose.grown).every((g) => g === 1)).toBe(true)
    expect(Array.from(pose.clumpOpen).every((o) => o === 1)).toBe(true)
  })

  it('the trunk thickens as the crown fills (pipe model)', () => {
    const r = PIXEL_RECIPES.grove
    const skel = generateSkeleton(r, 5)
    const pose = createPose(skel)
    poseAt(skel, r, 10, pose)
    const young = pose.radius[0]
    poseAt(skel, r, 90, pose)
    expect(pose.radius[0]).toBeGreaterThan(young * 1.5)
  })
})

describe('wind', () => {
  it('stays bounded at strong wind and settles back when calm', () => {
    const r = PIXEL_RECIPES.willow
    const skel = generateSkeleton(r, 3)
    const pose = createPose(skel)
    const wind = createWind(skel)
    for (let k = 0; k < 600; k++) {
      poseAt(skel, r, 100, pose, wind.theta)
      stepWind(wind, skel, pose, r, 3, k === 10 ? 6 : 0)
    }
    expect(Array.from(wind.theta).every((v) => Number.isFinite(v) && Math.abs(v) < 1)).toBe(true)
    for (let k = 0; k < 900; k++) {
      poseAt(skel, r, 100, pose, wind.theta)
      stepWind(wind, skel, pose, r, 0)
    }
    expect(Math.max(...Array.from(wind.theta).map(Math.abs))).toBeLessThan(0.01)
  })
})

describe('raster', () => {
  it('draws bark and leaves into the buffer, nothing at P = 0 but the ground', () => {
    const r = PIXEL_RECIPES.grove
    const skel = generateSkeleton(r, 11)
    const pose = createPose(skel)
    const buf = createBuffer(200, 200)
    const opts = { lightSign: 1 as const, t: 0, wind: 0 }
    poseAt(skel, r, 0, pose)
    rasterTree(buf, skel, pose, r, opts)
    const groundOnly = buf.data.filter((w) => w !== 0).length
    poseAt(skel, r, 80, pose)
    rasterTree(buf, skel, pose, r, opts)
    const words = new Set(buf.data)
    expect(buf.data.filter((w) => w !== 0).length).toBeGreaterThan(groundOnly * 5)
    expect(words.has(abgr(r.leaf.outline))).toBe(true)
    expect(r.leaf.shades.some((c) => words.has(abgr(c)))).toBe(true)
    expect(words.has(abgr(r.bark.outline))).toBe(true)
  })

  it('abgr packs colours in ImageData byte order', () => {
    const w = abgr(0x112233)
    expect(w & 0xff).toBe(0x11)
    expect((w >>> 8) & 0xff).toBe(0x22)
    expect((w >>> 16) & 0xff).toBe(0x33)
    expect(w >>> 24).toBe(0xff)
  })
})

describe('where the tree meets the ground', () => {
  it.each(Object.values(PIXEL_RECIPES).map((r) => [r.id, r] as const))('%s never draws bark or leaves below its foot', (_id, r) => {
    for (const [seed, P] of [[3, 100], [29, 100], [8, 30], [5, 6]]) {
      const skel = generateSkeleton(r, seed)
      const pose = poseAt(skel, r, P, createPose(skel))
      const buf = createBuffer(260, 236)
      rasterTree(buf, skel, pose, r, { lightSign: 1, t: 0, wind: 0, treeScale: 1 })
      const { groundY } = treeFrame(buf, 1)
      // The flared foot and its roots reach a few pixels toward the viewer; nothing hangs further.
      const lowest = buf.data.findLastIndex((w) => w >>> 24 === 255)
      expect(Math.floor(lowest / buf.width) - groundY, `seed ${seed}, ${P} points`).toBeLessThanOrEqual(Math.ceil(pose.radius[0]) + 2)
      expect(buf.leaf.subarray((groundY + 1) * buf.width).every((v) => v === 0)).toBe(true)
      expect(pose.y1.every((y, i) => pose.grown[i] === 0 || y >= 0)).toBe(true)
    }
  })

  it('a grown trunk is widest at the ground', () => {
    const r = PIXEL_RECIPES.yggdrasil
    const skel = generateSkeleton(r, 4)
    const pose = poseAt(skel, r, 100, createPose(skel))
    const buf = createBuffer(260, 236)
    rasterTree(buf, skel, pose, r, { lightSign: 1, t: 0, wind: 0, treeScale: 1 })
    const { groundY, cx } = treeFrame(buf, 1)
    const width = (y: number) => {
      let n = 0
      for (let x = cx - 40; x < cx + 40; x++) if (buf.data[y * buf.width + x] >>> 24 === 255) n++
      return n
    }
    expect(width(groundY - 2)).toBeGreaterThan(width(groundY - 22) * 1.3)
  })
})
