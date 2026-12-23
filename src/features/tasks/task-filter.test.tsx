import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { TaskList } from './TaskList'
import { useTaskStore } from '../../state/taskStore'
import type { NewTaskInput } from '../../domain/types'

const add = (over: Partial<NewTaskInput>) =>
  useTaskStore.getState().addTask({
    name: 'x', description: '', category: '', difficulty: 5, estimatedTime: 0, dueDate: null,
    reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [], ...over,
  })

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  add({ name: 'GEE chapter 3', category: 'GEE', difficulty: 7 })
  add({ name: 'NV sheet', category: 'NV', difficulty: 2 })
  add({ name: 'GEE chapter 4', category: 'GEE', difficulty: 3 })
  add({ name: 'Groceries' })
})

describe('task search, filters and category view', () => {
  it('searches and filters, pauses reordering, and clears', () => {
    render(<TaskList />)
    fireEvent.change(screen.getByLabelText('Search tasks'), { target: { value: 'gee' } })
    const list = screen.getByRole('list', { name: 'Tasks' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('2 of 4 shown')).toBeInTheDocument()
    expect(screen.getByText('Clear filters to reorder')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Filter by difficulty'), { target: { value: 'hard' } })
    expect(within(screen.getByRole('list', { name: 'Tasks' })).getAllByRole('listitem')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(within(screen.getByRole('list', { name: 'Tasks' })).getAllByRole('listitem')).toHaveLength(4)
  })

  it('groups by category, most active first, then no category', () => {
    render(<TaskList />)
    fireEvent.click(screen.getByRole('button', { name: 'Category' }))
    const groups = screen.getAllByRole('list').map((l) => l.getAttribute('aria-label'))
    expect(groups).toEqual(['GEE tasks', 'NV tasks', 'No category tasks'])
    expect(within(screen.getByRole('list', { name: 'GEE tasks' })).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByLabelText('Filter by category')).toHaveTextContent('GEE (2)')
  })
})
