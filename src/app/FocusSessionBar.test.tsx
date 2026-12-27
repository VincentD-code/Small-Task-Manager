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
  useTaskStore.setState({ tasks: [sanitizeTask({ id: 'a', name: 'Lab report', estimatedTime: 0 })] })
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

  it('adds study links for the whole category and opens them safely', () => {
    useTaskStore.setState({ tasks: [sanitizeTask({ id: 'a', name: 'Lab report', category: 'GEE', estimatedTime: 0 })], categoryLinks: {} })
    render(<FocusSessionBar />)
    act(() => void startFocusSession('a'))
    fireEvent.click(screen.getByRole('button', { name: 'Study with…' }))
    const address = screen.getByLabelText('Web address, file or folder')
    fireEvent.change(address, { target: { value: 'javascript:alert(1)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Use a web address')
    fireEvent.change(address, { target: { value: 'moodle.example.org' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'For all GEE tasks' }))
    fireEvent.click(screen.getByRole('button', { name: /^Add "Quiz me/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(useTaskStore.getState().categoryLinks).toEqual({ gee: [{ label: 'moodle.example.org', url: 'https://moodle.example.org' }] })
    const web = screen.getByRole('link', { name: 'moodle.example.org' })
    expect(web).toHaveAttribute('target', '_blank')
    expect(web).toHaveAttribute('rel', 'noopener noreferrer')
    const quiz = screen.getByRole('link', { name: 'Quiz me (Claude)' })
    expect(quiz).toHaveAttribute('href', 'claude://claude.ai/new?q=Quiz%20me%20on%3A%20Lab%20report')
    expect(quiz).not.toHaveAttribute('target')
  })
})
