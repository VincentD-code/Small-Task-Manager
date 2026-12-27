import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFocusSession, startFocusSession } from '../state/focus-session'
import { useFruitStore } from '../state/fruitStore'
import { sanitizeTask, useTaskStore } from '../state/taskStore'
import { FocusSessionBar } from './FocusSessionBar'

const wait = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date(2026, 11, 27, 9))
  useTaskStore.setState({ tasks: [sanitizeTask({ id: 'a', name: 'Lab report' })] })
  useFruitStore.setState({ fruits: [] })
})
afterEach(() => vi.useRealTimers())

describe('FocusSessionBar', () => {
  it('shows nothing without a session', () => {
    const { container } = render(<FocusSessionBar />)
    expect(container).toBeEmptyDOMElement()
  })

  it('counts down, waits while paused, then offers to finish the task', () => {
    render(<FocusSessionBar />)
    act(() => void startFocusSession('a'))
    const left = () => screen.getByRole('timer').textContent
    expect(left()).toBe('25:00')
    wait(60)
    expect(left()).toBe('24:00')
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    wait(600)
    expect(left()).toBe('24:00')
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    wait(24 * 60 + 1)
    expect(readFocusSession()?.finished).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Task done' }))
    expect(useFruitStore.getState().fruits).toHaveLength(1)
    expect(screen.queryByLabelText('Focus session')).toBeNull()
  })
})
