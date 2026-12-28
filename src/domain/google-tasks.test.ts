import { describe, expect, it } from 'vitest'
import { googleRef, isGoogleClientId, linkAfterToggle, parseGoogleTask, planGoogleSync, sanitizeGoogleLinks, tasksToLookUp, type GoogleLinks, type GoogleTask } from './google-tasks'
import { MAX_IMPORT_TASKS } from './task-import'
import { toDateInputValue } from './task-fields'
import type { Task } from './types'

const g = (id: string, over: Partial<GoogleTask> = {}): GoogleTask => ({ id, title: `Task ${id}`, notes: '', due: null, parent: null, ...over })
const fetched = (tasks: GoogleTask[], missing = {}) => ({ lists: [{ id: 'L', title: 'Study', tasks }], missing })
const local = (key: string, over: Partial<Task> = {}): Task => ({
  id: `local-${key}`, name: `Task ${key}`, description: '', category: 'Study', difficulty: 5, estimatedTime: 30, dueDate: null,
  reminder: null, repeatType: 'none', repeatInterval: 0, monthDay: null, subtasks: [], isCompleted: false, completedAt: null,
  streakCount: 0, lastStreakDay: null, createdAt: '2026-12-01T10:00:00.000Z', order: 0, externalId: `google:L/${key}`,
  trackedSeconds: 0, timerStartedAt: null, earlierSeconds: 0, links: [], doing: false, boardId: '', ...over,
})
/** Links after a first sync of these tasks. */
const synced = (tasks: GoogleTask[]): GoogleLinks => planGoogleSync([], {}, fetched(tasks)).links

describe('google tasks: reading', () => {
  it('keeps the due day in every time zone', () => {
    const t = parseGoogleTask({ id: 'a', title: ' Essay ', due: '2026-12-31T00:00:00.000Z' })!
    expect(t).toMatchObject({ title: 'Essay', due: '2026-12-31' })
    const [added] = planGoogleSync([], {}, fetched([t])).toAdd
    expect(toDateInputValue(added.dueDate)).toBe('2026-12-31')
  })

  it('repairs bad input', () => {
    expect(parseGoogleTask({ title: 'no id' })).toBeNull()
    expect(parseGoogleTask({ id: 'a', due: 'soon' })?.due).toBeNull()
    expect(sanitizeGoogleLinks({ a: { list: 'L', status: 'odd' }, b: 3, c: { list: 'L', status: 'done', want: 'x' } })).toEqual({ c: { list: 'L', status: 'done', kids: [] } })
    expect(sanitizeGoogleLinks(null)).toEqual({})
    expect(googleRef('google:L/a')).toEqual({ list: 'L', key: 'a' })
    expect(googleRef('plan:1')).toBeNull()
    expect(isGoogleClientId('12-ab.apps.googleusercontent.com')).toBe(true)
    expect(isGoogleClientId('https://evil.example/.apps.googleusercontent.com')).toBe(false)
  })
})

describe('google tasks: planning', () => {
  it('adds tasks with their subtasks, skipping blank lines', () => {
    const plan = planGoogleSync([], {}, fetched([g('a'), g('kid', { parent: 'a' }), g('blank', { title: '' }), g('orphan', { parent: 'closed' })]))
    expect(plan.toAdd.map((t) => t.name)).toEqual(['Task a', 'Task orphan'])
    expect(plan.toAdd[0]).toMatchObject({ externalId: 'google:L/a', category: 'Study', difficulty: 5, subtasks: [{ name: 'Task kid', isCompleted: false }] })
  })

  it('caps one sync and brings the rest next time', () => {
    const many = Array.from({ length: MAX_IMPORT_TASKS + 3 }, (_, i) => g(`t${i}`))
    const plan = planGoogleSync([], {}, fetched(many))
    expect(plan.toAdd).toHaveLength(MAX_IMPORT_TASKS)
    expect(plan.leftOver).toBe(3)
    expect(plan.links[`t${MAX_IMPORT_TASKS}`]).toBeUndefined()
  })

  it('takes only what changed in Google, keeping edits made here', () => {
    const links = synced([g('a')])
    const mine = local('a', { name: 'My name', difficulty: 9 })
    expect(planGoogleSync([mine], links, fetched([g('a')])).toUpdate).toEqual([])
    const [u] = planGoogleSync([mine], links, fetched([g('a', { notes: 'new' }), g('kid', { parent: 'a' })])).toUpdate
    expect(u.changes).toEqual({ description: 'new', subtasks: [{ name: 'Task kid', isCompleted: false }] })
  })

  it('does not bring back a task deleted here', () => {
    expect(planGoogleSync([], synced([g('a')]), fetched([g('a')])).toAdd).toEqual([])
  })

  it('looks up tasks Google no longer lists, and asks about finished ones', () => {
    const links = synced([g('a'), g('b')])
    const tasks = [local('a'), local('b')]
    expect(tasksToLookUp(tasks, links, fetched([]).lists).map((x) => x.key)).toEqual(['a', 'b'])
    const plan = planGoogleSync(tasks, links, fetched([], { a: 'done', b: 'gone' }))
    expect(plan.done.map((d) => d.key)).toEqual(['a'])
    expect(plan.links.a.status).toBe('active') // asked again until confirmed
    expect(plan.links.b.status).toBe('gone')
    expect(tasksToLookUp([tasks[1]], plan.links, [])).toEqual([])
  })

  it('sends a finish Google missed, and reopens one opened again there', () => {
    const done = local('a', { isCompleted: true, completedAt: '2026-12-28T10:00:00.000Z' })
    const links = synced([g('a')])
    expect(planGoogleSync([done], links, fetched([g('a')])).links.a.want).toBe('done')
    const told: GoogleLinks = { a: { ...links.a, status: 'done' } }
    expect(planGoogleSync([done], told, fetched([g('a')])).toReopen).toEqual(['local-a'])
    // Fetched before our own write landed: not a reopening.
    expect(planGoogleSync([done], told, fetched([g('a')]), new Set(['a'])).toReopen).toEqual([])
  })

  it('un-ticking is sent, a repeat coming back is not', () => {
    const day = (iso: string) => iso.slice(0, 10)
    const link: GoogleLinks[string] = { list: 'L', status: 'done', kids: [] }
    const done = local('a', { isCompleted: true, completedAt: '2026-12-27T10:00:00.000Z' })
    expect(linkAfterToggle(done, local('a'), link, day, '2026-12-28')?.want).toBe('active')
    expect(linkAfterToggle({ ...done, repeatType: 'daily' }, local('a', { repeatType: 'daily' }), link, day, '2026-12-28')).toBeNull()
    expect(linkAfterToggle(local('a', { externalId: null }), { ...done, externalId: null }, undefined, day, '2026-12-28')).toBeNull()
  })
})
