import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { TaskList } from './TaskList'
import { useTaskStore } from '../../store/taskStore'
import { useFruitStore } from '../../store/fruitStore'

/** ISO of local midnight ± days — timezone-safe due-date fixtures. */
function isoLocalMidnight(offsetDays: number): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString()
}

function add(name: string, dueDate: string | null) {
  useTaskStore.getState().addTask({
    name,
    description: '',
    category: '',
    difficulty: 5,
    estimatedTime: 30,
    dueDate,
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
  useFruitStore.setState({ fruits: [] })
})

describe('TaskList grouping (Phase 3)', () => {
  it('groups the Due-date view into Overdue / Today / Upcoming / No date', () => {
    add('Late', isoLocalMidnight(-1))
    add('Now', isoLocalMidnight(0))
    add('Soon', isoLocalMidnight(2))
    add('Someday', null)
    render(<TaskList />)
    fireEvent.click(screen.getByRole('button', { name: 'Due date' }))

    expect(screen.getByRole('heading', { name: /Overdue/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: /Today/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: /Upcoming/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: /No date/ })).toBeVisible()

    // DOM order still follows the due sort across sections.
    expect(rowOrder()).toEqual(['Late', 'Now', 'Soon', 'Someday'])

    // Each row lives under its own group's list.
    expect(
      within(screen.getByRole('list', { name: 'Overdue tasks' })).getByRole('button', {
        name: 'Rename task: Late',
      }),
    ).toBeDefined()
    expect(
      within(screen.getByRole('list', { name: 'Today tasks' })).getByRole('button', {
        name: 'Rename task: Now',
      }),
    ).toBeDefined()
    expect(
      within(screen.getByRole('list', { name: 'Upcoming tasks' })).getByRole('button', {
        name: 'Rename task: Soon',
      }),
    ).toBeDefined()
    expect(
      within(screen.getByRole('list', { name: 'No date tasks' })).getByRole('button', {
        name: 'Rename task: Someday',
      }),
    ).toBeDefined()
  })

  it('shows a per-group empty state for empty groups', () => {
    add('Now', isoLocalMidnight(0))
    add('Someday', null)
    render(<TaskList />)
    fireEvent.click(screen.getByRole('button', { name: 'Due date' }))

    expect(screen.getByText('Nothing overdue — nice.')).toBeVisible()
    expect(screen.getByText('Nothing upcoming.')).toBeVisible()
    // Non-empty groups render rows, not empty copy.
    expect(screen.queryByText('Nothing due today.')).toBeNull()
    expect(screen.queryByText('No undated tasks.')).toBeNull()
  })

  it('keeps Manual mode a flat list with no group headers', () => {
    add('Late', isoLocalMidnight(-1))
    add('Someday', null)
    render(<TaskList />)

    expect(screen.queryByRole('heading', { name: /Overdue/ })).toBeNull()
    expect(screen.queryByRole('heading', { name: /No date/ })).toBeNull()
    expect(screen.getByRole('list', { name: 'Tasks' })).toBeVisible()
    expect(rowOrder()).toEqual(['Late', 'Someday'])
  })

  it('renders rows as list items inside lists', () => {
    add('Solo', null)
    render(<TaskList />)
    const item = screen.getByRole('button', { name: 'Rename task: Solo' }).closest('li')
    expect(item?.parentElement?.tagName).toBe('UL')
    expect(item?.parentElement?.getAttribute('aria-label')).toBe('Tasks')
  })

  it('clears completed tasks but keeps their fruits (the garden remembers)', () => {
    add('Keep', null)
    add('Gone', null)
    const gone = useTaskStore.getState().tasks.find((t) => t.name === 'Gone')!
    useTaskStore.getState().toggleTask(gone.id)
    const completedAt = useTaskStore.getState().tasks.find((t) => t.id === gone.id)!.completedAt!
    useFruitStore.getState().addFruit({ taskId: gone.id, taskName: 'Gone', difficulty: 5, completedAt })
    render(<TaskList />)

    expect(screen.getByRole('list', { name: 'Completed tasks', hidden: true })).toBeInTheDocument()
    // The section starts collapsed, but fireEvent clicks through regardless.
    fireEvent.click(screen.getByRole('button', { name: 'Clear completed', hidden: true }))

    expect(useTaskStore.getState().tasks.map((t) => t.name)).toEqual(['Keep'])
    expect(useFruitStore.getState().fruits.map((f) => f.taskId)).toEqual([gone.id])
    expect(screen.queryByRole('list', { name: 'Completed tasks', hidden: true })).toBeNull()
  })
})
