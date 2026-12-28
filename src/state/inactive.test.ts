import { beforeEach, describe, expect, it, vi } from 'vitest'
import { planOf } from '../domain/plan'
import { addDays, dayKeyOf, dayKeyToDate, localDayKey } from '../domain/dates'
import { returnLabel } from '../domain/recurrence'
import { pendingReminders } from '../domain/task-dates'
import type { Task } from '../domain/types'
import { on } from '../platform/events'
import { clearCompletedTasks, completeTask, setTaskPaused, startAgain, toggleStep } from './actions'
import { readFocusSession, startFocusSession } from './focus-session'
import { useFruitStore } from './fruitStore'
import { sanitizeTask, useTaskStore } from './taskStore'

const today = localDayKey(Date.now())
const iso = (days: number) => dayKeyToDate(addDays(today, days)).toISOString()
const task = () => useTaskStore.getState().tasks[0]
const put = (t: Partial<Task>) => useTaskStore.setState({ tasks: [sanitizeTask({ id: 'a', name: 'Clean room', subtasks: [{ id: 's1', name: 'Dust' }, { id: 's2', name: 'Vacuum' }], ...t })] })
const undoOf = (run: () => void) => {
  let undo = () => {}
  const off = on('tasks-undoable', (e) => (undo = e.undo))
  run()
  off()
  return undo
}

beforeEach(() => {
  localStorage.clear()
  useFruitStore.setState({ fruits: [] })
})

describe('repeating tasks', () => {
  it('a weekly task survives Clear and is fresh a week later', () => {
    put({ repeatType: 'weekly' })
    toggleStep('a', 's1')
    completeTask('a')
    clearCompletedTasks()
    useTaskStore.getState().checkRepeatingTasks()
    expect(task()).toMatchObject({ name: 'Clean room', isCompleted: true })
    useTaskStore.getState().checkRepeatingTasks(dayKeyToDate(addDays(today, 7)).getTime() + 1000)
    expect(task().isCompleted).toBe(false)
    expect(task().subtasks.map((s) => [s.name, s.isCompleted])).toEqual([['Dust', false], ['Vacuum', false]])
  })

  it('can start the next round early, keeping its fruit and its next day', () => {
    put({ repeatType: 'weekly', dueDate: iso(0) })
    toggleStep('a', 's1')
    completeTask('a')
    const undo = undoOf(() => startAgain('a'))
    expect(task()).toMatchObject({ isCompleted: false, completedAt: null })
    expect(dayKeyOf(task().dueDate)).toBe(addDays(today, 7))
    expect(task().subtasks.some((s) => s.isCompleted)).toBe(false)
    expect(useFruitStore.getState().fruits).toHaveLength(1)
    undo()
    expect(task().isCompleted).toBe(true)
  })

  it('says when it comes back', () => {
    expect(returnLabel({ ...sanitizeTask({ repeatType: 'daily' }), isCompleted: true, completedAt: new Date().toISOString() })).toBe('back tomorrow')
    expect(returnLabel(sanitizeTask({ repeatType: 'none', isCompleted: true, completedAt: iso(0) }))).toBe('')
  })
})

it('chosen weekdays give the task a date, and move it when they change', () => {
  const weekday = () => new Date(task().dueDate!).getDay()
  const other = (new Date().getDay() + 2) % 7
  put({ repeatType: 'weekly' })
  const { updateTask } = useTaskStore.getState()
  updateTask('a', { repeatDays: [other] })
  expect(dayKeyOf(task().dueDate)).toBe(addDays(today, 2))
  updateTask('a', { repeatDays: [(other + 1) % 7] })
  expect(weekday()).toBe((other + 1) % 7)
  // A day the user picks is kept, and days survive a reload.
  updateTask('a', { dueDate: iso(1) })
  expect(dayKeyOf(task().dueDate)).toBe(addDays(today, 1))
  expect(sanitizeTask(JSON.parse(JSON.stringify(task()))).repeatDays).toEqual([(other + 1) % 7])
  updateTask('a', { repeatType: 'daily' })
  expect(task().repeatDays).toBeUndefined()
})

it('a finished one-off task can be done again, without its old dates and time', () => {
  put({ dueDate: iso(-3), reminder: iso(-3), trackedSeconds: 900 })
  completeTask('a')
  startAgain('a')
  expect(task()).toMatchObject({ isCompleted: false, dueDate: null, reminder: null, trackedSeconds: 0, earlierSeconds: 0 })
  // A minute later: a fruit's id holds the millisecond it was finished.
  vi.useFakeTimers({ now: Date.now() + 60_000, toFake: ['Date'] })
  completeTask('a')
  vi.useRealTimers()
  expect(useFruitStore.getState().fruits).toHaveLength(2)
})

describe('inactive tasks', () => {
  it('leave the plan and reminders, stop their session, and keep their ticks', () => {
    put({ dueDate: iso(0), reminder: new Date(Date.now() - 1000).toISOString(), doing: true })
    toggleStep('a', 's1')
    startFocusSession('a')
    const undo = undoOf(() => setTaskPaused('a', true))
    expect(task()).toMatchObject({ paused: true, doing: false, timerStartedAt: null })
    expect(readFocusSession()).toBeNull()
    expect(startFocusSession('a')).toBe(false)
    expect(planOf(useTaskStore.getState().tasks).today.tasks).toBe(0)
    expect(pendingReminders(useTaskStore.getState().tasks, Date.now(), new Set())).toEqual([])
    // Survives a reload, and nothing but its own action changes it.
    expect(sanitizeTask(JSON.parse(JSON.stringify(task()))).paused).toBe(true)
    useTaskStore.getState().updateTask('a', { paused: false } as never)
    expect(task().paused).toBe(true)
    setTaskPaused('a', false)
    expect(planOf(useTaskStore.getState().tasks).today.tasks).toBe(1)
    expect(task().subtasks[0].isCompleted).toBe(true)
    undo()
    expect(task()).toMatchObject({ doing: true })
    expect(task().paused).toBeUndefined()
  })

  it('a repeating one comes back on its next day, not overdue; a one-off keeps its date', () => {
    put({ repeatType: 'weekly', dueDate: iso(-9), paused: true })
    setTaskPaused('a', false)
    expect(dayKeyOf(task().dueDate)).toBe(addDays(today, 5))
    put({ repeatType: 'daily', dueDate: iso(-9), paused: true })
    setTaskPaused('a', false)
    expect(dayKeyOf(task().dueDate)).toBe(today)
    put({ dueDate: iso(-9), paused: true })
    setTaskPaused('a', false)
    expect(dayKeyOf(task().dueDate)).toBe(addDays(today, -9))
  })
})
