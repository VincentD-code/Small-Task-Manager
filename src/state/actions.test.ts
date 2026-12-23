import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewTaskInput } from '../domain/types'
import { on } from '../platform/events'
import { addAndCompleteTask, completeTask, startSeason, toggleTaskCompletion, uncompleteTask } from './actions'
import { useFruitStore } from './fruitStore'
import { useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

const input = (over: Partial<NewTaskInput> = {}): NewTaskInput => ({
  name: 'Read ch. 3', description: '', category: '', difficulty: 5, estimatedTime: 0,
  dueDate: null, reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [], ...over,
})

describe('game actions', () => {
  let off = () => {}
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
    useFruitStore.setState({ fruits: [] })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0, unlockedSpecies: ['grove', 'maple'] })
  })
  afterEach(() => off())

  it('completeTask roots one fruit, grows the tree and emits once', () => {
    const rooted = vi.fn()
    off = on('fruit-rooted', rooted)
    useTaskStore.getState().addTask(input())
    const id = useTaskStore.getState().tasks[0].id
    expect(completeTask(id)).toBe(true)
    expect(completeTask(id)).toBe(false) // already done: no ghost fruit
    expect(useFruitStore.getState().fruits).toHaveLength(1)
    expect(useTreeGrowthStore.getState().tree?.growthStage).toBeGreaterThan(0)
    expect(rooted).toHaveBeenCalledTimes(1)
    expect(rooted.mock.calls[0][0]).toMatchObject({ taskName: 'Read ch. 3', difficulty: 5 })
  })

  it('uncompleteTask removes the fruit but keeps the branches', () => {
    useTaskStore.getState().addTask(input())
    const id = useTaskStore.getState().tasks[0].id
    toggleTaskCompletion(id)
    const stage = useTreeGrowthStore.getState().tree?.growthStage
    uncompleteTask(id)
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
    expect(useFruitStore.getState().fruits).toHaveLength(0)
    expect(useTreeGrowthStore.getState().tree?.growthStage).toBe(stage)
  })

  it('Dev simulation keeps the season species (review E6)', () => {
    startSeason('maple')
    const generation = useTreeGrowthStore.getState().generation
    addAndCompleteTask(input({ difficulty: 9 }))
    expect(useTreeGrowthStore.getState().tree?.species).toBe('maple')
    expect(useTreeGrowthStore.getState().generation).toBe(generation)
    expect(useTreeGrowthStore.getState().archive).toHaveLength(0)
  })

  it('startSeason archives fruits, clears them and plants an unlocked species', () => {
    const started = vi.fn()
    off = on('season-started', started)
    addAndCompleteTask(input({ difficulty: 10 }))
    expect(startSeason('maple')).toBe('maple')
    expect(useFruitStore.getState().fruits).toHaveLength(0)
    expect(useTreeGrowthStore.getState().archive[0].fruits).toHaveLength(1)
    expect(started).toHaveBeenCalledWith({ season: 2, species: 'maple' })
    expect(startSeason('yggdrasil')).toBe('grove') // locked → grove
  })
})
