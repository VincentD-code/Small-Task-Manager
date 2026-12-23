import { describe, expect, it } from 'vitest'
import { EMPTY_FILTER, NO_CATEGORY, filterTasks, isFilterActive } from './task-filter'
import { categoriesOf, categoryHue } from './categories'
import { sanitizeTask } from '../state/taskStore'
import type { Task } from './types'

const now = new Date(2026, 11, 23, 12).getTime()
const day = (d: number) => new Date(2026, 11, d).toISOString() // local midnight
const task = (over: Partial<Task>): Task => sanitizeTask({ id: over.name, name: 'x', difficulty: 5, ...over })

const tasks = [
  task({ name: 'GEE chapter 3', category: 'GEE', difficulty: 7, dueDate: day(22) }),
  task({ name: 'NV exercises', category: 'nv', difficulty: 2, dueDate: day(23), subtasks: [{ id: 's', name: 'sheet 4', isCompleted: false }] }),
  task({ name: 'Groceries', category: '', difficulty: 1 }),
  task({ name: 'TM3 mock exam', category: 'TM3', difficulty: 9, dueDate: day(29), description: 'past paper 2024' }),
  task({ name: 'QMM later', category: 'QMM', difficulty: 4, dueDate: day(31) }),
]
const names = (f: Partial<typeof EMPTY_FILTER>) => filterTasks(tasks, { ...EMPTY_FILTER, ...f }, now).map((t) => t.name)

describe('task filters', () => {
  it('searches every word across name, description, category and subtasks', () => {
    expect(names({ text: 'gee 3' })).toEqual(['GEE chapter 3'])
    expect(names({ text: 'sheet' })).toEqual(['NV exercises'])
    expect(names({ text: 'PAPER' })).toEqual(['TM3 mock exam'])
    expect(names({ text: 'gee nv' })).toEqual([])
  })

  it('filters by category (any case), no category, difficulty band and due', () => {
    expect(names({ category: 'NV' })).toEqual(['NV exercises'])
    expect(names({ category: NO_CATEGORY })).toEqual(['Groceries'])
    expect(names({ difficulty: 'hard' })).toEqual(['GEE chapter 3', 'TM3 mock exam'])
    expect(names({ due: 'overdue' })).toEqual(['GEE chapter 3'])
    expect(names({ due: 'today' })).toEqual(['NV exercises'])
    expect(names({ due: 'week' })).toEqual(['GEE chapter 3', 'NV exercises', 'TM3 mock exam'])
    expect(names({ due: 'nodate' })).toEqual(['Groceries'])
    expect(isFilterActive(EMPTY_FILTER)).toBe(false)
  })
})

describe('categories', () => {
  it('lists categories once (case-insensitive), most active first', () => {
    const list = categoriesOf([...tasks, task({ name: 'GEE ch 4', category: 'gee ' }), task({ name: 'done', category: 'QMM', isCompleted: true })])
    expect(list.map((c) => [c.name, c.active, c.total])).toEqual([
      ['GEE', 2, 2], ['nv', 1, 1], ['QMM', 1, 2], ['TM3', 1, 1],
    ])
  })

  it('gives each name a stable colour, the same for any case', () => {
    expect(categoryHue('GEE')).toBe(categoryHue(' gee'))
    expect(categoryHue('GEE')).not.toBe(categoryHue('GSM'))
  })
})
