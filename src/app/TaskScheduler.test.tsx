import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { TaskScheduler } from './TaskScheduler'
import { Toaster } from '../ui/Toaster'
import { useToastStore } from '../ui/toast-store'
import { useTaskStore } from '../state/taskStore'
import type { Task } from '../domain/types'

function task(over: Partial<Task>): Task {
  return {
    id: 't1', name: 'Revise GEE', description: '', category: '', difficulty: 4, estimatedTime: 0,
    dueDate: null, reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [],
    isCompleted: false, completedAt: null, streakCount: 0, lastStreakDay: null,
    createdAt: new Date(2026, 11, 1).toISOString(), order: 0, externalId: null, trackedSeconds: 0, timerStartedAt: null, earlierSeconds: 0, monthDay: null, links: [], doing: false, boardId: '', ...over,
  }
}

describe('TaskScheduler (app-wide, any tab)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
  })
  afterEach(() => vi.useRealTimers())

  it('fires a due reminder without the task list mounted', () => {
    vi.setSystemTime(new Date(2026, 11, 23, 9, 0))
    useTaskStore.setState({ tasks: [task({ reminder: new Date(2026, 11, 23, 8, 59).toISOString() })] })
    useToastStore.setState({ toasts: [], history: [] })
    render(<><TaskScheduler /><Toaster /></>)
    expect(screen.getByRole('alert')).toHaveTextContent('Reminder: Revise GEE')
  })

  it('reminds of a daily task every day while the app stays open', () => {
    vi.setSystemTime(new Date(2026, 11, 23, 8, 59))
    useTaskStore.setState({ tasks: [task({ repeatType: 'daily', reminder: new Date(2026, 11, 23, 9).toISOString() })] })
    useToastStore.setState({ toasts: [], history: [] })
    render(<TaskScheduler />)
    const reminders = () => useToastStore.getState().history.filter((t) => t.text.startsWith('Reminder')).length
    act(() => void vi.advanceTimersByTime(2 * 60_000))
    expect(reminders()).toBe(1)
    act(() => useTaskStore.getState().toggleTask('t1'))
    act(() => void vi.advanceTimersByTime(24 * 60 * 60_000))
    expect(reminders()).toBe(2)
  })

  it('brings back a daily task at local midnight while the app stays open', () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 50))
    useTaskStore.setState({
      tasks: [task({ repeatType: 'daily', isCompleted: true, completedAt: new Date(2026, 11, 23, 20).toISOString() })],
    })
    render(<TaskScheduler />)
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(true)
    act(() => {
      vi.advanceTimersByTime(11 * 60 * 1000)
    })
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
  })
})
