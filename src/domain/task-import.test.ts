import { describe, expect, it } from 'vitest'
import fixtureText from '../../docs/examples/study-plan-tasks.json?raw'
import type { Task } from './types'
import { mergeSubtasks, parseTaskImport, planTaskImport, summarizeImportPlan, type ImportItem, type ParsedImport } from './task-import'

function parseOk(text: string): ParsedImport {
  const res = parseTaskImport(text)
  if (!res.ok) throw new Error(res.error)
  return res
}

function file(tasks: unknown[], over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'task-tree-tasks',
    version: 1,
    source: 'Test plan',
    sourceId: 'plan',
    exportedAt: '2026-12-22T10:00:00Z',
    tasks,
    ...over,
  })
}

function item(key: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    externalId: `plan:${key}`,
    name: `Session ${key}`,
    description: '',
    category: 'NV',
    difficulty: 7,
    estimatedTime: 120,
    dueDate: '2027-01-10',
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [{ name: 'a', isCompleted: false }, { name: 'b', isCompleted: false }],
    isCompleted: false,
    ...over,
  }
}

/** What the store would hold after adding an item (ids minted, order set). */
function asTask(input: ImportItem['input'], i: number, over: Partial<Task> = {}): Task {
  return {
    ...input,
    id: `task-${i}`,
    subtasks: input.subtasks.map((s, j) => ({ id: `sub-${i}-${j}`, name: s.name, isCompleted: false })),
    createdAt: '2026-12-22T10:00:00.000Z',
    isCompleted: false,
    completedAt: null,
    streakCount: 0,
    lastStreakDay: null,
    order: i,
    trackedSeconds: 0,
    timerStartedAt: null, earlierSeconds: 0, monthDay: null, links: [], doing: false, boardId: '',
    ...over,
  }
}

/** Local midnight of a calendar day, like task-dates.test's isoLocalMidnight. */
function isoLocalMidnight(y: number, m: number, d: number): string {
  return new Date(y, m - 1, d, 0, 0, 0, 0).toISOString()
}

describe('parseTaskImport', () => {
  it('reads the real study-plan fixture: 107 items, 5 exams, nothing skipped or repaired', () => {
    const parsed = parseOk(fixtureText)
    expect(parsed.sourceId).toBe('exam-prep-wise2627')
    expect(parsed.items).toHaveLength(107)
    expect(parsed.skipped).toHaveLength(0)
    expect(parsed.items.filter((i) => i.repairs.length > 0)).toEqual([])
    const exams = parsed.items.filter((i) => i.externalId.includes(':EXAM-'))
    expect(exams).toHaveLength(5)
    expect(exams.every((e) => e.input.difficulty === 10)).toBe(true)
  })

  it('converts a local dueDate to local midnight (time-zone safe)', () => {
    const parsed = parseOk(file([item('S1', { dueDate: '2027-01-22' })]))
    expect(parsed.items[0].input.dueDate).toBe(isoLocalMidnight(2027, 1, 22))
  })

  it('rejects a wrong format or version', () => {
    expect(parseTaskImport(file([], { format: 'task-tree-backup' }))).toMatchObject({ ok: false })
    expect(parseTaskImport(file([], { version: 2 }))).toMatchObject({ ok: false })
    expect(parseTaskImport('{not json')).toMatchObject({ ok: false })
    expect(parseTaskImport(file([], { sourceId: '' }))).toMatchObject({ ok: false })
    expect(parseTaskImport(file([], { tasks: 'nope' }))).toMatchObject({ ok: false })
  })

  it('rejects a duplicate externalId in the file', () => {
    const res = parseTaskImport(file([item('S1'), item('S2'), item('S1')]))
    expect(res).toEqual({ ok: false, error: 'Duplicate externalId in file: plan:S1' })
  })

  it('rejects more than 1000 tasks', () => {
    const many = Array.from({ length: 1001 }, (_, i) => item(`S${i}`))
    expect(parseTaskImport(file(many))).toMatchObject({ ok: false })
  })

  it('skips bad items with a named reason instead of throwing', () => {
    const parsed = parseOk(file([42, item('S1', { externalId: '' }), item('S2', { externalId: 'other:S2' }), item('S3')]))
    expect(parsed.items.map((i) => i.externalId)).toEqual(['plan:S3'])
    expect(parsed.skipped.map((s) => [s.index, s.reason])).toEqual([
      [0, 'not an object'],
      [1, 'missing externalId'],
      [2, 'externalId must start with "plan:"'],
    ])
  })

  it('repairs fields the way sanitizeTask does', () => {
    const parsed = parseOk(
      file([
        item('S1', {
          name: '  ',
          difficulty: 42,
          estimatedTime: -5,
          repeatType: 'hourly',
          repeatInterval: 99999,
          dueDate: '2027-02-30',
          subtasks: [{ name: '' }, { name: ' keep ' }, 'junk'],
        }),
      ]),
    )
    const { input, repairs } = parsed.items[0]
    expect(input).toMatchObject({
      name: 'Untitled',
      difficulty: 10,
      estimatedTime: 0,
      repeatType: 'none',
      repeatInterval: 3650,
      dueDate: null,
      subtasks: [{ name: 'keep', isCompleted: false }],
    })
    expect(repairs).toEqual(
      expect.arrayContaining(['empty name', 'difficulty clamped', 'estimatedTime clamped', 'unknown repeatType', 'invalid dueDate', 'empty subtasks dropped']),
    )
  })
})

describe('planTaskImport', () => {
  const fixture = parseOk(fixtureText)

  it('adds everything into an empty list, in file (date) order', () => {
    const plan = planTaskImport([], fixture)
    expect(plan.toAdd).toHaveLength(107)
    expect(plan.toUpdate).toHaveLength(0)
    expect(plan.toAdd.map((t) => t.externalId)).toEqual(fixture.items.map((i) => i.externalId))
    expect(summarizeImportPlan(plan)).toBe(`Add 107 · Update 0 · Skip 0 — from ${fixture.source}`)
  })

  it('re-importing the same file adds and changes nothing', () => {
    const existing = planTaskImport([], fixture).toAdd.map((input, i) => asTask(input, i))
    const plan = planTaskImport(existing, fixture)
    expect(plan.toAdd).toHaveLength(0)
    expect(plan.toUpdate).toHaveLength(0)
    expect(plan.unchanged).toBe(107)
    expect(plan.missingFromFile).toBe(0)
  })

  it('ignores the user’s own tasks', () => {
    const mine = asTask(parseOk(file([item('X')])).items[0].input, 0, { externalId: null, name: 'my own' })
    const plan = planTaskImport([mine], parseOk(file([item('S1')])))
    expect(plan.toAdd).toHaveLength(1)
    expect(plan.missingFromFile).toBe(0)
  })

  it('updates a changed item in place: only changed fields, never order or completion', () => {
    const v1 = parseOk(file([item('S1'), item('S2')]))
    const existing = v1.items.map((entry, i) => asTask(entry.input, i + 5))
    existing[1].subtasks[0].isCompleted = true // the user ticked "a"
    const v2 = parseOk(
      file([item('S1'), item('S2', { name: 'Renamed', subtasks: [{ name: 'a' }, { name: 'c' }] })]),
    )
    const plan = planTaskImport(existing, v2)
    expect(plan.unchanged).toBe(1)
    expect(plan.toUpdate).toEqual([
      {
        id: 'task-6',
        externalId: 'plan:S2',
        changes: {
          name: 'Renamed',
          subtasks: [
            { id: 'sub-6-0', name: 'a', isCompleted: true },
            { name: 'c', isCompleted: false },
          ],
        },
      },
    ])
    const keys = Object.keys(plan.toUpdate[0].changes)
    for (const forbidden of ['order', 'isCompleted', 'completedAt', 'streakCount', 'lastStreakDay', 'externalId', 'id']) {
      expect(keys).not.toContain(forbidden)
    }
  })

  it('leaves a completed item untouched and counts it', () => {
    const v1 = parseOk(file([item('S1')]))
    const existing = [asTask(v1.items[0].input, 0, { isCompleted: true, completedAt: '2026-12-23T10:00:00.000Z' })]
    const plan = planTaskImport(existing, parseOk(file([item('S1', { name: 'Changed' })])))
    expect(plan.unchangedCompleted).toBe(1)
    expect(plan.toUpdate).toHaveLength(0)
    expect(plan.toAdd).toHaveLength(0)
  })

  it('counts active tasks the file no longer lists, but never removes them', () => {
    const v1 = parseOk(file([item('S1'), item('S2'), item('S3')]))
    const existing = v1.items.map((entry, i) => asTask(entry.input, i))
    existing[2].isCompleted = true
    const plan = planTaskImport(existing, parseOk(file([item('S1')])))
    expect(plan.missingFromFile).toBe(1)
    expect(plan.toUpdate).toHaveLength(0)
  })

  it('counts new items the source marked done, and still imports them as active', () => {
    const plan = planTaskImport([], parseOk(file([item('S1', { isCompleted: true }), item('S2')])))
    expect(plan.toAdd).toHaveLength(2)
    expect(plan.markedDoneInSource).toBe(1)
    expect(plan.toAdd[0]).not.toHaveProperty('isCompleted')
  })

  it('treats the same local due day as unchanged even if the stored instant differs', () => {
    const v1 = parseOk(file([item('S1')]))
    const t = asTask(v1.items[0].input, 0)
    // e.g. saved at 00:00 local in one zone, now read in another: same day, other hour.
    t.dueDate = new Date(new Date(t.dueDate!).getTime() + 3 * 3600_000).toISOString()
    expect(planTaskImport([t], v1).unchanged).toBe(1)
  })
})

describe('mergeSubtasks', () => {
  it('matches by name, keeps ticks and ids, handles repeated names one-to-one', () => {
    const existing = [
      { id: '1', name: 'x', isCompleted: true },
      { id: '2', name: 'x', isCompleted: false },
      { id: '3', name: 'gone', isCompleted: true },
    ]
    expect(mergeSubtasks(existing, [{ name: 'x', isCompleted: false }, { name: 'new', isCompleted: false }])).toEqual([
      { id: '1', name: 'x', isCompleted: true },
      { name: 'new', isCompleted: false },
    ])
  })
})
