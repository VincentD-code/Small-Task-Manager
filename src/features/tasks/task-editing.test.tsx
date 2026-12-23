import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QuickAdd } from './QuickAdd'
import { TaskRow } from './TaskRow'
import { installLaunchHandling, resetLaunchHandling } from '../../platform/pwa/launch'
import { useTaskStore } from '../../state/taskStore'

function seedTask(over: Record<string, unknown> = {}) {
  useTaskStore.getState().addTask({
    name: 'Seeded task',
    description: 'seed desc',
    category: '',
    difficulty: 5,
    estimatedTime: 30,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
    ...over,
  } as never)
  return useTaskStore.getState().tasks[0]
}

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
})

describe('QuickAdd', () => {
  it('understands details typed in the name and shows them before adding', () => {
    seedTask({ name: 'existing', category: 'GEE' })
    render(<QuickAdd />)
    const input = screen.getByLabelText('Task name')
    fireEvent.change(input, { target: { value: 'GEE ch. 3 tomorrow 2h d7' } })
    expect(screen.getByText('2 h')).toBeInTheDocument()
    expect(screen.getByText('D7 · Ocean')).toBeInTheDocument()
    fireEvent.submit(input.closest('form')!)
    const added = useTaskStore.getState().tasks.find((t) => t.name === 'GEE ch. 3')!
    expect(added).toMatchObject({ category: 'GEE', difficulty: 7, estimatedTime: 120 })
    const due = new Date(added.dueDate!)
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    expect([due.getDate(), due.getHours()]).toEqual([tomorrow.getDate(), 0])
  })

  it('takes the "New task" shortcut: focuses the name field once', () => {
    const replaceState = vi.fn()
    installLaunchHandling({ location: new URL('https://x.test/?new=1'), history: { state: null, replaceState } } as unknown as Window)
    render(<QuickAdd />)
    expect(screen.getByLabelText('Task name')).toHaveFocus()
    resetLaunchHandling()
  })

  it('creates a task on Enter and clears for chaining', () => {
    render(<QuickAdd />)
    const input = screen.getByLabelText('Task name')
    fireEvent.change(input, { target: { value: 'Water plants' } })
    fireEvent.submit(input.closest('form')!)
    const tasks = useTaskStore.getState().tasks
    expect(tasks).toHaveLength(1)
    expect(tasks[0].name).toBe('Water plants')
    // No estimate nobody chose (review E19): the row shows no time chip.
    expect(tasks[0].estimatedTime).toBe(0)
    // Chaining: cleared + refocused.
    expect(input).toHaveValue('')
    expect(document.activeElement).toBe(input)
  })

  it('ignores empty names and picks difficulty dots', () => {
    render(<QuickAdd />)
    const input = screen.getByLabelText('Task name')
    fireEvent.submit(input.closest('form')!)
    expect(useTaskStore.getState().tasks).toHaveLength(0)

    fireEvent.click(screen.getByRole('radio', { name: /Difficulty 8/ }))
    fireEvent.change(input, { target: { value: 'Hard thing' } })
    fireEvent.submit(input.closest('form')!)
    expect(useTaskStore.getState().tasks[0].difficulty).toBe(8)
  })
})

describe('TaskRow', () => {
  it('renames inline on click + Enter', () => {
    const task = seedTask({ name: 'Old name' })
    render(<TaskRow task={task} onToggle={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Rename task: Old name' }))
    const editor = screen.getByLabelText('Edit task title')
    fireEvent.change(editor, { target: { value: 'New name' } })
    fireEvent.keyDown(editor, { key: 'Enter' })
    fireEvent.blur(editor)
    expect(useTaskStore.getState().tasks[0].name).toBe('New name')
  })

  it('cancels inline rename on Escape', () => {
    const task = seedTask({ name: 'Keep me' })
    render(<TaskRow task={task} onToggle={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Rename task/ }))
    const editor = screen.getByLabelText('Edit task title')
    fireEvent.change(editor, { target: { value: 'Oops' } })
    fireEvent.keyDown(editor, { key: 'Escape' })
    expect(useTaskStore.getState().tasks[0].name).toBe('Keep me')
  })

  it('expands details and saves edits via the shared fields', () => {
    const task = seedTask({ name: 'Details task', description: 'old' })
    render(<TaskRow task={task} onToggle={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show details for Details task' }))
    const desc = document.getElementById(`edit-${task.id}-description`)!
    fireEvent.change(desc, { target: { value: 'new desc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(useTaskStore.getState().tasks[0].description).toBe('new desc')
  })

  it('exposes an always-visible menu with edit + delete', () => {
    const task = seedTask({ name: 'Menu task' })
    render(<TaskRow task={task} onToggle={vi.fn()} />)
    // Always visible: no opacity-0 / hover-only hiding class.
    const menuBtn = screen.getByRole('button', { name: 'More actions for Menu task' })
    expect(menuBtn.className).not.toMatch(/opacity-0/)
    expect(menuBtn).toBeVisible()

    fireEvent.click(menuBtn)
    expect(screen.getByRole('menu')).toBeVisible()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit details' }))
    expect(screen.getByRole('button', { name: 'Save' })).toBeVisible()

    // Re-open and delete.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Menu task' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(useTaskStore.getState().tasks).toHaveLength(0)
  })

  it('edits subtasks inline: rename, tick, reorder, blank removes', () => {
    const task = seedTask({
      name: 'Sub task host',
      subtasks: [
        { id: 'a', name: 'first', isCompleted: false },
        { id: 'b', name: 'second', isCompleted: false },
        { id: 'c', name: 'third', isCompleted: false },
      ],
    })
    render(<TaskRow task={task} onToggle={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Sub task host' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit details' }))
    fireEvent.change(screen.getByLabelText('Subtask 1 name'), { target: { value: 'first, renamed' } })
    fireEvent.click(screen.getByLabelText('Done: second'))
    fireEvent.click(screen.getByRole('button', { name: 'Move subtask up: second' }))
    fireEvent.change(screen.getByLabelText('Subtask 3 name'), { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const saved = useTaskStore.getState().tasks[0].subtasks
    expect(saved.map((s) => [s.name, s.isCompleted])).toEqual([
      ['second', true],
      ['first, renamed', false],
    ])
  })

  it('starts and stops the timer from the row; completing stops it', async () => {
    const task = seedTask({ name: 'Timed', estimatedTime: 60 })
    const { rerender } = render(<TaskRow task={task} onToggle={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start timer for Timed' }))
    let live = useTaskStore.getState().tasks[0]
    expect(live.timerStartedAt).not.toBeNull()
    rerender(<TaskRow task={live} onToggle={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Stop timer for Timed' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('< 1 min of 1 h')).toBeInTheDocument()
    const { completeTask } = await import('../../state/actions')
    completeTask(live.id)
    live = useTaskStore.getState().tasks[0]
    expect(live.timerStartedAt).toBeNull()
  })
})
