import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TaskList } from './TaskList'
import { useTaskStore } from '../../store/taskStore'

function seed() {
  const s = useTaskStore.getState()
  // Insertion order (Manual): Alpha, Bravo, Charlie.
  // Due order differs: Charlie (soonest) > Alpha > Bravo (no date).
  s.addTask({
    name: 'Alpha',
    description: '',
    category: '',
    difficulty: 5,
    estimatedTime: 30,
    dueDate: '2026-12-01T00:00:00.000Z',
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
  })
  s.addTask({
    name: 'Bravo',
    description: '',
    category: '',
    difficulty: 5,
    estimatedTime: 30,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
  })
  s.addTask({
    name: 'Charlie',
    description: '',
    category: '',
    difficulty: 5,
    estimatedTime: 30,
    dueDate: '2026-10-05T00:00:00.000Z',
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
  })
}

function rowOrder(): string[] {
  return screen
    .getAllByRole('button', { name: /^Rename task:/ })
    .map((b) => b.getAttribute('aria-label')!.replace('Rename task: ', ''))
}

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
})

describe('TaskList sort toggle + reorder', () => {
  it('defaults to Manual (insertion order) and switches to Due date', () => {
    seed()
    render(<TaskList />)
    expect(rowOrder()).toEqual(['Alpha', 'Bravo', 'Charlie'])
    expect(screen.getByRole('button', { name: 'Manual' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Due date' }))
    // Soonest dated first, undated last.
    expect(rowOrder()).toEqual(['Charlie', 'Alpha', 'Bravo'])

    fireEvent.click(screen.getByRole('button', { name: 'Manual' }))
    expect(rowOrder()).toEqual(['Alpha', 'Bravo', 'Charlie'])
  })

  it('moves tasks via the menu (keyboard path) and persists the order', () => {
    seed()
    render(<TaskList />)
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Alpha' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move down' }))
    expect(rowOrder()).toEqual(['Bravo', 'Alpha', 'Charlie'])
    // Order field renormalized dense for the active list.
    const orders = useTaskStore
      .getState()
      .tasks.filter((t) => !t.isCompleted)
      .sort((a, b) => a.order - b.order)
      .map((t) => t.name)
    expect(orders).toEqual(['Bravo', 'Alpha', 'Charlie'])
    // First row can't move up; last row can't move down.
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Bravo' }))
    expect(screen.getByRole('menuitem', { name: 'Move up' })).toBeDisabled()
    // jsdom clicks don't fire mousedown, so close this menu explicitly
    // before opening the next (real browsers close it on mousedown).
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Bravo' }))
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Charlie' }))
    expect(screen.getByRole('menuitem', { name: 'Move down' })).toBeDisabled()
  })

  it('moves tasks via grip arrow keys', () => {
    seed()
    render(<TaskList />)
    const grip = screen.getByRole('button', { name: 'Reorder Bravo' })
    fireEvent.keyDown(grip, { key: 'ArrowDown' })
    expect(rowOrder()).toEqual(['Alpha', 'Charlie', 'Bravo'])
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorder Bravo' }), { key: 'ArrowUp' })
    expect(rowOrder()).toEqual(['Alpha', 'Bravo', 'Charlie'])
  })

  it('reorders via HTML5 drag-and-drop in Manual mode', () => {
    seed()
    const charlieId = useTaskStore.getState().tasks.find((t) => t.name === 'Charlie')!.id
    render(<TaskList />)
    const grip = screen.getByRole('button', { name: 'Reorder Charlie' })
    const targetRow = screen.getByRole('button', { name: 'Reorder Alpha' }).closest('li')!
    fireEvent.dragStart(grip, { dataTransfer: { setData: () => {}, effectAllowed: '' } })
    fireEvent.dragOver(targetRow, { dataTransfer: { dropEffect: '' } })
    fireEvent.drop(targetRow, { dataTransfer: { getData: () => charlieId } })
    expect(rowOrder()).toEqual(['Charlie', 'Alpha', 'Bravo'])
  })

  it('hides reorder affordances in Due date mode', () => {
    seed()
    render(<TaskList />)
    fireEvent.click(screen.getByRole('button', { name: 'Due date' }))
    expect(screen.queryByRole('button', { name: /Reorder / })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Charlie' }))
    expect(screen.queryByRole('menuitem', { name: 'Move up' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Move down' })).toBeNull()
  })
})
