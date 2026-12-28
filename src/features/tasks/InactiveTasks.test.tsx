import { beforeEach, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { sanitizeTask, useTaskStore } from '../../state/taskStore'
import { TaskList } from './TaskList'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const inactive = () => within(screen.getByRole('list', { name: 'Inactive tasks', hidden: true }))
const menu = (item: string) => {
  click('More actions for Clean room')
  fireEvent.click(screen.getByRole('menuitem', { name: item }))
}

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ boards: [], categories: [], tasks: [sanitizeTask({ id: 'a', name: 'Clean room', subtasks: [{ id: 's', name: 'Dust' }] })] })
  render(<TaskList />)
})

it('a task can be set aside and made active again', () => {
  menu('Make inactive')
  expect(screen.queryByRole('button', { name: 'Complete task: Clean room' })).toBeNull()
  expect(inactive().getByText(/Set aside · 1 step/)).toBeInTheDocument()
  fireEvent.click(inactive().getByRole('button', { name: 'Make Clean room active', hidden: true }))
  expect(screen.getByRole('button', { name: 'Complete task: Clean room' })).toBeInTheDocument()
})

it('a weekly task waits under Inactive, in every view, and can start early', () => {
  menu('Repeat every week')
  click('Complete task: Clean room')
  expect(inactive().getByText(/Done, back /)).toBeInTheDocument()
  expect(screen.queryByText(/^Completed \(/)).toBeNull()
  click('Board')
  expect(within(screen.getByRole('group', { name: 'Harvest column' })).getByText(/^back /)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
  fireEvent.click(inactive().getByRole('button', { name: 'Start Clean room now', hidden: true }))
  expect(within(screen.getByRole('group', { name: 'Seeds column' })).getByText('Clean room')).toBeInTheDocument()
})
