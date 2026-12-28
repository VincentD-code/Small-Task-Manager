import { beforeEach, expect, it } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { clearCompletedTasks, completeTask, renameCategory, uncompleteTask } from '../../state/actions'
import { useFruitStore } from '../../state/fruitStore'
import { sanitizeTask, useTaskStore } from '../../state/taskStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { TaskList } from './TaskList'

const store = () => useTaskStore.getState()
const field = () => screen.getByLabelText('Task name')
const typeName = (value: string) => fireEvent.change(field(), { target: { value } })
const offers = () => {
  const list = screen.queryByRole('listbox', { name: 'Done before' })
  return list ? within(list).getAllByRole('option').map((o) => o.querySelector('.truncate')!.textContent) : []
}

beforeEach(() => {
  localStorage.clear()
  useFruitStore.setState({ fruits: [{ id: 'old', taskId: 'x', taskName: 'Clear gutters', difficulty: 6, completedAt: '2026-05-01T10:00:00.000Z', minutes: 90 }] })
  useTreeGrowthStore.getState().clear()
  useTaskStore.setState({
    boards: [{ id: 'h', name: 'House' }],
    categories: [],
    bank: [],
    tasks: [sanitizeTask({ id: 'a', name: 'Clean room', category: 'Home', difficulty: 4, estimatedTime: 60, boardId: 'h', dueDate: '2026-12-01T00:00:00.000Z', subtasks: [{ id: 's', name: 'Dust' }, { id: 't', name: 'Vacuum' }] })],
  })
})

it('remembers a finished task after it is cleared, and adds it again fresh', () => {
  completeTask('a')
  clearCompletedTasks()
  render(<TaskList />)
  fireEvent.click(screen.getByRole('button', { name: 'Task bank' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByRole('searchbox')).toHaveFocus()
  expect(dialog.getAllByRole('listitem')).toHaveLength(2)
  fireEvent.change(dialog.getByRole('searchbox'), { target: { value: 'vacuum' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Add Clean room' }))
  expect(store().tasks).toHaveLength(1)
  expect(store().tasks[0]).toMatchObject({ name: 'Clean room', category: 'Home', difficulty: 4, estimatedTime: 60, boardId: 'h', dueDate: null, isCompleted: false })
  expect(store().tasks[0].subtasks.map((s) => [s.name, s.isCompleted, s.id !== ''])).toEqual([['Dust', false, true], ['Vacuum', false, true]])
  expect(dialog.getByText('On your list')).toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Remove Clean room from the bank' }))
  expect(dialog.queryByText('Clean room')).toBeNull()
  // Its fruit does not bring it back.
  expect(useFruitStore.getState().fruits).toHaveLength(2)
})

it('offers finished tasks while typing; arrows and Enter pick one, typed details win', () => {
  completeTask('a')
  render(<TaskList />)
  typeName('cle')
  expect(offers().sort()).toEqual(['Clean room', 'Clear gutters'])
  typeName('clean')
  fireEvent.keyDown(field(), { key: 'ArrowDown' })
  fireEvent.keyDown(field(), { key: 'Enter' })
  expect(field()).toHaveValue('Clean room ')
  expect(offers()).toEqual([])
  typeName('Clean room 2h')
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  expect(store().tasks.at(-1)).toMatchObject({ name: 'Clean room', category: 'Home', difficulty: 4, estimatedTime: 120, boardId: 'h' })
  expect(store().tasks.at(-1)!.subtasks).toHaveLength(2)
  // Now it is on the list, and the next task starts plain.
  typeName('clean')
  expect(offers()).toEqual([])
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  expect(store().tasks.at(-1)).toMatchObject({ name: 'clean', category: '', difficulty: 5, subtasks: [] })
})

it('without picking, typing stays as it was; Escape closes the offers', () => {
  render(<TaskList />)
  typeName('clear')
  expect(offers()).toEqual(['Clear gutters'])
  fireEvent.keyDown(field(), { key: 'Escape' })
  expect(offers()).toEqual([])
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  expect(store().tasks.at(-1)).toMatchObject({ name: 'clear', difficulty: 5 })
})

it('forgets a completion that is taken back, and follows a renamed category', () => {
  completeTask('a')
  act(() => void renameCategory('Home', 'House'))
  expect(store().bank).toMatchObject([{ name: 'Clean room', category: 'House' }])
  uncompleteTask('a')
  expect(store().bank).toEqual([])
})
