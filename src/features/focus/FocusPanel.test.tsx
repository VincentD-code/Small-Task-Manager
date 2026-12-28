import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFocusSession } from '../../state/focus-session'
import { useFruitStore } from '../../state/fruitStore'
import { sanitizeTask, useTaskStore } from '../../state/taskStore'
import { FocusPanel } from './FocusPanel'

const minutes = () => screen.getByRole('spinbutton', { name: 'Minutes' })
const start = () => screen.getByRole('button', { name: 'Start focus' })
const wait = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000))
const NAMES: Record<string, string> = { essay: 'Essay', mail: 'Mail', new: 'New task…' }
const pick = (id: string) => fireEvent.click(screen.getByRole('radio', { name: NAMES[id] }))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date(2026, 11, 27, 9))
  useFruitStore.setState({ fruits: [] })
  useTaskStore.setState({
    boards: [],
    tasks: [
      sanitizeTask({ id: 'essay', name: 'Essay', estimatedTime: 120, trackedSeconds: 1500, createdAt: '2026-12-01T00:00:00.000Z' }),
      sanitizeTask({ id: 'mail', name: 'Mail', estimatedTime: 0, createdAt: '2026-12-02T00:00:00.000Z' }),
    ],
  })
})
afterEach(() => vi.useRealTimers())

describe('FocusPanel', () => {
  it("takes its time from the task, runs it, and the task's timer gets it", () => {
    render(<FocusPanel />)
    pick('essay')
    expect(minutes()).toHaveValue(95)
    expect(screen.getByText('1 h 35 min left of 2 h.')).toBeInTheDocument()
    fireEvent.click(start())
    expect(screen.getByRole('timer')).toHaveTextContent('1:35:00')
    wait(95 * 60 + 1)
    expect(useTaskStore.getState().tasks[0]).toMatchObject({ trackedSeconds: 7200, timerStartedAt: null })
    fireEvent.click(screen.getByRole('button', { name: 'Task done' }))
    expect(useFruitStore.getState().fruits).toHaveLength(1)
    expect(start()).toBeInTheDocument()
  })

  it('takes any time from 1 to 240 minutes; another task starts from its own', () => {
    render(<FocusPanel />)
    pick('mail')
    expect(minutes()).toHaveValue(25)
    fireEvent.click(screen.getByRole('button', { name: '5 minutes more' }))
    expect(minutes()).toHaveValue(30)
    for (const bad of ['', '0', '241', '2.5']) {
      fireEvent.change(minutes(), { target: { value: bad } })
      expect(start()).toBeDisabled()
    }
    pick('essay')
    expect(minutes()).toHaveValue(95)
    fireEvent.click(screen.getByRole('button', { name: '45 min' }))
    fireEvent.click(start())
    expect(readFocusSession()).toMatchObject({ taskId: 'essay', minutes: 45 })
  })

  it('gives the chosen time back to the task as its estimate', () => {
    render(<FocusPanel />)
    pick('mail')
    fireEvent.change(minutes(), { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: 'Set task estimate to 40 min' }))
    expect(useTaskStore.getState().tasks[1].estimatedTime).toBe(40)
    expect(screen.queryByRole('button', { name: /^Set task estimate/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Whole task: 40 min' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('adds a new task with the chosen time as its estimate', () => {
    render(<FocusPanel />)
    pick('new')
    expect(start()).toBeDisabled()
    fireEvent.change(screen.getByRole('combobox', { name: 'What will you work on?' }), { target: { value: 'Read chapter 3 50min d4' } })
    expect(minutes()).toHaveValue(50)
    fireEvent.click(screen.getByRole('button', { name: '15 min' }))
    fireEvent.click(start())
    const added = useTaskStore.getState().tasks[2]
    // The typed estimate is the task's; the session is only a part of it.
    expect(added).toMatchObject({ name: 'Read chapter 3', difficulty: 4, estimatedTime: 50 })
    expect(readFocusSession()).toMatchObject({ taskId: added.id, minutes: 15 })
  })

  it('finds tasks by search and by board, and starts the one that is marked', () => {
    const { tasks } = useTaskStore.getState()
    useTaskStore.setState({ boards: [{ id: 'u', name: 'Uni' }, { id: 'h', name: 'Hobbies' }], tasks: [{ ...tasks[0], boardId: 'u' }, { ...tasks[1], boardId: 'h' }] })
    render(<FocusPanel />)
    const names = () => screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))
    fireEvent.click(screen.getByRole('button', { name: 'Uni' }))
    expect(names()).toEqual(['New task…', 'Essay'])
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tasks' }), { target: { value: 'zzz' } })
    expect(names()).toEqual(['New task…'])
    expect(start()).toBeDisabled()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tasks' }), { target: { value: 'mai' } })
    expect(screen.getByRole('radio', { name: 'Mail' })).toBeChecked()
    fireEvent.click(start())
    expect(readFocusSession()).toMatchObject({ taskId: 'mail' })
  })
})
