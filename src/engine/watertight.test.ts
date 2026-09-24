import { describe, it, expect } from 'vitest'
import {
  calculateDropChance,
  calculateQiReward,
  calculateStreakOrStreakBreak,
  rollQiType,
} from './qi'
import {
  calculateCapIncreaseForRebirth,
  calculateSpiritEssence,
  calculateTotalQiToCap,
  getTreeStageName,
} from './cultivation'
import {
  getWeightedRarity,
  predictTopAffinities,
  rollMutations,
} from './mutations'
import {
  advanceTreeToStage,
  createNewTree,
  growTree,
} from './tree-growth'

function seq(values: number[]): () => number {
  let i = 0
  return () => values[i++ % values.length]
}

describe('seeded RNG determinism', () => {
  it('rollQiType is reproducible with the same sequence', () => {
    const a = rollQiType(5, 10, seq([0.5, 0.3, 0.7]))
    const b = rollQiType(5, 10, seq([0.5, 0.3, 0.7]))
    expect(a).toEqual(b)
  })

  it('rollMutations is reproducible with the same sequence', () => {
    const hist = ['Fire', 'Fire', 'Lava']
    const a = rollMutations(hist, 2, seq([0.4, 0.2]))
    const b = rollMutations(hist, 2, seq([0.4, 0.2]))
    expect(a).toEqual(b)
  })

  it('getWeightedRarity is reproducible', () => {
    expect(getWeightedRarity(5, seq([0.99]))).toBe(getWeightedRarity(5, seq([0.99])))
  })
})

describe('degenerate RNG clamping', () => {
  it('rollQiType never returns undefined with rng()=1', () => {
    for (let i = 0; i < 20; i++) {
      const r = rollQiType(10, 100, () => 1)
      expect(r === null || typeof r.name === 'string').toBe(true)
    }
  })

  it('rollQiType handles NaN rng without crashing', () => {
    const r = rollQiType(5, 5, () => NaN)
    expect(r === null || typeof r?.name === 'string').toBe(true)
  })

  it('rollMutations never returns corrupt entries with rng()=1', () => {
    const [m] = rollMutations(['Fire'], 0, () => 1)
    expect(m.id).toBeTruthy()
    expect(m.name).toBeTruthy()
  })

  it('getWeightedRarity stays in-tier with extreme weights', () => {
    expect(getWeightedRarity(Infinity, seq([0.5]))).toBe('common')
    expect(getWeightedRarity(-10, seq([0.5]))).toBe('common')
    expect(getWeightedRarity(NaN, seq([0.5]))).toBe('common')
  })
})

describe('finite guards', () => {
  it('calculateTotalQiToCap terminates on Infinity/NaN', () => {
    expect(calculateTotalQiToCap(Infinity)).toBe(0)
    expect(calculateTotalQiToCap(NaN)).toBe(0)
    expect(calculateTotalQiToCap(-5)).toBe(0)
  })

  it('calculateSpiritEssence stays finite and >= 1', () => {
    for (const v of [
      calculateSpiritEssence(NaN, 1, 0),
      calculateSpiritEssence(0, NaN, NaN),
      calculateSpiritEssence(70, 100, 5),
    ]) {
      expect(Number.isFinite(v)).toBe(true)
      expect(v).toBeGreaterThanOrEqual(1)
    }
  })

  it('calculateCapIncreaseForRebirth stays finite', () => {
    expect(Number.isFinite(calculateCapIncreaseForRebirth(NaN, NaN))).toBe(true)
    expect(Number.isFinite(calculateCapIncreaseForRebirth(Infinity, 15))).toBe(true)
    expect(calculateCapIncreaseForRebirth(-5, -2)).toBeGreaterThanOrEqual(1)
  })

  it('calculateQiReward caps absurd absorption', () => {
    expect(calculateQiReward(10, 100, 3, 70, Infinity)).toBeLessThanOrEqual(10_000_000)
  })

  it('getTreeStageName falls back instead of undefined', () => {
    expect(typeof getTreeStageName(99 as never)).toBe('string')
  })

  it('calculateDropChance treats NaN streak as 0', () => {
    expect(calculateDropChance(1, NaN)).toBeCloseTo(calculateDropChance(1, 0), 10)
  })

  it('NaN grace behaves like zero grace', () => {
    const twoDaysAgo = new Date('2026-07-01')
    const now = new Date('2026-07-03')
    const nan = calculateStreakOrStreakBreak(twoDaysAgo, now, 5, NaN)
    const zero = calculateStreakOrStreakBreak(twoDaysAgo, now, 5, 0)
    expect(nan).toEqual(zero)
  })
})

describe('tree growth termination', () => {
  it('growTree handles non-finite stepsPerStage', () => {
    const tree = createNewTree('oak', 7)
    const inf = growTree(tree, Infinity)
    expect(inf.state.growthStage).toBeGreaterThanOrEqual(0)
    const neg = growTree(tree, -3)
    expect(neg.state.growthStage).toBe(tree.growthStage)
  })

  it('advanceTreeToStage recovers corrupt (out-of-reach) points via the drip', () => {
    const tree = createNewTree('oak', 7)
    const stalled = {
      ...tree,
      points: tree.points.map((p) => ({ ...p, x: 10000, y: 10000 })),
    }
    const start = Date.now()
    const grown = advanceTreeToStage(stalled, 10)
    expect(Date.now() - start).toBeLessThan(5000)
    // Fresh reachable fringe points re-seed growth: the tree resumes instead
    // of stalling forever.
    expect(grown.state.growthStage).toBeGreaterThan(stalled.growthStage)
    expect(grown.state.nodes.length).toBeGreaterThan(stalled.nodes.length)
  })

  it('advanceTreeToStage terminates with zero steps per stage', () => {
    const tree = createNewTree('oak', 7)
    const start = Date.now()
    const grown = advanceTreeToStage(tree, 10, 0)
    expect(Date.now() - start).toBeLessThan(5000)
    expect(grown.state.growthStage).toBe(tree.growthStage)
    expect(grown.newNodes).toEqual([])
  })
})

describe('predictTopAffinities', () => {
  it('detects fire affinity', () => {
    expect(predictTopAffinities(['Fire', 'Fire', 'Lava'])).toContain('fire')
  })

  it('returns empty for empty/unknown history', () => {
    expect(predictTopAffinities([])).toEqual([])
    expect(predictTopAffinities(['NotARealQi'])).toEqual([])
  })
})
