import { beforeEach, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { sanitizeTask, useTaskStore } from '../../state/taskStore'
import { TaskList } from './TaskList'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const names = () => screen.queryAllByRole('button', { name: /^Complete task: / }).map((b) => b.getAttribute('aria-label')!.replace('Complete task: ', ''))
const task = (name: string, order: number, boardId: string, more = {}) => sanitizeTask({ id: name, name, order, boardId, ...more })

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({
    categories: [],
    boards: [{ id: 'u', name: 'Uni' }, { id: 'h', name: 'Hobbies' }],
    tasks: [task('Essay', 0, 'u'), task('Guitar', 1, 'h'), task('Exam', 2, 'u'), task('Old essay', 3, 'u', { isCompleted: true }), task('Old song', 4, 'h', { isCompleted: true })],
  })
  render(<TaskList />)
})

it('shows one board at a time in every list, and adds to it', () => {
  expect(names()).toEqual(['Essay', 'Guitar', 'Exam'])
  click(/^Uni/)
  for (const view of ['Due date', 'Category', 'Manual']) {
    click(view)
    expect(names().sort()).toEqual(['Essay', 'Exam'])
  }
  expect(screen.queryByText('Old song')).toBeNull()
  click('Clear completed')
  expect(useTaskStore.getState().tasks.map((t) => t.name)).toEqual(['Essay', 'Guitar', 'Exam', 'Old song'])
  fireEvent.change(screen.getByPlaceholderText(/^Add a task/), { target: { value: 'Read' } })
  click('Add')
  expect(useTaskStore.getState().tasks.at(-1)).toMatchObject({ name: 'Read', boardId: 'u' })
  click(/^All/)
  expect(names()).toContain('Guitar')
})

it('moves a task past its neighbour on the board, and onto another board', () => {
  click(/^Uni/)
  click('More actions for Exam')
  fireEvent.click(screen.getByRole('menuitem', { name: 'Move up' }))
  expect(names()).toEqual(['Exam', 'Essay'])
  click('More actions for Exam')
  fireEvent.click(screen.getByRole('menuitem', { name: 'Move down' }))
  expect(names()).toEqual(['Essay', 'Exam'])
  fireEvent.dragStart(screen.getByRole('button', { name: 'Reorder Exam' }))
  fireEvent.drop(screen.getByRole('button', { name: /^Hobbies/ }))
  expect(names()).toEqual(['Essay'])
  expect(useTaskStore.getState().tasks.find((t) => t.name === 'Exam')!.boardId).toBe('h')
})
