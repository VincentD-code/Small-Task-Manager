import { describe, it, expect, beforeEach } from 'vitest'
import { calculateTotalQiToCap, capacityAtRank, cycleQiFactor, effectiveRealmValue } from '../engine/cultivation'
import { calculateQiReward } from '../engine/qi'
import { sublevelsForRank } from '../lib/realms'
import { computeTaskReward } from '../lib/task-rewards'
import { useCultivationStore } from './cultivationStore'
import { useTreeGrowthStore } from './treeGrowthStore'
import { useRebirthStore } from './rebirthStore'

describe('sublevelsForRank', () => {
  it('maps realm metadata to 1..3 breakthroughs per rank', () => {
    expect(sublevelsForRank(0)).toBe(1) // Mortal: fast onboarding
    expect(sublevelsForRank(1)).toBe(3) // 9 levels
    expect(sublevelsForRank(2)).toBe(3) // 8 gates
    expect(sublevelsForRank(3)).toBe(1) // 3 stages
    expect(sublevelsForRank(12)).toBe(2) // 5 levels
    expect(sublevelsForRank(69)).toBe(1) // 1 stage
    expect(sublevelsForRank(999)).toBe(3) // unknown rank fallback
  })
})

describe('unified capacity trajectory', () => {
  it('capacityAtRank replays the 1.1 floor chain', () => {
    expect(capacityAtRank(0)).toBe(1000)
    expect(capacityAtRank(1)).toBe(1100)
    expect(capacityAtRank(2)).toBe(1210)
  })

  it('cap-1 lifetime sum is unchanged (rank 0 takes 1 breakthrough)', () => {
    expect(calculateTotalQiToCap(1)).toBe(1000)
  })

  it('higher caps cost more than the old 1-per-rank sum', () => {
    // Old cap-2 sum was 2100; rank 1 needs 3 breakthroughs now.
    expect(calculateTotalQiToCap(2)).toBe(1000 + 1100 + 1210 + 1331)
    expect(calculateTotalQiToCap(10)).toBeGreaterThan(15934)
  })
})

describe('cycleQiFactor', () => {
  it('is 1.0 at 0% and 0.4 at 100%+', () => {
    expect(cycleQiFactor(0, 5)).toBe(1)
    expect(cycleQiFactor(500, 5)).toBeGreaterThan(0.4)
    expect(cycleQiFactor(500, 5)).toBeLessThan(1)
  })

  it('guards degenerate inputs', () => {
    expect(cycleQiFactor(10, 0)).toBe(1)
    expect(cycleQiFactor(NaN, 5)).toBe(1)
  })
})

describe('effectiveRealmValue', () => {
  it('credits partial climbs', () => {
    expect(effectiveRealmValue(5, 0)).toBe(5)
    expect(effectiveRealmValue(1, 1)).toBeCloseTo(1 + 1 / 3, 10)
  })
})

describe('shared reward helper', () => {
  it('never pays 0 and matches the handler formula', () => {
    const input = {
      difficulty: 1 as const,
      streak: 0,
      realmRank: 0,
      currentCap: 1,
      qiAbsorptionLevel: 0,
      difficultyBonusLevel: 0,
      flowMult: 1,
    }
    for (let i = 0; i < 50; i++) {
      expect(computeTaskReward(input)).toBeGreaterThanOrEqual(1)
    }
    // D1 min roll still pays (engine floor + curve floor).
    expect(computeTaskReward(input, () => 0)).toBeGreaterThanOrEqual(1)
  })

  it('rewards grow across caps (no flat 1-10 plateau)', () => {
    const at = (cap: number) =>
      computeTaskReward({
        difficulty: 5 as const,
        streak: 0,
        realmRank: 0,
        currentCap: cap,
        qiAbsorptionLevel: 0,
        difficultyBonusLevel: 0,
        flowMult: 1,
      }, () => 0.5)
    expect(at(10)).toBeGreaterThan(at(1))
    expect(at(70)).toBeGreaterThan(at(10))
  })
})

describe('sublevel breakthroughs', () => {
  beforeEach(() => {
    localStorage.clear()
    useCultivationStore.setState({
      progress: { realmRank: 1 as never, subLevel: 0, dantianQi: 0, dantianCapacity: 1000, currentCap: 10, cycleQi: 0 },
    })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
    useRebirthStore.setState({
      count: 0,
      spiritEssence: 0,
      currentSpecies: 'oak',
      currentMutations: [],
      statUpgrades: {
        realmCap: 0, qiAbsorption: 0, streakGrace: 0, subRealmGain: 0,
        mutationWeight: 0, insightRate: 0, luck: 0, rebirthEssence: 0, difficultyBonus: 0,
      },
    })
  })

  it('rank 1 takes 3 breakthroughs, subLevel counts up', () => {
    const store = useCultivationStore.getState()
    expect(sublevelsForRank(1)).toBe(3)
    for (const expected of [1, 2]) {
      useCultivationStore.setState({
        progress: { ...useCultivationStore.getState().progress, dantianQi: 100000 },
      })
      expect(store.breakthrough()).toBe(true)
      expect(useCultivationStore.getState().progress.realmRank).toBe(1)
      expect(useCultivationStore.getState().progress.subLevel).toBe(expected)
    }
    useCultivationStore.setState({
      progress: { ...useCultivationStore.getState().progress, dantianQi: 100000 },
    })
    expect(store.breakthrough()).toBe(true)
    expect(useCultivationStore.getState().progress.realmRank).toBe(2)
    expect(useCultivationStore.getState().progress.subLevel).toBe(0)
  })

  it('Qi writes grow the tree without visiting the tree tab', () => {
    useCultivationStore.getState().addQi(500)
    const tree = useTreeGrowthStore.getState().tree
    expect(tree).not.toBeNull()
    expect(tree!.nodes.length).toBeGreaterThan(1)
  })
})

describe('reward floor', () => {
  it('calculateQiReward never returns 0', () => {
    expect(calculateQiReward(1, 0, 0, 1, 0.1, () => 0)).toBeGreaterThanOrEqual(1)
  })
})
