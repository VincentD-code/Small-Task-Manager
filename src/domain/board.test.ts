import { beforeEach, describe, expect, it } from 'vitest'
import { boardColumns, MAX_DONE_CARDS } from './board'
import { sanitizeTask, useTaskStore } from '../state/taskStore'
import { moveOnBoard } from '../state/actions'
import { useFruitStore } from '../state/fruitStore'

const add = (name: string, category = '') =>
  useTaskStore.getState().addTask({ name, description: '', category, difficulty: 3, estimatedTime: 0, dueDate: null, reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [] })
const tasks = () => useTaskStore.getState().tasks
const idOf = (name: string) => tasks().find((t) => t.name === name)!.id
const names = (mode: 'progress' | 'category') => boardColumns(tasks(), tasks(), mode).map((c) => [c.title, c.tasks.map((t) => t.name)])

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  useFruitStore.getState().clear()
  add('Essay', 'Uni')
  add('Dishes', 'Home')
  add('Call')
})

describe('board', () => {
  it('moves a task through the columns; Harvest grows a fruit and leaving it takes it back', () => {
    moveOnBoard(idOf('Essay'), 'progress', 'doing')
    expect(names('progress')).toEqual([['Seeds', ['Dishes', 'Call']], ['Growing', ['Essay']], ['Harvest', []]])
    moveOnBoard(idOf('Essay'), 'progress', 'done')
    expect(names('progress')[2]).toEqual(['Harvest', ['Essay']])
    expect(useFruitStore.getState().fruits).toHaveLength(1)
    moveOnBoard(idOf('Essay'), 'progress', 'doing')
    expect(names('progress')[1]).toEqual(['Growing', ['Essay']])
    expect(useFruitStore.getState().fruits).toHaveLength(0)
  })

  it('has a column per category, and moving a card changes its category', () => {
    expect(names('category').map(([t]) => t)).toEqual(expect.arrayContaining(['Uni', 'Home', 'No category']))
    moveOnBoard(idOf('Call'), 'category', 'home', 'Home')
    expect(tasks().find((t) => t.name === 'Call')?.category).toBe('Home')
    moveOnBoard(idOf('Call'), 'category', '', 'No category')
    expect(tasks().find((t) => t.name === 'Call')?.category).toBe('')
  })

  it('shows only the newest finished cards', () => {
    for (let i = 0; i < MAX_DONE_CARDS + 3; i++) add(`t${i}`)
    for (const t of tasks()) moveOnBoard(t.id, 'progress', 'done')
    expect(boardColumns(tasks(), tasks(), 'progress')[2].tasks).toHaveLength(MAX_DONE_CARDS)
  })

  it('older saves have nothing in Growing (v18)', () => {
    expect(sanitizeTask({ id: 'a', name: 'Old' }).doing).toBe(false)
    expect(sanitizeTask({ id: 'a', name: 'New', doing: true }).doing).toBe(true)
  })

  it('a finished task is no longer "doing", so a repeat starts over', () => {
    moveOnBoard(idOf('Call'), 'progress', 'doing')
    moveOnBoard(idOf('Call'), 'progress', 'done')
    expect(tasks().find((t) => t.name === 'Call')?.doing).toBe(false)
  })
})
