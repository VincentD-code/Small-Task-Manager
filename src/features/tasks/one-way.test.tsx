import { beforeEach, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { suggestEstimate, pastFromBank } from '../../domain/estimates'
import { emptyTaskFields } from '../../domain/task-fields'
import { taskProgress } from '../../domain/board'
import { createBoard } from '../../state/actions'
import { useFruitStore } from '../../state/fruitStore'
import { sanitizeTask, useTaskStore } from '../../state/taskStore'
import { FocusPanel } from '../focus/FocusPanel'
import { TaskList } from './TaskList'

const store = () => useTaskStore.getState()
const last = () => store().tasks.at(-1)!
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })
const bankRoom = { name: 'Clean room', description: '', category: 'Home', difficulty: 3 as const, minutes: 60, steps: [{ name: 'Dust', estimatedTime: 10 }], boardId: '', lastDone: '2026-12-01T00:00:00.000Z' }

beforeEach(() => {
  localStorage.clear()
  useFruitStore.setState({ fruits: [] })
  useTaskStore.setState({ boards: [{ id: 'u', name: 'Uni' }], categories: [], bank: [bankRoom], tasks: [sanitizeTask({ id: 'a', name: 'Essay', order: 0, estimatedTime: 0 })] })
})

it('adds steps with details right on the row, Enter by Enter', () => {
  render(<TaskList />)
  click('More actions for Essay')
  fireEvent.click(screen.getByRole('menuitem', { name: 'Add a step' }))
  const field = screen.getByLabelText('New step for Essay')
  type(field, 'Outline today 30min d2')
  fireEvent.keyDown(field, { key: 'Enter' })
  type(field, 'Draft 2h')
  fireEvent.blur(field)
  expect(store().tasks[0].subtasks).toMatchObject([{ name: 'Outline', estimatedTime: 30, difficulty: 2 }, { name: 'Draft', estimatedTime: 120 }])
  // The task takes at least as long as its steps.
  expect(store().tasks[0].estimatedTime).toBe(150)
  expect(screen.getByText('Step: Due today')).toBeInTheDocument()
})

it('the editor reads steps too, and Save keeps one that was not added yet', () => {
  render(<TaskList />)
  click('Show details for Essay')
  const field = screen.getByLabelText('Steps')
  type(field, 'Outline d2')
  click('Add step')
  click('Remove D2')
  type(screen.getByLabelText('Step 1 name'), 'Outline 45min')
  type(field, 'Draft d6')
  click('Save')
  const [outline, draft] = store().tasks[0].subtasks
  expect(outline).toMatchObject({ name: 'Outline', estimatedTime: 45 })
  expect(outline.difficulty).toBeUndefined()
  expect(outline).not.toHaveProperty('was')
  expect(draft).toMatchObject({ name: 'Draft', difficulty: 6 })
})

it('renaming on the row reads details', () => {
  render(<TaskList />)
  click('Rename task: Essay')
  type(screen.getByLabelText('Edit task title'), 'Essay two 2h d8')
  fireEvent.blur(screen.getByLabelText('Edit task title'))
  expect(store().tasks[0]).toMatchObject({ name: 'Essay two', estimatedTime: 120, difficulty: 8 })
})

it('the full form opens with what was typed in quick add', () => {
  render(<TaskList />)
  type(screen.getByLabelText('Task name'), 'Lab report tomorrow d7')
  click('+ New Task')
  const form = within(screen.getByRole('form', { name: 'New task' }))
  expect(form.getByLabelText('Task Name')).toHaveValue('Lab report')
  expect(form.getByLabelText('Due date')).not.toHaveValue('')
  type(form.getByLabelText('Task Name'), 'Lab report 3h')
  fireEvent.click(form.getByRole('button', { name: 'Create Task' }))
  expect(last()).toMatchObject({ name: 'Lab report', difficulty: 7, estimatedTime: 180 })
})

it('a board column offers finished tasks, and takes a pasted list', () => {
  render(<TaskList />)
  click('Board')
  click('Add a task to Growing')
  const field = screen.getByLabelText('New task in Growing')
  type(field, 'clean')
  fireEvent.click(screen.getByRole('option', { name: /Clean room/ }))
  fireEvent.submit(field.closest('form')!)
  expect(last()).toMatchObject({ name: 'Clean room', category: 'Home', estimatedTime: 60, doing: true })
  expect(last().subtasks).toMatchObject([{ name: 'Dust', estimatedTime: 10 }])
  fireEvent.paste(field, { clipboardData: { getData: () => '- One 1h\n- Two @uni' } })
  expect(store().tasks.slice(-2)).toMatchObject([{ name: 'One', estimatedTime: 60, doing: true }, { name: 'Two', boardId: 'u', doing: true }])
})

it('a new task in the Focus tab knows the bank and @boards', () => {
  render(<FocusPanel />)
  fireEvent.click(screen.getByRole('radio', { name: 'New task…' }))
  const field = screen.getByRole('combobox', { name: 'What will you work on?' })
  type(field, 'clean')
  fireEvent.keyDown(field, { key: 'ArrowDown' })
  fireEvent.keyDown(field, { key: 'Enter' })
  expect(screen.getByRole('spinbutton', { name: 'Minutes' })).toHaveValue(60)
  type(field, 'Clean room @uni')
  click('Start focus')
  expect(last()).toMatchObject({ name: 'Clean room', category: 'Home', boardId: 'u' })
})

it('a new task joins the board its category belongs to', () => {
  store().addCategory('Physics')
  const id = createBoard('Science', 'Physics')!
  render(<TaskList />)
  type(screen.getByLabelText('Task name'), 'Problem sheet #Physics')
  expect(screen.getByText('Board: Science')).toBeInTheDocument()
  click('Add')
  expect(last().boardId).toBe(id)
  store().updateTask('a', { category: 'Physics' })
  expect(store().tasks[0].boardId).toBe(id)
  // Taking it off again is respected.
  store().updateTask('a', { boardId: '' })
  expect(store().tasks[0].boardId).toBe('')
})

it('nobody chooses 30 minutes, and cleared tasks still teach times', () => {
  expect(emptyTaskFields().estimatedTime).toBe(0)
  expect(suggestEstimate('Clean room', pastFromBank([{ ...bankRoom, minutes: 35 }]))).toMatchObject({ minutes: 35, source: 'yours' })
})

it('a repeating task is measured by this round, not all of them', () => {
  const t = sanitizeTask({ id: 'r', name: 'Run', estimatedTime: 60, repeatType: 'daily', trackedSeconds: 37_800, earlierSeconds: 36_000 })
  expect(taskProgress(t)).toBe(0.5)
  useTaskStore.setState({ tasks: [t] })
  render(<TaskList />)
  expect(screen.getByText('30 min of 1 h')).toBeInTheDocument()
})
