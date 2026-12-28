/** The whole path, through the screens: add → grow → finish → fruit → tree → undo. */
import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { on } from '../../platform/events'
import { startSeason } from '../../state/actions'
import { useFruitStore } from '../../state/fruitStore'
import { useTaskStore } from '../../state/taskStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { TaskList } from './TaskList'

const column = (name: string) => screen.getByRole('group', { name: `${name} column` })
const points = () => useTreeGrowthStore.getState().tree?.grownPoints ?? 0
const add = (text: string) => {
  const input = screen.getByLabelText('Task name')
  fireEvent.change(input, { target: { value: text } })
  fireEvent.submit(input.closest('form')!)
}
const newBoard = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'New board' }))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Create' }))
}

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [], boards: [] })
  useFruitStore.getState().clear()
  useTreeGrowthStore.setState({ tree: null, archive: [], pastSeasons: [], generation: 0, carryPoints: 0 })
})

describe('from a new task to a grown tree', () => {
  it('works on a board, step by step, and undo takes back exactly that', () => {
    render(<TaskList />)
    add('Read a book d2')
    fireEvent.click(screen.getByRole('button', { name: 'Board' }))
    newBoard('Exams')
    add('Essay d7')
    // On the open board only, and the older task is not on it.
    expect(within(column('Seeds')).getAllByRole('listitem')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^All/ }))
    expect(within(column('Seeds')).getAllByRole('listitem')).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Essay' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to Growing' }))
    expect(within(column('Growing')).getByText('Essay')).toBeInTheDocument()

    let undo = () => {}
    const off = on('fruit-rooted', (e) => (undo = e.undo))
    fireEvent.click(screen.getByRole('button', { name: 'Complete task: Essay' }))
    off()
    expect(within(column('Harvest')).getByText('Essay')).toBeInTheDocument()
    expect(useFruitStore.getState().fruits).toMatchObject([{ taskName: 'Essay', difficulty: 7 }])
    // Difficulty 7 for the suggested 4 h: twice as much as for one hour.
    expect(points()).toBe(14)

    act(() => undo())
    // Back where it was: on its board, in Growing. The tree never shrinks.
    expect(within(column('Growing')).getByText('Essay')).toBeInTheDocument()
    expect(useTaskStore.getState().tasks.find((t) => t.name === 'Essay')?.boardId).toBe(useTaskStore.getState().boards[0].id)
    expect(useFruitStore.getState().fruits).toHaveLength(0)
    expect(points()).toBe(14)
  })

  it('stays correct with many tasks on many boards, through a new season', () => {
    const store = useTaskStore.getState()
    const boards = Array.from({ length: 12 }, (_, i) => store.addBoard(`Board ${i}`)!)
    for (let i = 0; i < 240; i++) store.addTask({ name: `Task ${i}`, description: '', category: `C${i % 9}`, difficulty: 1, estimatedTime: 0, dueDate: null, reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [], boardId: boards[i % 12] })
    render(<TaskList />)
    fireEvent.click(screen.getByRole('button', { name: 'Board' }))
    // Long columns are cut, with a way to the rest.
    expect(within(column('Seeds')).getAllByRole('listitem')).toHaveLength(25)
    fireEvent.click(screen.getByRole('button', { name: /Show 25 more of 215/ }))
    expect(within(column('Seeds')).getAllByRole('listitem')).toHaveLength(50)
    fireEvent.click(screen.getByRole('button', { name: /^Board 3/ }))
    for (let i = 0; i < 20; i++) fireEvent.click(within(column('Seeds')).getAllByRole('button', { name: /^Complete task/ })[0])
    expect(within(column('Seeds')).queryAllByRole('listitem')).toHaveLength(0)
    expect(useFruitStore.getState().fruits).toHaveLength(20)
    expect(points()).toBe(20)
    act(() => void startSeason('grove'))
    expect(useTreeGrowthStore.getState().archive[0].fruits).toHaveLength(20)
    expect(useTaskStore.getState().tasks).toHaveLength(240)
    expect(useFruitStore.getState().fruits).toHaveLength(0)
    // 240 rows: about 1 s alone, but over the usual 5 s on a busy computer.
  }, 20_000)
})
