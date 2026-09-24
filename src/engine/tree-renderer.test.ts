import { describe, it, expect } from 'vitest'
import {
  branchAlpha,
  canopyShade,
  forkNodeIds,
  getFoliageMarks,
  getTreeColors,
  isWindEnabled,
  swayOffset,
  viewTransform,
} from './tree-renderer'
import { createNewTree } from './tree-growth'
import { getVisualOverrides } from '../lib/mutation-visuals'
import type { Mutation } from '../types'

describe('viewTransform', () => {
  it('uses uniform scale so wide panels do not stretch the tree', () => {
    const t = viewTransform(800, 400)
    expect(t.s).toBeCloseTo(4, 10)
    expect(t.ox).toBeCloseTo(200, 10)
    expect(t.oy).toBeCloseTo(0, 10)
  })

  it('centers a tall panel', () => {
    const t = viewTransform(400, 800)
    expect(t.s).toBeCloseTo(4, 10)
    expect(t.ox).toBeCloseTo(0, 10)
    expect(t.oy).toBeCloseTo(200, 10)
  })
})

describe('branchAlpha', () => {
  it('scales with thickness and caps at 1', () => {
    expect(branchAlpha(1, 6)).toBeLessThan(branchAlpha(6, 6))
    expect(branchAlpha(6, 6)).toBe(1)
    expect(branchAlpha(100, 6)).toBe(1)
  })
})

describe('getTreeColors', () => {
  it('falls back to species palette for unknown mutations', () => {
    const oak = getTreeColors('oak', [])
    const unknown = getTreeColors('oak', [{ id: 'nope', name: 'Nope', tier: 'common', description: '' } as Mutation])
    expect(unknown).toEqual(oak)
  })

  it('applies mutation overrides', () => {
    const base = getTreeColors('oak', [])
    const ember = getTreeColors('oak', [{ id: 'ember_core', name: 'Ember', tier: 'rare', description: '' } as Mutation])
    expect(ember.leaf).not.toBe(base.leaf)
  })
})

describe('forkNodeIds', () => {
  it('finds fork parents and ignores chains and roots', () => {
    const nodes = [
      { id: 0, parentId: null },
      { id: 1, parentId: 0 },
      { id: 2, parentId: 1 },
      { id: 3, parentId: 1 },
      { id: 4, parentId: 2 },
    ]
    expect(forkNodeIds(nodes)).toEqual(new Set([1]))
  })

  it('is empty for a bare chain', () => {
    expect(forkNodeIds([
      { id: 0, parentId: null },
      { id: 1, parentId: 0 },
    ])).toEqual(new Set())
  })
})

describe('canopyShade', () => {
  it('darkens inner wood, keeps outer growth bright', () => {
    expect(canopyShade(0)).toBeLessThan(1)
    expect(canopyShade(2)).toBeLessThan(1)
    expect(canopyShade(3)).toBe(1)
  })
})

describe('swayOffset', () => {
  it('is deterministic and bounded', () => {
    const a = swayOffset(42, 99, 3, 1.5)
    const b = swayOffset(42, 99, 3, 1.5)
    expect(a).toEqual(b)
    expect(Math.abs(a.dx)).toBeLessThanOrEqual(0.3 + 3 * 0.14 + 1e-9)
    expect(Math.abs(a.dy)).toBeLessThanOrEqual((0.3 + 3 * 0.14) * 0.4 + 1e-9)
  })

  it('varies phase per tip and grows with order', () => {
    const a = swayOffset(1, 99, 1, 1.0)
    const b = swayOffset(2, 99, 1, 1.0)
    expect(a.dx).not.toBe(b.dx)
    const low = swayOffset(1, 99, 0, Math.PI / 2 / 1.3)
    const high = swayOffset(1, 99, 3, Math.PI / 2 / 1.3)
    // Same phase, larger order amplitude scales both axes.
    expect(Math.abs(high.dx) + Math.abs(high.dy)).toBeGreaterThanOrEqual(
      Math.abs(low.dx) + Math.abs(low.dy),
    )
  })
})

describe('isWindEnabled', () => {
  it('defaults on, honors the off flag', () => {
    expect(isWindEnabled({ getItem: () => null })).toBe(true)
    expect(isWindEnabled({ getItem: () => 'off' })).toBe(false)
  })
})

describe('getFoliageMarks', () => {
  it('derives cached foliage from a grown tree', () => {
    const tree = createNewTree('oak', 42)
    const marks = getFoliageMarks(tree, [])
    expect(marks.species).toBe('oak')
    expect(marks.seed).toBe(42)
    // Seed-stage tree: no tips above ground, so empty groups (but valid).
    expect(marks.tipPos.size).toBe(1)
  })
})

describe('mutation visuals', () => {
  it('whisperwind is no longer a visual no-op', () => {
    const out = getVisualOverrides([{ id: 'whisperwind', name: 'W', tier: 'common', description: '' } as Mutation])
    expect(Object.keys(out).length).toBeGreaterThan(0)
  })

  it('thickness multipliers compose', () => {
    const out = getVisualOverrides([
      { id: 'thorned_bark', name: 'T', tier: 'common', description: '' } as Mutation,
      { id: 'timber_giant', name: 'G', tier: 'rare', description: '' } as Mutation,
    ])
    expect(out.thicknessMult).toBeCloseTo(1.1 * 1.3, 10)
  })
})
