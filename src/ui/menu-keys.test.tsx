import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TaskList } from '../features/tasks/TaskList'
import { useTaskStore } from '../state/taskStore'
import { useFruitStore } from '../state/fruitStore'

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('task-tree-welcome', 'done')
  useFruitStore.setState({ fruits: [] })
  useTaskStore.setState({ tasks: [] })
  const base = { description: '', category: '', difficulty: 3 as const, estimatedTime: 0, dueDate: null, reminder: null, repeatType: 'none' as const, repeatInterval: 0, subtasks: [] }
  useTaskStore.getState().addTask({ ...base, name: 'Alpha' })
})

describe('⋯ menu keyboard (ARIA menu button)', () => {
  it('focuses the first enabled item, cycles with arrows, Home/End, and Escape returns focus', () => {
    render(<TaskList />)
    const button = screen.getByRole('button', { name: 'More actions for Alpha' })
    fireEvent.click(button)
    const items = screen.getAllByRole('menuitem').filter((i) => !(i as HTMLButtonElement).disabled)
    expect(items.map((i) => i.textContent)).toEqual(['Focus for 25 min', 'Study with…', 'Add a step', "Add to today's focus", 'Repeat every week', 'Make inactive', 'Edit details', 'Delete'])
    expect(document.activeElement).toBe(items[0])
    const menu = screen.getByRole('menu')
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items[1])
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(items[items.length - 1]) // wraps
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items[0]) // wraps back
    fireEvent.keyDown(menu, { key: 'Home' })
    expect(document.activeElement).toBe(items[0])
    fireEvent.keyDown(menu, { key: 'End' })
    expect(document.activeElement).toBe(items[items.length - 1])
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('ArrowUp on the button opens at the last item', () => {
    render(<TaskList />)
    fireEvent.keyDown(screen.getByRole('button', { name: 'More actions for Alpha' }), { key: 'ArrowUp' })
    expect(document.activeElement).toHaveTextContent('Delete')
  })
})
