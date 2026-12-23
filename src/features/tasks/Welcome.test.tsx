import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TaskList } from './TaskList'
import { useTaskStore } from '../../state/taskStore'
import { useFruitStore } from '../../state/fruitStore'
import { addAndCompleteTask } from '../../state/actions'

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  useFruitStore.setState({ fruits: [] })
})

describe('first run and empty states', () => {
  it('welcomes a first run until dismissed', () => {
    const { unmount } = render(<TaskList />)
    expect(screen.getByRole('heading', { name: 'Welcome to Task Tree' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('heading', { name: 'Welcome to Task Tree' })).toBeNull()
    unmount()
    render(<TaskList />)
    expect(screen.queryByRole('heading', { name: 'Welcome to Task Tree' })).toBeNull()
  })

  it('says "all done" once every task is finished', () => {
    addAndCompleteTask({
      name: 'Done', description: '', category: '', difficulty: 3, estimatedTime: 0, dueDate: null,
      reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [],
    })
    render(<TaskList />)
    expect(screen.queryByRole('heading', { name: 'Welcome to Task Tree' })).toBeNull()
    expect(screen.getByText(/All done\. Your tree is growing/)).toBeInTheDocument()
  })
})
