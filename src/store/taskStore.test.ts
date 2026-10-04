import { describe, it, expect, beforeEach } from 'vitest'
import type { Task } from '../types'
import { previewNextStreak, sanitizeTask, useTaskStore } from './taskStore'

type NewTask = Omit<Task, 'id' | 'createdAt' | 'completedAt' | 'isCompleted' | 'streakCount' | 'lastStreakDay'>

function makeTask(over: Partial<NewTask> = {}): NewTask {
  return {
    name: 'Test task',
    description: '',
    category: 'general',
    difficulty: 5,
    estimatedTime: 30,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
    ...over,
  }
}

describe('taskStore', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
  })

  it('adds tasks with generated id and clean defaults', () => {
    useTaskStore.getState().addTask(makeTask({ name: '  Water  ' }))
    const [t] = useTaskStore.getState().tasks
    expect(t.id).toBeTruthy()
    expect(t.isCompleted).toBe(false)
    expect(t.streakCount).toBe(0)
    expect(t.createdAt).toBeTruthy()
  })

  it('toggleTask completes with streak 1 then un-completes honestly', () => {
    useTaskStore.getState().addTask(makeTask())
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().toggleTask(id)
    let t = useTaskStore.getState().tasks[0]
    expect(t.isCompleted).toBe(true)
    expect(t.completedAt).toBeTruthy()
    expect(t.streakCount).toBe(1)
    expect(t.lastStreakDay).toBe(new Date().toISOString().slice(0, 10))
    useTaskStore.getState().toggleTask(id)
    t = useTaskStore.getState().tasks[0]
    expect(t.isCompleted).toBe(false)
    expect(t.completedAt).toBeNull()
    // Streak preserved so same-day re-complete can't inflate it.
    expect(t.streakCount).toBe(1)
  })

  it('removeTask deletes the task (fruits are owned by fruitStore)', () => {
    useTaskStore.getState().addTask(makeTask())
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().removeTask(id)
    expect(useTaskStore.getState().tasks).toEqual([])
  })

  it('updateTask cannot forge completion state', () => {
    useTaskStore.getState().addTask(makeTask())
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().updateTask(id, {
      name: 'Renamed',
      isCompleted: true,
      completedAt: '2026-01-01T00:00:00.000Z',
      streakCount: 99,
    } as never)
    const t = useTaskStore.getState().tasks[0]
    expect(t.name).toBe('Renamed')
    expect(t.isCompleted).toBe(false)
    expect(t.streakCount).toBe(0)
  })

  it('checkRepeatingTasks recurs daily repeats, leaves fresh completions', () => {
    useTaskStore.getState().addTask(makeTask({ repeatType: 'daily' }))
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().toggleTask(id)
    // Backdate to yesterday: should recur.
    const yesterday = new Date(Date.now() - 86400000).toISOString()
    useTaskStore.setState((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, completedAt: yesterday } : t)),
    }))
    useTaskStore.getState().checkRepeatingTasks()
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
  })
})

describe('sanitizeTask', () => {
  it('migrates legacy deadline to dueDate and clamps difficulty', () => {
    const t = sanitizeTask({ name: 'x', deadline: '2026-01-01', difficulty: 99 })
    expect(t.dueDate).toBe('2026-01-01')
    expect(t.difficulty).toBe(10)
  })

  it('repairs id-less tasks instead of dropping them', () => {
    const t = sanitizeTask({ name: 'kept' })
    expect(t.id).toBeTruthy()
    expect(t.name).toBe('kept')
  })
})

describe('previewNextStreak', () => {
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)

  it('starts at 1, continues consecutive days, ignores same-day', () => {
    expect(previewNextStreak({ streakCount: 0, lastStreakDay: null, completedAt: null }, today)).toBe(1)
    expect(previewNextStreak({ streakCount: 3, lastStreakDay: yesterday, completedAt: null }, today)).toBe(4)
    expect(previewNextStreak({ streakCount: 3, lastStreakDay: today, completedAt: null }, today)).toBe(3)
  })

  it('resets after a gap', () => {
    const longAgo = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10)
    expect(previewNextStreak({ streakCount: 30, lastStreakDay: longAgo, completedAt: null }, today)).toBe(1)
  })
})
