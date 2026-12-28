import { beforeEach, describe, expect, it } from 'vitest'
import { growthStage, MAX_BOARDS, taskProgress } from '../domain/board'
import { on } from '../platform/events'
import { createBoard, deleteBoard, moveOnBoard, placeBefore } from './actions'
import { sanitizeTask, useTaskStore } from './taskStore'
import { STORE_SCHEMA_VERSION } from './persist'

const store = () => useTaskStore.getState()
const names = () => [...store().tasks].sort((a, b) => a.order - b.order).map((t) => t.name)

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ boards: [], tasks: ['a', 'b', 'c', 'd'].map((id, i) => sanitizeTask({ id, name: id, order: i, category: i < 2 ? 'Uni' : '' })) })
})

describe('boards', () => {
  it('starts from a category, and deleting keeps the tasks; undo brings it all back', () => {
    const id = createBoard('  Exams  ', 'uni')!
    expect(store().boards).toEqual([{ id, name: 'Exams' }])
    expect(store().tasks.filter((t) => t.boardId === id).map((t) => t.id)).toEqual(['a', 'b'])
    let undo = () => {}
    const off = on('tasks-undoable', (e) => (undo = e.undo))
    deleteBoard(id)
    off()
    expect(store().boards).toEqual([])
    expect(store().tasks).toHaveLength(4)
    expect(store().tasks.every((t) => t.boardId === '')).toBe(true)
    undo()
    expect(store().boards).toEqual([{ id, name: 'Exams' }])
    expect(store().tasks.filter((t) => t.boardId === id)).toHaveLength(2)
  })

  it('refuses empty names, unknown boards and too many boards', () => {
    expect(createBoard('  ')).toBeNull()
    store().updateTask('a', { boardId: 'nope' })
    expect(store().tasks[0].boardId).toBe('')
    for (let i = 0; i < MAX_BOARDS + 3; i++) createBoard(`b${i}`)
    expect(store().boards).toHaveLength(MAX_BOARDS)
  })

  it('loads older saves (no boards) and repairs damaged ones', async () => {
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [{ id: 'x', name: 'Old', doing: true }] }, version: 18 }))
    await useTaskStore.persist.rehydrate()
    expect(store()).toMatchObject({ boards: [], tasks: [{ name: 'Old', doing: true, boardId: '' }] })
    const boards = [{ id: 'k', name: 'Keep' }, { id: 'k', name: 'Twice' }, { id: 'n' }, 7]
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [{ id: 'x', boardId: 'gone' }, { id: 'y', boardId: 'k' }], boards }, version: STORE_SCHEMA_VERSION }))
    await useTaskStore.persist.rehydrate()
    expect(store().boards).toEqual([{ id: 'k', name: 'Keep' }])
    expect(store().tasks.map((t) => t.boardId)).toEqual(['', 'k'])
  })

  it('drops a card before another one, also from another column', () => {
    placeBefore('d', 'b')
    expect(names()).toEqual(['a', 'd', 'b', 'c'])
    placeBefore('a', 'c')
    expect(names()).toEqual(['d', 'b', 'a', 'c'])
    moveOnBoard('c', 'progress', 'doing')
    placeBefore('c', 'd')
    expect(names()).toEqual(['c', 'd', 'b', 'a'])
  })

  it('a card grows with its steps or its time', () => {
    const subtasks = [1, 2, 3, 4].map((n) => ({ id: `${n}`, name: 's', isCompleted: n < 3 }))
    expect(taskProgress(sanitizeTask({ subtasks }))).toBe(0.5)
    expect(taskProgress(sanitizeTask({ subtasks, estimatedTime: 10, trackedSeconds: 540 }))).toBe(0.9)
    expect(taskProgress(sanitizeTask({ estimatedTime: 10, trackedSeconds: 9999, repeatType: 'daily' }))).toBe(0)
    expect([growthStage(0, false), growthStage(0, true), growthStage(0.5, true), growthStage(0.9, false)]).toEqual(['seed', 'sprout', 'sapling', 'bud'])
  })
})
