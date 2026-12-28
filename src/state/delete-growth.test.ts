import { beforeEach, expect, it } from 'vitest'
import { on } from '../platform/events'
import { completeTask, deleteWithGrowth, startAgain, startSeason, uncompleteTask } from './actions'
import { useFruitStore } from './fruitStore'
import { sanitizeTask, useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

const grown = () => useTreeGrowthStore.getState().tree?.grownPoints
const ids = () => useTaskStore.getState().tasks.map((t) => t.id)
const fruits = () => useFruitStore.getState().fruits.length
const remove = (id: string) => {
  let undo = () => {}
  const off = on('tasks-undoable', (e) => (undo = e.undo))
  deleteWithGrowth(id)
  off()
  return undo
}

beforeEach(() => {
  localStorage.clear()
  useFruitStore.setState({ fruits: [] })
  useTreeGrowthStore.getState().clear()
  useTaskStore.setState({ tasks: ['a', 'b', 'c'].map((id, i) => sanitizeTask({ id, name: id, difficulty: 4 + i, estimatedTime: 0 })) })
})

it('takes the task, its fruit and its growth; undo brings all back', () => {
  completeTask('a')
  completeTask('b')
  expect(grown()).toBe(9)
  const undo = remove('b')
  expect([ids(), fruits(), grown()]).toEqual([['a', 'c'], 1, 4])
  undo()
  expect([ids().sort(), fruits(), grown()]).toEqual([['a', 'b', 'c'], 2, 9])
  // Open tasks are not for this.
  deleteWithGrowth('c')
  expect(ids()).toContain('c')
})

it('keeps branches that an un-completed task left behind', () => {
  completeTask('a')
  completeTask('b')
  uncompleteTask('a')
  expect(grown()).toBe(9)
  remove('b')
  expect(grown()).toBe(4)
})

it('takes only what showed on a tree past World Tree, and every round of the task', () => {
  completeTask('a')
  startAgain('a')
  useFruitStore.setState((s) => ({ fruits: [...s.fruits, ...Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, taskId: 'x', taskName: 'x', difficulty: 10 as const, completedAt: '2026-12-01' }))].map((f, i) => (i === 0 ? { ...f, id: 'first' } : f)) }))
  completeTask('a')
  expect([fruits(), grown()]).toEqual([12, 100])
  remove('a')
  expect([fruits(), grown()]).toEqual([10, 100])
})

it('undo after a new season gives back the task but not the old fruit', () => {
  completeTask('a')
  completeTask('b')
  const undo = remove('b')
  startSeason('grove')
  undo()
  expect(ids()).toContain('b')
  expect(fruits()).toBe(0)
})
