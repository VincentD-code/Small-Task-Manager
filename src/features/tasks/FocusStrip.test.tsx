import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { TaskList } from './TaskList'
import { useTaskStore } from '../../state/taskStore'
import { useFruitStore } from '../../state/fruitStore'

const base = { description: '', category: '', difficulty: 3 as const, estimatedTime: 0, dueDate: null, reminder: null, repeatType: 'none' as const, repeatInterval: 0, subtasks: [] }

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('task-tree-welcome', 'done')
  useFruitStore.setState({ fruits: [] })
  useTaskStore.setState({ tasks: [] })
  for (const name of ['Laundry', 'Groceries', 'Dentist', 'Taxes']) useTaskStore.getState().addTask({ ...base, name })
})

const pick = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: `More actions for ${name}` }))
  fireEvent.click(screen.getByRole('menuitem', { name: /today's focus/ }))
}

describe("today's focus", () => {
  it('picks up to three from the ⋯ menu and celebrates when all are done', () => {
    render(<TaskList />)
    expect(screen.queryByRole('region', { name: "Today's focus" })).toBeNull()
    pick('Laundry')
    pick('Groceries')
    pick('Dentist')
    pick('Taxes') // a fourth is refused
    const strip = screen.getByRole('region', { name: "Today's focus" })
    expect(within(strip).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '○ Laundry (to do)', '○ Groceries (to do)', '○ Dentist (to do)',
    ])
    for (const name of ['Laundry', 'Groceries', 'Dentist']) fireEvent.click(screen.getByRole('button', { name: `Complete task: ${name}` }))
    expect(screen.getByText(/Focus complete/)).toBeInTheDocument()
  })
})
