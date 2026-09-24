import { describe, it, expect, beforeEach } from 'vitest'
import { rollDailyEvent } from '../lib/events'
import { calculateQiReward } from '../engine/qi'
import { calculateSpiritEssence } from '../engine/cultivation'
import { previewNextStreak } from './taskStore'
import { useTaskStore } from './taskStore'
import { useCultivationStore } from './cultivationStore'
import { useQiStore } from './qiStore'
import { useRebirthStore } from './rebirthStore'
import { useTreeGrowthStore } from './treeGrowthStore'
import { useCollectionStore } from './collectionStore'
import { estimateForfeitedQi, previewRebirth } from './rebirthTransaction'

describe('event RNG hardening', () => {
  it('rollDailyEvent never returns undefined for degenerate rng', () => {
    expect(rollDailyEvent([], () => 1).id).toBeTruthy()
    expect(rollDailyEvent([], () => NaN).id).toBeTruthy()
    expect(rollDailyEvent([], () => Infinity).id).toBeTruthy()
  })
})

describe('early economy floors', () => {
  it('cap-1 rewards stay meaningful (no 1/70th starvation)', () => {
    const r = calculateQiReward(5, 0, 1, 1, 1, () => 0.5)
    expect(r).toBeGreaterThanOrEqual(20)
  })

  it('first rebirth yields spendable essence', () => {
    expect(calculateSpiritEssence(1, 1, 0)).toBeGreaterThanOrEqual(3)
  })
})

describe('streak preview', () => {
  it('continuation previews streak+1', () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    const today = new Date().toISOString().slice(0, 10)
    expect(previewNextStreak({ streakCount: 2, lastStreakDay: yesterday, completedAt: null }, today, 0)).toBe(3)
    expect(previewNextStreak({ streakCount: 2, lastStreakDay: today, completedAt: null }, today, 0)).toBe(2)
  })
})

describe('repeating tasks', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
  })

  it('completed repeating tasks recur the next day', () => {
    useTaskStore.getState().addTask({
      name: 'Daily',
      description: '',
      category: 'general',
      difficulty: 3,
      estimatedTime: 10,
      dueDate: null,
      reminder: null,
      repeatType: 'daily',
      repeatInterval: 1,
      subtasks: [],
    })
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().toggleTask(id)
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(true)
    // Simulate next day by backdating completion.
    const yesterday = new Date(Date.now() - 86400000).toISOString()
    useTaskStore.setState({
      tasks: useTaskStore.getState().tasks.map((t) => ({ ...t, completedAt: yesterday })),
    })
    useTaskStore.getState().checkRepeatingTasks()
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
  })
})

describe('breakthrough overflow', () => {
  beforeEach(() => {
    localStorage.clear()
    useCultivationStore.setState({
      progress: { realmRank: 0 as never, subLevel: 0, dantianQi: 0, dantianCapacity: 1000, currentCap: 5, cycleQi: 0 },
    })
  })

  it('carries overflow into the next dantian', () => {
    useCultivationStore.setState({
      progress: { realmRank: 0 as never, subLevel: 0, dantianQi: 1250, dantianCapacity: 1000, currentCap: 5, cycleQi: 0 },
    })
    expect(useCultivationStore.getState().breakthrough()).toBe(true)
    expect(useCultivationStore.getState().progress.dantianQi).toBe(250)
  })
})

describe('rebirth forfeiture preview', () => {
  beforeEach(() => {
    localStorage.clear()
    useCultivationStore.setState({
      progress: { realmRank: 5 as never, subLevel: 0, dantianQi: 1000, dantianCapacity: 1000, currentCap: 5, cycleQi: 500 },
    })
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
    useQiStore.setState({ inventory: { Fire: 2, Water: 1 } })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0 })
    useCollectionStore.setState({ entries: [] })
  })

  it('counts unreleased Qi as forfeited', () => {
    expect(estimateForfeitedQi().copies).toBe(3)
    expect(previewRebirth().forfeitedCopies).toBe(3)
    expect(previewRebirth().forfeitedQiValue).toBeGreaterThan(0)
  })
})
