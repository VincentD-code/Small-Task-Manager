import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { sanitizeTask, useTaskStore } from '../../state/taskStore'
import { TaskList } from './TaskList'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const columns = () => screen.getAllByRole('group', { name: / column$/ }).map((c) => c.getAttribute('aria-label')!.replace(' column', ''))
const column = (name: string) => screen.getByRole('group', { name: `${name} column` })
const type = (text: string) => fireEvent.change(screen.getByLabelText('Name'), { target: { value: text } })

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ boards: [], categories: [], categoryLinks: {}, tasks: [sanitizeTask({ id: 'a', name: 'Sheet', category: 'Uni' }), sanitizeTask({ id: 'b', name: 'Dishes', category: 'Home' })] })
  render(<TaskList />)
  click('Board')
  click('By category')
})

describe('categories on the board', () => {
  it('can be added, renamed, moved and deleted', () => {
    expect(columns()).toEqual(['Home', 'Uni'])
    click('+ New category')
    expect(screen.getByLabelText('Name')).toHaveFocus()
    type('Garden')
    click('Create')
    expect(columns()).toEqual(['Home', 'Uni', 'Garden'])

    click('Edit category Garden')
    click('← Move left')
    expect(columns()).toEqual(['Home', 'Garden', 'Uni'])
    type('Plants')
    click('Save')
    expect(columns()).toEqual(['Home', 'Plants', 'Uni'])

    click('Edit category Uni')
    type('home')
    expect(screen.getByRole('status')).toHaveTextContent('"Home" already exists')
    click('Join them')
    expect(within(column('Home')).getAllByRole('listitem')).toHaveLength(2)

    click('Edit category Home')
    click('Delete this category')
    expect(columns()).toEqual(['Plants', 'No category'])
    expect(within(column('No category')).getAllByRole('listitem')).toHaveLength(2)
  })

  it('takes new tasks in any column, with details', () => {
    click('Add a task to Uni')
    const input = screen.getByLabelText('New task in Uni')
    fireEvent.change(input, { target: { value: 'Essay d8 2h' } })
    fireEvent.submit(input.closest('form')!)
    expect(useTaskStore.getState().tasks.at(-1)).toMatchObject({ name: 'Essay', category: 'Uni', difficulty: 8, estimatedTime: 120, doing: false })
    click('By progress')
    click('Add a task to Growing')
    const growing = screen.getByLabelText('New task in Growing')
    fireEvent.change(growing, { target: { value: 'Do the laundry' } })
    expect(screen.getByText(/About 2 h/)).toBeInTheDocument()
    fireEvent.submit(growing.closest('form')!)
    expect(useTaskStore.getState().tasks.at(-1)).toMatchObject({ name: 'Do the laundry', doing: true, estimatedTime: 120 })
    expect(screen.queryByRole('button', { name: 'Add a task to Harvest' })).toBeNull()
  })

  it('works before there is any task', () => {
    act(() => useTaskStore.setState({ tasks: [] }))
    click('+ New category')
    type('Exams')
    click('Create')
    expect(columns()).toEqual(['Exams'])
  })
})
