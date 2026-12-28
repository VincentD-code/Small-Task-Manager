import { beforeEach, describe, expect, it, vi } from 'vitest'
import { growthPerStep, stepGrowth } from '../domain/growth'
import { on } from '../platform/events'
import { completeTask, startSeason, toggleStep, uncompleteTask } from './actions'
import { useFruitStore } from './fruitStore'
import { STORE_SCHEMA_VERSION } from './persist'
import { sanitizeTask, useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

const steps = (n: number, done = 0) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `Step ${i}`, isCompleted: i < done }))
const task = () => useTaskStore.getState().tasks[0]
const grown = () => useTreeGrowthStore.getState().tree?.grownPoints ?? 0
const put = (over: object) => useTaskStore.setState({ tasks: [sanitizeTask({ id: 'a', name: 'Thesis', difficulty: 7, estimatedTime: 240, subtasks: steps(4), ...over })] })

beforeEach(() => {
  localStorage.clear()
  useFruitStore.getState().clear()
  useTreeGrowthStore.getState().clear()
  put({})
})

describe('steps grow the tree by their share', () => {
  it('adds up to exactly what the task is worth, and the fruit adds only the rest', () => {
    expect(growthPerStep(task())).toBe(3)
    const seen = [0, 1].map((i) => (toggleStep('a', `s${i}`), grown()))
    expect(seen).toEqual([3, 7])
    const rooted = vi.fn()
    const off = on('fruit-rooted', rooted)
    completeTask('a')
    off()
    expect(rooted.mock.calls[0][0]).toMatchObject({ growth: 14, fromSteps: 7 })
    expect(grown()).toBe(14)
    uncompleteTask('a')
    completeTask('a')
    expect(grown()).toBe(14)
  })

  it('un-ticking and ticking again earns nothing extra, and never shrinks the tree', () => {
    toggleStep('a', 's0')
    toggleStep('a', 's0')
    expect(stepGrowth(task())).toBe(0)
    expect(grown()).toBe(3)
    toggleStep('a', 's0')
    expect(grown()).toBe(3)
  })

  it('a timer that has just begun does not shrink a long task', () => {
    put({ subtasks: steps(4, 2), trackedSeconds: 600 })
    expect(stepGrowth(task())).toBe(7)
  })

  it('counts a step in one season only', () => {
    toggleStep('a', 's0')
    toggleStep('a', 's1')
    startSeason('grove')
    expect(grown()).toBe(0)
    expect(useTreeGrowthStore.getState().archive[0].finalPoints).toBe(7)
    toggleStep('a', 's2')
    expect(grown()).toBe(3)
    completeTask('a')
    expect(grown()).toBe(7)
    expect(useFruitStore.getState().fruits[0]).toMatchObject({ minutes: 240, grownEarlier: 7 })
  })

  it('carries overflow from steps, and announces a World Tree they finish', () => {
    useFruitStore.setState({ fruits: Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, taskId: 'x', taskName: 'x', difficulty: 10 as const, completedAt: '2026-12-01' })).slice(0, 9) })
    put({ difficulty: 10, estimatedTime: 540, subtasks: steps(2) })
    const reached = vi.fn()
    const off = on('world-tree-reached', reached)
    toggleStep('a', 's0')
    toggleStep('a', 's1')
    off()
    expect(reached).toHaveBeenCalledTimes(1)
    startSeason('grove')
    expect(useTreeGrowthStore.getState().carryPoints).toBe(16)
  })

  it('a repeating task starts its next round with its steps to do', () => {
    put({ repeatType: 'daily', subtasks: steps(4, 4), grownEarlier: 5, isCompleted: true, completedAt: new Date(Date.now() - 2 * 86_400_000).toISOString() })
    useTaskStore.getState().checkRepeatingTasks()
    expect(task().isCompleted).toBe(false)
    expect(task().subtasks.some((s) => s.isCompleted)).toBe(false)
    expect(task().grownEarlier).toBeUndefined()
  })

  it('keeps what earlier seasons got through a reload', async () => {
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [{ id: 'a', grownEarlier: 7 }, { id: 'b', grownEarlier: 'x' }] }, version: STORE_SCHEMA_VERSION }))
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState().tasks.map((t) => t.grownEarlier)).toEqual([7, undefined])
  })
})
