import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { on } from '../platform/events'
import { completeTask } from './actions'
import { checkFocusSession, readFocusSession, startFocusSession, stopFocusSession, writeFocusMinutes } from './focus-session'
import { useFruitStore } from './fruitStore'
import { sanitizeTask, useTaskStore } from './taskStore'

const T0 = Date.UTC(2026, 11, 27, 9)
const min = 60_000
const task = (id: string) => useTaskStore.getState().tasks.find((t) => t.id === id)!
const finished = vi.fn()
let off = () => {}

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: ['a', 'b'].map((id) => sanitizeTask({ id, name: id, estimatedTime: 0 })) })
  useFruitStore.setState({ fruits: [] })
  finished.mockClear()
  off = on('focus-finished', finished)
})
afterEach(() => off())

describe('focus session', () => {
  it('runs on the task timer and finishes once, without the time after the end', () => {
    expect(startFocusSession('a', T0)).toBe(true)
    checkFocusSession(T0 + 24 * min)
    expect(finished).not.toHaveBeenCalled()
    // The laptop slept for two hours.
    checkFocusSession(T0 + 145 * min)
    checkFocusSession(T0 + 146 * min)
    expect(finished).toHaveBeenCalledTimes(1)
    expect(task('a')).toMatchObject({ trackedSeconds: 25 * 60, timerStartedAt: null })
    expect(readFocusSession()?.finished).toBe(true)
  })

  it('uses the chosen length; another task taking the timer pauses it', () => {
    writeFocusMinutes(15)
    startFocusSession('a', T0)
    useTaskStore.getState().startTimer('b', T0 + 5 * min)
    checkFocusSession(T0 + 60 * min)
    expect(readFocusSession()).toMatchObject({ taskId: 'a', minutes: 15, finished: false })
    expect(task('a').trackedSeconds).toBe(300)
  })

  it("lasts the task's remaining estimate unless a time is chosen", () => {
    useTaskStore.getState().updateTask('a', { estimatedTime: 90 })
    startFocusSession('a', T0)
    expect(readFocusSession()?.minutes).toBe(90)
    stopFocusSession(T0 + 30 * min)
    startFocusSession('a', T0 + 40 * min)
    expect(readFocusSession()?.minutes).toBe(60)
    startFocusSession('a', T0 + 40 * min, 10)
    expect(readFocusSession()?.minutes).toBe(10)
  })

  it('completing the task turns the bud into its one fruit and ends the session', () => {
    startFocusSession('a', T0)
    const { budId } = readFocusSession()!
    completeTask('a')
    expect(useFruitStore.getState().fruits.map((f) => [f.id, f.taskId])).toEqual([[budId, 'a']])
    expect(readFocusSession()).toBeNull()
  })

  it('stopping early keeps the time and roots nothing', () => {
    startFocusSession('a', T0)
    stopFocusSession(T0 + 10 * min)
    expect(task('a')).toMatchObject({ trackedSeconds: 600, timerStartedAt: null })
    expect(readFocusSession()).toBeNull()
    expect(useFruitStore.getState().fruits).toEqual([])
  })

  it('ends when its task is deleted, and never starts on a finished one', () => {
    startFocusSession('a', T0)
    useTaskStore.getState().removeTask('a')
    checkFocusSession(T0 + min)
    expect(readFocusSession()).toBeNull()
    completeTask('b')
    expect(startFocusSession('b')).toBe(false)
  })
})
