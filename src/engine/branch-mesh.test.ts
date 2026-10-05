import { describe, it, expect } from 'vitest'
import {
  curveControlPoint,
  isBranchMeshEnabled,
  ROOT_FLARE,
  stripForPath,
  stripForSegment,
  STRIP_SUBDIVISIONS,
} from './branch-mesh'

describe('curveControlPoint', () => {
  it('is the midpoint for straight growth', () => {
    const c = curveControlPoint(0, 10, 0, 5, 0, 0)
    expect(c.x).toBeCloseTo(0, 10)
    expect(c.y).toBeCloseTo(2.5, 10)
  })

  it('is the midpoint without a grandparent', () => {
    const c = curveControlPoint(null, null, 0, 5, 4, 0)
    expect(c.x).toBeCloseTo(2, 10)
    expect(c.y).toBeCloseTo(2.5, 10)
  })

  it('bends toward the turn', () => {
    const straight = curveControlPoint(0, 10, 0, 5, 0, 0)
    const turning = curveControlPoint(0, 10, 0, 5, 5, 5)
    expect(turning.x).not.toBeCloseTo(straight.x, 6)
  })

  it('is deterministic', () => {
    const a = curveControlPoint(1, 2, 3, 4, 5, 6)
    const b = curveControlPoint(1, 2, 3, 4, 5, 6)
    expect(a).toEqual(b)
  })
})

describe('stripForSegment', () => {
  it('emits a closed polygon with 2*(n+1) vertices', () => {
    const poly = stripForSegment(null, null, 0, 10, 0, 0, { baseWidth: 4, tipWidth: 2 })
    expect(poly.length).toBe(2 * (STRIP_SUBDIVISIONS + 1) * 2)
    for (const v of poly) expect(Number.isFinite(v)).toBe(true)
  })

  // Winding: left edge base→tip (pairs 0..n-1), then right edge tip→base.
  const pairWidth = (poly: number[], leftIdx: number, rightIdx: number) =>
    Math.hypot(poly[leftIdx * 2] - poly[rightIdx * 2], poly[leftIdx * 2 + 1] - poly[rightIdx * 2 + 1])

  it('tapers: base cross-section is wider than the tip', () => {
    const poly = stripForSegment(null, null, 0, 10, 0, 0, { baseWidth: 6, tipWidth: 2 })
    const n = STRIP_SUBDIVISIONS + 1
    const baseW = pairWidth(poly, 0, 2 * n - 1)
    const tipW = pairWidth(poly, n - 1, n)
    expect(baseW).toBeGreaterThan(tipW)
    expect(baseW).toBeCloseTo(6, 6)
    expect(tipW).toBeCloseTo(2, 6)
  })

  it('flares trunk-base segments', () => {
    const plain = stripForSegment(null, null, 0, 10, 0, 0, { baseWidth: 6, tipWidth: 2 })
    const flared = stripForSegment(null, null, 0, 10, 0, 0, { baseWidth: 6, tipWidth: 2, flared: true })
    const n = STRIP_SUBDIVISIONS + 1
    expect(pairWidth(flared, 0, 2 * n - 1)).toBeCloseTo(pairWidth(plain, 0, 2 * n - 1) * ROOT_FLARE, 6)
  })

  it('degenerate zero-length segments do not produce NaN', () => {
    const poly = stripForSegment(5, 5, 5, 5, 5, 5, { baseWidth: 2, tipWidth: 1 })
    for (const v of poly) expect(Number.isFinite(v)).toBe(true)
  })
})

describe('stripForPath', () => {
  const stations = [
    { x: 0, y: 10, width: 6 },
    { x: 0, y: 5, width: 4 },
    { x: 2, y: 0, width: 2 },
  ]

  it('emits one continuous polygon across all spans', () => {
    const poly = stripForPath(stations)
    const centers = (stations.length - 1) * STRIP_SUBDIVISIONS + 1
    expect(poly.length).toBe(centers * 4)
    for (const v of poly) expect(Number.isFinite(v)).toBe(true)
  })

  it('returns empty for fewer than two stations', () => {
    expect(stripForPath([])).toEqual([])
    expect(stripForPath([{ x: 0, y: 0, width: 2 }])).toEqual([])
  })

  it('tapers along the whole path and flares the base', () => {
    const plain = stripForPath(stations)
    const flared = stripForPath(stations, true)
    const pairWidth = (poly: number[], leftIdx: number, rightIdx: number) =>
      Math.hypot(poly[leftIdx * 2] - poly[rightIdx * 2], poly[leftIdx * 2 + 1] - poly[rightIdx * 2 + 1])
    const n = (stations.length - 1) * STRIP_SUBDIVISIONS + 1
    expect(pairWidth(plain, 0, 2 * n - 1)).toBeCloseTo(6, 6)
    expect(pairWidth(plain, n - 1, n)).toBeCloseTo(2, 6)
    expect(pairWidth(flared, 0, 2 * n - 1)).toBeCloseTo(6 * ROOT_FLARE, 6)
    // Flare decays: the tip matches the unflared path.
    expect(pairWidth(flared, n - 1, n)).toBeCloseTo(pairWidth(plain, n - 1, n), 6)
  })

  it('passes through joints: edge midpoint equals the joint station', () => {
    const path = stripForPath(stations)
    const n = (stations.length - 1) * STRIP_SUBDIVISIONS + 1
    // Pair j holds the left edge of center j; pair (2n-1-j) its right edge.
    const j = STRIP_SUBDIVISIONS
    const midX = (path[j * 2] + path[(2 * n - 1 - j) * 2]) / 2
    const midY = (path[j * 2 + 1] + path[(2 * n - 1 - j) * 2 + 1]) / 2
    expect(midX).toBeCloseTo(stations[1].x, 6)
    expect(midY).toBeCloseTo(stations[1].y, 6)
  })

  it('degenerate duplicate stations do not produce NaN', () => {
    const poly = stripForPath([
      { x: 5, y: 5, width: 2 },
      { x: 5, y: 5, width: 2 },
      { x: 5, y: 5, width: 1 },
    ])
    for (const v of poly) expect(Number.isFinite(v)).toBe(true)
  })
})

describe('isBranchMeshEnabled', () => {
  it('defaults on, honors the off flag', () => {
    expect(isBranchMeshEnabled({ getItem: () => null })).toBe(true)
    expect(isBranchMeshEnabled({ getItem: () => 'off' })).toBe(false)
  })
})
