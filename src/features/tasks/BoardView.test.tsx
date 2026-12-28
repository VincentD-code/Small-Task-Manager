import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { TaskList } from './TaskList'
import { useTaskStore } from '../../state/taskStore'

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  useTaskStore.getState().addTask({ name: 'Essay', description: '', category: 'Uni', difficulty: 3, estimatedTime: 0, dueDate: null, reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [] })
})
const column = (name: string) => screen.getByRole('group', { name: `${name} column` })

describe('Board view', () => {
  it('moves cards by dragging and from the ⋯ menu, and remembers its columns', () => {
    render(<TaskList />)
    fireEvent.click(screen.getByRole('button', { name: 'Board' }))
    fireEvent.dragStart(within(column('Seeds')).getByRole('listitem'))
    fireEvent.dragOver(column('Growing'))
    fireEvent.drop(column('Growing'))
    expect(within(column('Growing')).getByRole('button', { name: 'Rename task: Essay' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Essay' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to Harvest' }))
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(true)
    expect(within(column('Harvest')).getByText('Essay')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'By category' }))
    expect(column('Uni')).toBeInTheDocument()
    expect(localStorage.getItem('task-tree-board')).toBe('category')
  })
})
