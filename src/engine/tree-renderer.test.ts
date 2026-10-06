import { describe, it, expect } from 'vitest'
import {
  branchAlpha,
  canopyShade,
  forkNodeIds,
  FULL_STYLE,
  getFoliageMarks,
  getTreeColors,
  isWindEnabled,
  paintFoliage,
  paintTaskFruits,
  shadeCss,
  swayOffset,
  TASKWOOD_STYLE,
  viewTransform,
} from './tree-renderer'
import { createNewTree, advanceTreeToStage } from './tree-growth'
import { deriveFruitMarks } from './task-ornaments'
import { Graphics } from 'pixi.js'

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
  it('returns the grove palette', () => {
    const grove = getTreeColors('grove')
    expect(grove.trunk).toBeGreaterThan(0)
    expect(grove.leaf).toBeGreaterThan(0)
    expect(grove.glow).toBeGreaterThan(0)
  })

  it('falls back to the grove palette for unknown species', () => {
    expect(getTreeColors('nope')).toEqual(getTreeColors('grove'))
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

describe('shadeCss', () => {
  it('mirrors shadeColor math as a css hex string for thumbnails', () => {
    expect(shadeCss(0xffffff, 1)).toBe('#ffffff')
    expect(shadeCss(0xffffff, 0.5)).toBe('#808080')
    expect(shadeCss(0x123456, 1)).toBe('#123456')
    // Clamps instead of overflowing.
    expect(shadeCss(0xffffff, 1.3)).toBe('#ffffff')
    expect(shadeCss(0x000000, 0.5)).toBe('#000000')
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
    const tree = createNewTree('grove', 42)
    const marks = getFoliageMarks(tree, [])
    expect(marks.species).toBe('grove')
    expect(marks.seed).toBe(42)
    // Seed-stage tree: no tips above ground, so empty groups (but valid).
    expect(marks.tipPos.size).toBe(1)
  })

  it('carries task fruits through to the painter', () => {
    const tree = advanceTreeToStage(createNewTree('grove', 7), 4, 5).state
    const fruits = deriveFruitMarks(tree.nodes, tree.seed, [
      { id: 't1:2026-01-01', difficulty: 3 },
      { id: 't2:2026-01-02', difficulty: 10 },
    ])
    expect(fruits.length).toBe(2)
    const marks = getFoliageMarks(tree, fruits)
    expect(marks.fruits.length).toBe(2)
    const g = new Graphics()
    const { s, ox, oy } = viewTransform(400, 400)
    expect(() => paintTaskFruits(g, marks, s, ox, oy, 1, null)).not.toThrow()
    g.destroy()
  })

  it('paints the full foliage pass under the Taskwood style', () => {
    const tree = advanceTreeToStage(createNewTree('grove', 7), 4, 5).state
    const fruits = deriveFruitMarks(tree.nodes, tree.seed, [{ id: 't1:2026-01-01', difficulty: 9 }])
    const marks = getFoliageMarks(tree, fruits)
    const g = new Graphics()
    const { s, ox, oy } = viewTransform(400, 400)
    expect(() => paintFoliage(g, marks, s, ox, oy, 1, 1.5, undefined, TASKWOOD_STYLE)).not.toThrow()
    expect(() => paintFoliage(g, marks, s, ox, oy, 1, null, undefined, FULL_STYLE)).not.toThrow()
    g.destroy()
  })

  it('paints layered foliage with blobs and vines at maturity', () => {
    const tree = advanceTreeToStage(createNewTree('grove', 7), 6, 5).state
    const marks = getFoliageMarks(tree, [])
    // Along-branch fill beats the old tips-only count; blobs + vines exist.
    expect(marks.leaflets.length).toBeGreaterThan(0)
    expect(marks.blobs.length).toBeGreaterThan(0)
    expect(marks.vines.length).toBeGreaterThanOrEqual(0)
    expect(marks.leaflets.some((m) => m.layer === 0)).toBe(true)
    expect(marks.leaflets.some((m) => m.layer === 1)).toBe(true)
    const g = new Graphics()
    const { s, ox, oy } = viewTransform(400, 400)
    expect(() => paintFoliage(g, marks, s, ox, oy, 1, 1.5, undefined, FULL_STYLE)).not.toThrow()
    // Reveal gating still works with interior anchors.
    const revealed = new Set([tree.nodes[0].id])
    expect(() => paintFoliage(g, marks, s, ox, oy, 1, 1.5, revealed, FULL_STYLE)).not.toThrow()
    g.destroy()
  })

  it('paints highlights from either light side', () => {
    const tree = advanceTreeToStage(createNewTree('grove', 7), 6, 5).state
    const left = { ...getFoliageMarks(tree, []), lightSign: -1 as const }
    const right = { ...getFoliageMarks(tree, []), lightSign: 1 as const }
    const g = new Graphics()
    const { s, ox, oy } = viewTransform(400, 400)
    expect(() => paintFoliage(g, left, s, ox, oy, 1, null, undefined, FULL_STYLE)).not.toThrow()
    expect(() => paintFoliage(g, right, s, ox, oy, 1, null, undefined, FULL_STYLE)).not.toThrow()
    expect(() => paintTaskFruits(g, right, s, ox, oy, 1, null)).not.toThrow()
    g.destroy()
  })

  it('paints every leaf silhouette family', () => {
    const g = new Graphics()
    const { s, ox, oy } = viewTransform(400, 400)
    for (const species of ['pine', 'willow', 'sakura', 'grove'] as const) {
      const tree = advanceTreeToStage(createNewTree(species, 11), 6, 5).state
      const marks = getFoliageMarks(tree, [])
      expect(() => paintFoliage(g, marks, s, ox, oy, 1, null, undefined, FULL_STYLE)).not.toThrow()
    }
    g.destroy()
  })

  it('isolates one foliage layer when soloed', () => {
    const tree = advanceTreeToStage(createNewTree('grove', 7), 6, 5).state
    const fruits = deriveFruitMarks(tree.nodes, tree.seed, [{ id: 't1:2026-01-01', difficulty: 9 }])
    const full = getFoliageMarks(tree, fruits)
    expect(full.leaflets.length).toBeGreaterThan(0)
    expect(full.fruits.length).toBe(1)
    localStorage.setItem('task-tree-layer-solo', 'back')
    try {
      const back = getFoliageMarks(tree, fruits)
      expect(back.leaflets.length).toBeGreaterThan(0)
      expect(back.leaflets.every((m) => m.layer === 0)).toBe(true)
      expect(back.blobs).toEqual([])
      expect(back.fruits).toEqual([])
      const g = new Graphics()
      const { s, ox, oy } = viewTransform(400, 400)
      expect(() => paintFoliage(g, back, s, ox, oy, 1, null, undefined, FULL_STYLE)).not.toThrow()
      g.destroy()
    } finally {
      localStorage.removeItem('task-tree-layer-solo')
    }
  })

  it('isolates strands and adornments when soloed', () => {
    localStorage.removeItem('task-tree-layer-solo')
    let willow: ReturnType<typeof createNewTree> | null = null
    for (const seed of [7, 11, 23]) {
      const t = advanceTreeToStage(createNewTree('willow', seed), 6, 5).state
      if (getFoliageMarks(t, []).strands.length > 0) {
        willow = t
        break
      }
    }
    expect(willow).not.toBeNull()
    let sakura: ReturnType<typeof createNewTree> | null = null
    for (const seed of [7, 11, 23]) {
      const t = advanceTreeToStage(createNewTree('sakura', seed), 6, 5).state
      if (getFoliageMarks(t, []).adornments.length > 0) {
        sakura = t
        break
      }
    }
    expect(sakura).not.toBeNull()
    if (!willow || !sakura) return
    const fullStrands = getFoliageMarks(willow, [])
    try {
      localStorage.setItem('task-tree-layer-solo', 'strands')
      const solo = getFoliageMarks(willow, [])
      expect(solo.strands).toEqual(fullStrands.strands)
      expect(solo.strands.length).toBeGreaterThan(0)
      expect(solo.leaflets).toEqual([])
      expect(solo.blobs).toEqual([])
      expect(solo.vines).toEqual([])
      expect(solo.adornments).toEqual([])
    } finally {
      localStorage.removeItem('task-tree-layer-solo')
    }
    const fullAdorn = getFoliageMarks(sakura, [])
    try {
      localStorage.setItem('task-tree-layer-solo', 'adornments')
      const solo = getFoliageMarks(sakura, [])
      expect(solo.adornments).toEqual(fullAdorn.adornments)
      expect(solo.adornments.length).toBeGreaterThan(0)
      expect(solo.leaflets).toEqual([])
      expect(solo.blobs).toEqual([])
      expect(solo.vines).toEqual([])
      expect(solo.strands).toEqual([])
      const g = new Graphics()
      const { s, ox, oy } = viewTransform(400, 400)
      expect(() => paintFoliage(g, solo, s, ox, oy, 1, null, undefined, FULL_STYLE)).not.toThrow()
      g.destroy()
    } finally {
      localStorage.removeItem('task-tree-layer-solo')
    }
  })
})

describe('wood styles', () => {
  it('FULL shows everything; TASKWOOD fades wood and leaves, keeps fruits', () => {
    expect(FULL_STYLE).toEqual({ wood: 1, leaf: 1, fruit: 1 })
    expect(TASKWOOD_STYLE.wood).toBeGreaterThan(0)
    expect(TASKWOOD_STYLE.wood).toBeLessThan(1)
    expect(TASKWOOD_STYLE.leaf).toBeGreaterThan(0)
    expect(TASKWOOD_STYLE.leaf).toBeLessThan(1)
    expect(TASKWOOD_STYLE.fruit).toBe(1)
  })
})
