import { describe, expect, it } from 'vitest'
import { focusStatus, parseFocus, toggleFocus, EMPTY_FOCUS } from './focus'
import type { Task, TaskFruit } from './types'

const today = '2026-12-23'
const task = (id: string) => ({ id, name: `T ${id}` }) as Task
const fruit = (taskId: string, completedAt: string) => ({ id: `${taskId}:${completedAt}`, taskId, taskName: taskId, difficulty: 3, completedAt }) as TaskFruit

describe('daily focus', () => {
  it('holds at most three tasks for one day', () => {
    let f = EMPTY_FOCUS
    for (const id of ['a', 'b', 'c']) f = toggleFocus(f, id, today)!
    expect(f.taskIds).toEqual(['a', 'b', 'c'])
    expect(toggleFocus(f, 'd', today)).toBeNull()
    expect(toggleFocus(f, 'b', today)?.taskIds).toEqual(['a', 'c'])
    // Tomorrow starts empty.
    expect(toggleFocus(f, 'd', '2026-12-24')).toEqual({ day: '2026-12-24', taskIds: ['d'] })
  })

  it('is complete when every pick rooted a fruit today (deleted tasks drop out)', () => {
    const f = { day: today, taskIds: ['a', 'b', 'gone'] }
    const tasks = [task('a'), task('b')]
    const noon = new Date(2026, 11, 23, 12).toISOString()
    const yesterday = new Date(2026, 11, 22, 12).toISOString()
    expect(focusStatus(f, tasks, [fruit('a', noon), fruit('b', yesterday)], today)).toMatchObject({ complete: false })
    const s = focusStatus(f, tasks, [fruit('a', noon), fruit('b', noon)], today)
    expect(s.complete).toBe(true)
    expect(s.items.map((i) => i.id)).toEqual(['a', 'b'])
    expect(focusStatus({ day: '2026-12-22', taskIds: ['a'] }, tasks, [], today).items).toEqual([])
  })

  it('parses only well-formed stored values', () => {
    expect(parseFocus(null)).toEqual(EMPTY_FOCUS)
    expect(parseFocus('{bad')).toEqual(EMPTY_FOCUS)
    expect(parseFocus(JSON.stringify({ day: 'x', taskIds: [] }))).toEqual(EMPTY_FOCUS)
    expect(parseFocus(JSON.stringify({ day: today, taskIds: ['a', 'a', 3, 'b', 'c', 'd'] }))).toEqual({ day: today, taskIds: ['a', 'b', 'c'] })
  })
})
