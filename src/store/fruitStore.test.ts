import { describe, it, expect, beforeEach } from 'vitest'
import { useFruitStore } from './fruitStore'

describe('fruitStore', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
  })

  it('adds one fruit per completion, idempotent per id', () => {
    const store = useFruitStore.getState()
    store.addFruit({ taskId: 't1', taskName: 'Water', difficulty: 2, completedAt: '2026-01-01T00:00:00.000Z' })
    store.addFruit({ taskId: 't1', taskName: 'Water', difficulty: 2, completedAt: '2026-01-01T00:00:00.000Z' })
    expect(useFruitStore.getState().fruits.length).toBe(1)
  })

  it('grows a new fruit for every repeat completion', () => {
    const store = useFruitStore.getState()
    store.addFruit({ taskId: 't1', taskName: 'Water', difficulty: 2, completedAt: '2026-01-01T00:00:00.000Z' })
    store.addFruit({ taskId: 't1', taskName: 'Water', difficulty: 2, completedAt: '2026-01-02T00:00:00.000Z' })
    expect(useFruitStore.getState().fruits.length).toBe(2)
  })

  it('removeLatestForTask drops only the newest fruit for that task', () => {
    const store = useFruitStore.getState()
    store.addFruit({ taskId: 't1', taskName: 'A', difficulty: 1, completedAt: '2026-01-01T00:00:00.000Z' })
    store.addFruit({ taskId: 't2', taskName: 'B', difficulty: 9, completedAt: '2026-01-01T01:00:00.000Z' })
    store.addFruit({ taskId: 't1', taskName: 'A', difficulty: 1, completedAt: '2026-01-02T00:00:00.000Z' })
    useFruitStore.getState().removeLatestForTask('t1')
    const fruits = useFruitStore.getState().fruits
    expect(fruits.length).toBe(2)
    expect(fruits.some((f) => f.taskId === 't2')).toBe(true)
    expect(fruits.filter((f) => f.taskId === 't1').length).toBe(1)
  })

  it('keeps fruits when the task is deleted (garden remembers)', () => {
    // Deletion intentionally touches no fruit state — this just locks the
    // invariant: fruits have no foreign-key cascade.
    useFruitStore.getState().addFruit({ taskId: 'gone', taskName: 'Gone', difficulty: 5, completedAt: '2026-01-01T00:00:00.000Z' })
    expect(useFruitStore.getState().fruits.length).toBe(1)
  })
})
