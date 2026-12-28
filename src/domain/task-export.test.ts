import { describe, expect, it } from 'vitest'
import { LOCAL_SOURCE_ID, buildTaskExport, exportSources } from './task-export'
import { parseTaskImport, planTaskImport } from './task-import'
import { sanitizeTask } from '../state/taskStore'
import type { Task } from './types'

const task = (over: Partial<Task>, i: number): Task => sanitizeTask({ id: `t${i}`, name: `task ${i}`, difficulty: 4, order: i, ...over }, i)

const tasks = [
  task({ externalId: 'plan:S2', name: 'Second', dueDate: new Date(2026, 11, 24).toISOString(), isCompleted: true, completedAt: '2026-12-23T10:00:00.000Z' }, 1),
  task({ externalId: 'plan:S1', name: 'First', subtasks: [{ id: 'a', name: 'read', isCompleted: true }] }, 0),
  task({ name: 'Groceries' }, 2),
]

describe('task export', () => {
  it('lists sources, imported first and local last', () => {
    expect(exportSources(tasks)).toEqual([
      { sourceId: 'plan', count: 2, done: 1 },
      { sourceId: LOCAL_SOURCE_ID, count: 1, done: 0 },
    ])
  })

  it('writes one source in manual order with local due days and completion', () => {
    const file = buildTaskExport(tasks, 'plan', new Date('2026-12-23T12:00:00Z'))
    expect(file.tasks.map((t) => [t.externalId, t.dueDate, t.isCompleted])).toEqual([
      ['plan:S1', null, false],
      ['plan:S2', '2026-12-24', true],
    ])
    expect(file.tasks[0].subtasks).toEqual([{ name: 'read', isCompleted: true }])
  })

  it('round-trips: importing the export back changes nothing', () => {
    const parsed = parseTaskImport(JSON.stringify(buildTaskExport(tasks, 'plan')))
    if (!parsed.ok) throw new Error(parsed.error)
    const plan = planTaskImport(tasks, parsed)
    expect(plan.toAdd).toHaveLength(0)
    expect(plan.toUpdate).toHaveLength(0)
  })

  it('names the board, so a fresh install puts the tasks back on it', () => {
    const onBoard = tasks.map((t, i) => ({ ...t, boardId: i === 0 ? 'x' : 'deleted' }))
    const file = JSON.stringify(buildTaskExport(onBoard, 'plan', new Date(), [{ id: 'x', name: 'Uni' }]))
    const parsed = parseTaskImport(file)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.items.some((i) => i.board === 'Uni')).toBe(true)
    expect(file).not.toContain('deleted')
    const there = { boards: [{ id: 'new-id', name: 'uni' }], categories: [] }
    expect(planTaskImport([], parsed, there).toAdd.some((t) => t.boardId === 'new-id')).toBe(true)
    expect(planTaskImport(onBoard, parsed, there).toUpdate).toEqual([])
  })

  it('gives local tasks ids under their own source, so the file is valid', () => {
    const parsed = parseTaskImport(JSON.stringify(buildTaskExport(tasks, LOCAL_SOURCE_ID)))
    expect(parsed.ok && parsed.items.map((i) => i.externalId)).toEqual([`${LOCAL_SOURCE_ID}:t2`])
  })
})
