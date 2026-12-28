import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Guide } from '../guide/Guide'
import { TaskList } from './TaskList'
import { useTaskStore } from '../../state/taskStore'

const add = (name: string) =>
  useTaskStore.getState().addTask({
    name, description: '', category: '', difficulty: 3, estimatedTime: 0, dueDate: null,
    reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [],
  })

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  add('Alpha')
  add('Beta')
  add('Gamma')
})

const key = (k: string, target: Element = document.body) => fireEvent.keyDown(target, { key: k })

describe('task keyboard shortcuts', () => {
  it('N and / focus their fields; J/K move; X completes the focused task', () => {
    render(<TaskList />)
    key('n')
    expect(screen.getByLabelText('Task name')).toHaveFocus()
    // Typing in a field: shortcuts stay off.
    key('j', screen.getByLabelText('Task name'))
    expect(screen.getByLabelText('Task name')).toHaveFocus()

    key('/')
    expect(screen.getByLabelText('Search tasks')).toHaveFocus()
    ;(document.activeElement as HTMLElement).blur()

    key('j')
    expect(screen.getByLabelText('Complete task: Alpha')).toHaveFocus()
    key('j')
    expect(screen.getByLabelText('Complete task: Beta')).toHaveFocus()
    key('k')
    expect(screen.getByLabelText('Complete task: Alpha')).toHaveFocus()
    key('x')
    expect(useTaskStore.getState().tasks.find((t) => t.name === 'Alpha')?.isCompleted).toBe(true)
  })

  it('? shows the shortcut list, and shortcuts pause while it is open', async () => {
    render(<><Guide /><TaskList /></>)
    key('?')
    expect(await screen.findByRole('dialog', { name: 'Help' })).toHaveTextContent('Complete the focused task')
    key('n')
    expect(screen.getByLabelText('Task name')).not.toHaveFocus()
  })
})
