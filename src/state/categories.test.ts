import { beforeEach, describe, expect, it } from 'vitest'
import { boardStacks } from '../domain/board'
import { sanitizeCategories } from '../domain/categories'
import { on } from '../platform/events'
import { clearCompletedTasks, completeTask, deleteBoard, deleteCategory, moveCategoryToBoard, renameCategory } from './actions'
import { useFruitStore } from './fruitStore'
import { sanitizeTask, useTaskStore } from './taskStore'

const store = () => useTaskStore.getState()
const link = (n: string) => ({ label: n, url: `https://${n}.example.org` })
const names = () => store().categories.map((c) => c.name)
const stacks = (board = '') => boardStacks(store().tasks, store().categories, board)
const cats = () => store().tasks.map((t) => t.category)
const undoOf = (run: () => void) => {
  let undo = () => {}
  const off = on('tasks-undoable', (e) => (undo = e.undo))
  run()
  off()
  return undo
}

beforeEach(() => {
  localStorage.clear()
  useFruitStore.getState().clear()
  useTaskStore.setState({
    boards: [{ id: 'k', name: 'K' }],
    categories: [],
    categoryLinks: { uni: [link('a')], home: [link('b')] },
    tasks: ['Uni', 'uni ', 'Home', ''].map((category, i) => sanitizeTask({ id: `${i}`, name: `t${i}`, category, order: i, boardId: i === 0 ? 'k' : '' })),
  })
})

describe('categories', () => {
  it('adds empty ones that stay, and never the same twice', () => {
    expect(store().addCategory('  Side   job ')).toBe('Side job')
    expect(store().addCategory('SIDE JOB')).toBe('Side job')
    expect(store().addCategory('home')).toBe('Home')
    expect(store().addCategory('  ')).toBeNull()
    expect(names()).toEqual(['Home', 'Uni', 'Side job'])
    // 'general' would load as "no category" (schema v7).
    expect(store().addCategory('general')).toBe('General')
  })

  it('renames on every task and link; undo puts it back', () => {
    const undo = undoOf(() => expect(renameCategory('Uni', 'Physics')).toBe('Physics'))
    expect(cats()).toEqual(['Physics', 'Physics', 'Home', ''])
    expect(store().categoryLinks).toEqual({ physics: [link('a')], home: [link('b')] })
    undo()
    expect(cats()).toEqual(['Uni', 'uni', 'Home', ''])
    expect(store().categoryLinks).toEqual({ uni: [link('a')], home: [link('b')] })
    // Only the spelling.
    expect(renameCategory('Uni', 'UNI')).toBe('UNI')
    expect(cats()).toEqual(['UNI', 'UNI', 'Home', ''])
  })

  it('joins an existing category, links too, and undo splits them again', () => {
    const undo = undoOf(() => renameCategory('Uni', 'home'))
    expect(cats()).toEqual(['Home', 'Home', 'Home', ''])
    expect(names()).toEqual(['Home'])
    expect(store().categoryLinks).toEqual({ home: [link('b'), link('a')] })
    undo()
    expect(cats()).toEqual(['Uni', 'uni', 'Home', ''])
  })

  it('deleting keeps the tasks; undo gives them their category back', () => {
    store().addCategory('Uni')
    const undo = undoOf(() => deleteCategory('Uni'))
    expect(cats()).toEqual(['', '', 'Home', ''])
    expect(store()).toMatchObject({ categories: [{ name: 'Home' }], categoryLinks: { home: [link('b')] } })
    undo()
    expect(cats()).toEqual(['Uni', 'uni', 'Home', ''])
    expect(names()).toEqual(['Home', 'Uni'])
  })

  it('moves columns, and shows a board only what belongs there', () => {
    store().addCategory('Empty')
    store().moveCategory('Uni', 'before', 'Home')
    expect(names()).toEqual(['Uni', 'Home', 'Empty'])
    expect(stacks('k')).toEqual([['Uni'], ['Empty']])
    // Added on a board where no task has it: it belongs there now.
    store().addCategory('home', 'k')
    expect(stacks('k')).toEqual([['Uni'], ['Home'], ['Empty']])
  })

  it('survives a reload, and damaged lists are repaired', async () => {
    store().addCategory('Garden')
    await useTaskStore.persist.rehydrate()
    expect(names()).toContain('Garden')
    // Names alone are from v20 and v21.
    expect(sanitizeCategories(['A', ' a ', 7, '', null, 'B', { name: 'C', under: true, boardId: 'k' }])).toEqual([
      { name: 'A', under: false, boardId: '' },
      { name: 'B', under: false, boardId: '' },
      { name: 'C', under: true, boardId: 'k' },
    ])
    expect(sanitizeCategories('nope')).toEqual([])
    // Before v20: no list, and a repeating task's tracked time belongs to its past.
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [{ id: 'r', repeatType: 'daily', trackedSeconds: 900 }, { id: 'o', trackedSeconds: 900 }] }, version: 19 }))
    await useTaskStore.persist.rehydrate()
    expect(names()).toEqual([])
    expect(store().tasks.map((t) => t.earlierSeconds)).toEqual([900, 0])
  })
})

describe('stacks and boards of categories', () => {
  it('puts a category beside, above or below another one', () => {
    store().addCategory('Garden')
    store().moveCategory('Garden', 'above', 'Uni')
    expect(stacks()).toEqual([['Home'], ['Garden', 'Uni']])
    store().moveCategory('Home', 'below', 'Uni')
    expect(stacks()).toEqual([['Garden', 'Uni', 'Home']])
    store().moveCategory('Garden', 'after', 'Home')
    expect(stacks()).toEqual([['Uni', 'Home'], ['Garden']])
    // Onto itself, or beside one that is gone: nothing happens.
    store().moveCategory('Uni', 'below', 'uni')
    store().moveCategory('Uni', 'below', 'Nope')
    expect(stacks()).toEqual([['Uni', 'Home'], ['Garden']])
  })

  it('the ones below keep their column when the top one goes or is hidden', () => {
    store().addCategory('Aa')
    store().moveCategory('Home', 'below', 'Uni')
    store().moveCategory('Aa', 'before', 'Uni')
    expect(stacks()).toEqual([['Aa'], ['Uni', 'Home']])
    deleteCategory('Uni')
    expect(stacks()).toEqual([['Aa'], ['Home']])
  })

  it('moves to another board with its tasks, finished ones too; undo brings it back', () => {
    const b = store().addBoard('B')!
    completeTask('0')
    const undo = undoOf(() => moveCategoryToBoard('Uni', 'k', b))
    // Only the tasks of the board it left; 'uni' was on no board.
    expect(store().tasks.map((t) => t.boardId)).toEqual([b, '', '', ''])
    expect([stacks('k'), stacks(b)]).toEqual([[], [['Uni']]])
    undo()
    expect(store().tasks[0].boardId).toBe('k')
    expect(stacks('k')).toEqual([['Uni']])
    // From All: every task it has.
    moveCategoryToBoard('Uni', '', b)
    expect(store().tasks.map((t) => t.boardId)).toEqual([b, b, '', ''])
  })

  it('an empty category moves too, and outlives its board', () => {
    const b = store().addBoard('B')!
    store().addCategory('Garden', 'k')
    expect([stacks('k').flat().includes('Garden'), stacks(b)]).toEqual([true, []])
    moveCategoryToBoard('Garden', 'k', b)
    expect([stacks('k').flat().includes('Garden'), stacks(b)]).toEqual([false, [['Garden']]])
    const undo = undoOf(() => deleteBoard(b))
    expect(stacks('k')).toEqual([['Uni'], ['Garden']])
    undo()
    expect(stacks(b)).toEqual([['Garden']])
  })
})

describe('board tools', () => {
  it('clears the harvest of one board only', () => {
    completeTask('0')
    completeTask('2')
    clearCompletedTasks('k')
    expect(store().tasks.map((t) => t.id)).toEqual(['1', '2', '3'])
    expect(useFruitStore.getState().fruits).toHaveLength(2)
  })

  it('moves boards', () => {
    const b = store().addBoard('B')!
    store().moveBoard(b, -1)
    store().moveBoard(b, -1) // already first
    expect(store().boards.map((x) => x.name)).toEqual(['B', 'K'])
  })

  it('a repeating task counts only the time of its round', () => {
    const at = Date.now() - 86_400_000
    useTaskStore.setState({ tasks: [sanitizeTask({ id: 'r', name: 'Run', difficulty: 4, repeatType: 'daily', trackedSeconds: 7200, earlierSeconds: 0, isCompleted: true, completedAt: new Date(at).toISOString() })] })
    store().checkRepeatingTasks()
    expect(store().tasks[0]).toMatchObject({ isCompleted: false, earlierSeconds: 7200 })
    store().startTimer('r', Date.now() - 900_000)
    completeTask('r')
    expect(useFruitStore.getState().fruits[0]).toMatchObject({ minutes: 15 })
  })
})
