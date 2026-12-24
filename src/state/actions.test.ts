import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewTaskInput } from '../domain/types'
import { on } from '../platform/events'
import { addAndCompleteTask, clearCompletedTasks, completeTask, deleteTask, startSeason, toggleTaskCompletion, uncompleteTask } from './actions'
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
    expect(useTreeGrowthStore.getState().tree?.grownPoints).toBe(5)
    expect(rooted).toHaveBeenCalledTimes(1)
    expect(rooted.mock.calls[0][0]).toMatchObject({ taskName: 'Read ch. 3', difficulty: 5 })
  })

  it('flags the completion that makes a World Tree, once (season prompt)', () => {
    const rooted = vi.fn()
    off = on('fruit-rooted', rooted)
    // 9 × D10 = 90 points: one short of World Tree (100).
    for (let i = 0; i < 9; i++) addAndCompleteTask(input({ name: `Big ${i}`, difficulty: 10 }))
    expect(rooted.mock.calls.every(([e]) => !e.reachedWorldTree)).toBe(true)
    addAndCompleteTask(input({ name: 'Crown', difficulty: 10 }))
    expect(rooted.mock.calls[9][0]).toMatchObject({ reachedWorldTree: true, worldTree: true })
    addAndCompleteTask(input({ name: 'After', difficulty: 3 }))
    expect(rooted.mock.calls[10][0]).toMatchObject({ reachedWorldTree: false, worldTree: true })
  })

  it('a new season starts with the overflow as a head start (capped), and grows to it', () => {
    // 12 × D10 = 120 points: 20 past World Tree, capped at 16 (stage 4).
    for (let i = 0; i < 12; i++) addAndCompleteTask(input({ name: `Big ${i}`, difficulty: 10 }))
    startSeason('grove')
    expect(useTreeGrowthStore.getState().carryPoints).toBe(16)
    expect(useTreeGrowthStore.getState().tree?.grownPoints).toBe(16)
    // A season that ends short of World Tree carries nothing.
    addAndCompleteTask(input({ name: 'Small', difficulty: 2 }))
    startSeason('grove')
    expect(useTreeGrowthStore.getState().carryPoints).toBe(0)
  })

  it('uncompleteTask removes the fruit but keeps the branches', () => {
    useTaskStore.getState().addTask(input())
    const id = useTaskStore.getState().tasks[0].id
    toggleTaskCompletion(id)
    const grown = useTreeGrowthStore.getState().tree?.grownPoints
    uncompleteTask(id)
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
    expect(useFruitStore.getState().fruits).toHaveLength(0)
    expect(useTreeGrowthStore.getState().tree?.grownPoints).toBe(grown)
    expect(grown).toBe(5)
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

  it('Undo after completing restores the task exactly and drops only that fruit', () => {
    let undo = () => {}
    off = on('fruit-rooted', (e) => (undo = e.undo))
    useTaskStore.getState().addTask(input({ repeatType: 'daily', dueDate: '2026-12-20' }))
    const before = useTaskStore.getState().tasks[0]
    addAndCompleteTask(input({ name: 'Other' }))
    completeTask(before.id)
    expect(useFruitStore.getState().fruits).toHaveLength(2)
    undo()
    expect(useTaskStore.getState().tasks.find((t) => t.id === before.id)).toEqual(before)
    expect(useFruitStore.getState().fruits.map((f) => f.taskName)).toEqual(['Other'])
  })

  it('delete and clear completed can be undone; fruits are never touched', () => {
    const removed: { text: string; undo: () => void }[] = []
    off = on('tasks-undoable', (e) => removed.push(e))
    useTaskStore.getState().addTask(input({ name: 'Keep me' }))
    const id = useTaskStore.getState().tasks[0].id
    addAndCompleteTask(input({ name: 'Done 1' }))
    addAndCompleteTask(input({ name: 'Done 2' }))

    deleteTask(id)
    expect(removed[0].text).toBe('Deleted "Keep me"')
    removed[0].undo()
    expect(useTaskStore.getState().tasks.map((t) => t.name)).toContain('Keep me')

    clearCompletedTasks()
    expect(removed[1].text).toBe('Cleared 2 completed tasks')
    expect(useTaskStore.getState().tasks).toHaveLength(1)
    removed[1].undo()
    expect(useTaskStore.getState().tasks).toHaveLength(3)
    expect(useFruitStore.getState().fruits).toHaveLength(2)
    clearCompletedTasks()
    clearCompletedTasks() // nothing left: no second toast
    expect(removed).toHaveLength(3)
  })
})
