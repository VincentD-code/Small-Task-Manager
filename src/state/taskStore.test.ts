import { describe, it, expect, beforeEach } from 'vitest'
import type { NewTaskInput, Task } from '../domain/types'
import type { ImportItem } from '../domain/task-import'
import { previewNextStreak, sanitizeTask, useTaskStore } from './taskStore'
import { STORE_SCHEMA_VERSION } from './persist'
import { useFruitStore } from './fruitStore'
import { addDays, localDayKey } from '../domain/dates'

type NewTask = NewTaskInput

function makeTask(over: Partial<NewTask> = {}): NewTask {
  return {
    name: 'Test task',
    description: '',
    category: 'general',
    difficulty: 5,
    estimatedTime: 30,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
    ...over,
  }
}

describe('taskStore', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
  })

  it('adds tasks with generated id and clean defaults', () => {
    useTaskStore.getState().addTask(makeTask({ name: '  Water  ' }))
    const [t] = useTaskStore.getState().tasks
    expect(t.id).toBeTruthy()
    expect(t.isCompleted).toBe(false)
    expect(t.streakCount).toBe(0)
    expect(t.createdAt).toBeTruthy()
  })

  it('toggleTask completes with streak 1 then un-completes honestly', () => {
    useTaskStore.getState().addTask(makeTask())
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().toggleTask(id)
    let t = useTaskStore.getState().tasks[0]
    expect(t.isCompleted).toBe(true)
    expect(t.completedAt).toBeTruthy()
    expect(t.streakCount).toBe(1)
    expect(t.lastStreakDay).toBe(localDayKey(new Date()))
    useTaskStore.getState().toggleTask(id)
    t = useTaskStore.getState().tasks[0]
    expect(t.isCompleted).toBe(false)
    expect(t.completedAt).toBeNull()
    // Streak preserved so same-day re-complete can't inflate it.
    expect(t.streakCount).toBe(1)
  })

  it('removeTask deletes the task (fruits are owned by fruitStore)', () => {
    useTaskStore.getState().addTask(makeTask())
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().removeTask(id)
    expect(useTaskStore.getState().tasks).toEqual([])
  })

  it('updateTask cannot forge completion state', () => {
    useTaskStore.getState().addTask(makeTask())
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().updateTask(id, {
      name: 'Renamed',
      isCompleted: true,
      completedAt: '2026-01-01T00:00:00.000Z',
      streakCount: 99,
    } as never)
    const t = useTaskStore.getState().tasks[0]
    expect(t.name).toBe('Renamed')
    expect(t.isCompleted).toBe(false)
    expect(t.streakCount).toBe(0)
  })

  it('checkRepeatingTasks recurs daily repeats, leaves fresh completions', () => {
    useTaskStore.getState().addTask(makeTask({ repeatType: 'daily' }))
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().toggleTask(id)
    // Backdate to yesterday: should recur.
    const yesterday = new Date(Date.now() - 86400000).toISOString()
    useTaskStore.setState((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, completedAt: yesterday } : t)),
    }))
    useTaskStore.getState().checkRepeatingTasks()
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
  })
})

describe('repeats and streaks use local days (E1–E3)', () => {
  const local = (d: number, h = 0, min = 0) => new Date(2026, 11, d, h, min)
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
  })

  function completedRepeat(over: Partial<Task>): string {
    useTaskStore.getState().addTask(makeTask({ repeatType: 'daily' }))
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.setState((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, isCompleted: true, ...over } : t)) }))
    return id
  }

  it('a daily task completed at 00:30 does not come back the same day', () => {
    completedRepeat({ completedAt: local(24, 0, 30).toISOString() })
    useTaskStore.getState().checkRepeatingTasks(local(24, 23, 0).getTime())
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(true)
    useTaskStore.getState().checkRepeatingTasks(local(25, 0, 1).getTime())
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
  })

  it('recurring moves the due date and reminder forward', () => {
    completedRepeat({
      completedAt: local(23, 20).toISOString(),
      dueDate: local(22).toISOString(),
      reminder: local(22, 9).toISOString(),
    })
    useTaskStore.getState().checkRepeatingTasks(local(24, 6).getTime())
    const t = useTaskStore.getState().tasks[0]
    expect(t.isCompleted).toBe(false)
    expect(t.dueDate).toBe(local(24).toISOString())
    expect(t.reminder).toBe(local(24, 9).toISOString())
  })

  it('a weekly task waits for its next due day', () => {
    completedRepeat({ repeatType: 'weekly', completedAt: local(21, 10).toISOString(), dueDate: local(21).toISOString() })
    useTaskStore.getState().checkRepeatingTasks(local(22, 10).getTime())
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(true)
    useTaskStore.getState().checkRepeatingTasks(local(28, 0, 5).getTime())
    expect(useTaskStore.getState().tasks[0].isCompleted).toBe(false)
    expect(useTaskStore.getState().tasks[0].dueDate).toBe(local(28).toISOString())
  })

  it('toggleTask records the LOCAL day as the streak day', () => {
    useTaskStore.getState().addTask(makeTask())
    useTaskStore.getState().toggleTask(useTaskStore.getState().tasks[0].id)
    const t = useTaskStore.getState().tasks[0]
    expect(t.lastStreakDay).toBe(localDayKey(new Date()))
  })

  it('weekly streaks continue across a 7-day gap, daily ones do not', () => {
    const base = { streakCount: 2, lastStreakDay: '2026-12-14', completedAt: null }
    expect(previewNextStreak({ ...base, repeatType: 'weekly', repeatInterval: 0 }, '2026-12-21')).toBe(3)
    expect(previewNextStreak({ ...base, repeatType: 'daily', repeatInterval: 0 }, '2026-12-21')).toBe(1)
  })
})

describe('sanitizeTask', () => {
  it('migrates legacy deadline to dueDate and clamps difficulty', () => {
    const t = sanitizeTask({ name: 'x', deadline: '2026-01-01', difficulty: 99 })
    expect(t.dueDate).toBe('2026-01-01')
    expect(t.difficulty).toBe(10)
  })

  it('repairs id-less tasks instead of dropping them', () => {
    const t = sanitizeTask({ name: 'kept' })
    expect(t.id).toBeTruthy()
    expect(t.name).toBe('kept')
  })
})

describe('previewNextStreak', () => {
  const today = localDayKey(new Date())
  const yesterday = addDays(today, -1)

  it('starts at 1, continues consecutive days, ignores same-day', () => {
    expect(previewNextStreak({ streakCount: 0, lastStreakDay: null, completedAt: null }, today)).toBe(1)
    expect(previewNextStreak({ streakCount: 3, lastStreakDay: yesterday, completedAt: null }, today)).toBe(4)
    expect(previewNextStreak({ streakCount: 3, lastStreakDay: today, completedAt: null }, today)).toBe(3)
  })

  it('resets after a gap', () => {
    const longAgo = addDays(today, -5)
    expect(previewNextStreak({ streakCount: 30, lastStreakDay: longAgo, completedAt: null }, today)).toBe(1)
  })
})

describe('manual order', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
  })

  function addThree() {
    for (const name of ['A', 'B', 'C']) useTaskStore.getState().addTask(makeTask({ name }))
    return useTaskStore.getState().tasks.map((t) => t.id)
  }

  function activeNames(): string[] {
    return useTaskStore
      .getState()
      .tasks.filter((t) => !t.isCompleted)
      .sort((a, b) => a.order - b.order)
      .map((t) => t.name)
  }

  it('assigns dense order on add and appends new tasks at the end', () => {
    const [a] = addThree()
    expect(useTaskStore.getState().tasks.map((t) => t.order)).toEqual([0, 1, 2])
    useTaskStore.getState().removeTask(a)
    useTaskStore.getState().addTask(makeTask({ name: 'D' }))
    // max + 1 survives deletes; manual sequence stays append-last.
    expect(activeNames()).toEqual(['B', 'C', 'D'])
    expect(useTaskStore.getState().tasks.map((t) => t.order)).toEqual([1, 2, 3])
  })

  it('sanitizeTask defaults missing order to the creation index (no persist bump)', () => {
    const raw = [{ name: 'x' }, { name: 'y', order: 7 }, { name: 'z', order: -3 }]
    const out = raw.map((r, i) => sanitizeTask(r, i))
    expect(out.map((t) => t.order)).toEqual([0, 7, 0])
  })

  it('moveTask reorders and renormalizes dense', () => {
    const [a] = addThree()
    useTaskStore.getState().moveTask(a, 2)
    expect(activeNames()).toEqual(['B', 'C', 'A'])
    expect(useTaskStore.getState().tasks.map((t) => t.order)).toEqual([2, 0, 1])
    // Move back to the top by id lookup (array order is not the contract).
    const c = useTaskStore.getState().tasks.find((t) => t.name === 'C')!
    useTaskStore.getState().moveTask(c.id, 0)
    expect(activeNames()).toEqual(['C', 'B', 'A'])
    expect(useTaskStore.getState().tasks.map((t) => t.order).sort()).toEqual([0, 1, 2])
  })

  it('moveTask clamps out-of-range indices and ignores unknown ids', () => {
    const [, b] = addThree()
    useTaskStore.getState().moveTask(b, 99)
    expect(activeNames()).toEqual(['A', 'C', 'B'])
    useTaskStore.getState().moveTask(b, -5)
    expect(activeNames()).toEqual(['B', 'A', 'C'])
    const before = useTaskStore.getState().tasks
    useTaskStore.getState().moveTask('nope', 0)
    expect(useTaskStore.getState().tasks).toBe(before)
  })

  it('moveTask leaves completed tasks untouched', () => {
    const [a, b, c] = addThree()
    useTaskStore.getState().toggleTask(b)
    const completedOrder = useTaskStore.getState().tasks.find((t) => t.id === b)!.order
    useTaskStore.getState().moveTask(c, 0)
    expect(activeNames()).toEqual(['C', 'A'])
    expect(useTaskStore.getState().tasks.find((t) => t.id === b)!.order).toBe(completedOrder)
    // Completed ids are not movable through the active-only ordering.
    const before = activeNames()
    useTaskStore.getState().moveTask(b, 0)
    expect(activeNames()).toEqual(before)
    expect(a).toBeTruthy()
  })

  it('updateTask cannot forge order', () => {
    addThree()
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().updateTask(id, { name: 'Renamed', order: 99 } as never)
    const t = useTaskStore.getState().tasks[0]
    expect(t.name).toBe('Renamed')
    expect(t.order).toBe(0)
  })
})

describe('clearCompleted', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
    useFruitStore.setState({ fruits: [] })
  })

  it('removes completed tasks, keeps active ones, and keeps all fruits', () => {
    useTaskStore.getState().addTask(makeTask({ name: 'Keep' }))
    useTaskStore.getState().addTask(makeTask({ name: 'Gone' }))
    const gone = useTaskStore.getState().tasks.find((t) => t.name === 'Gone')!
    useTaskStore.getState().toggleTask(gone.id)
    const completedAt = useTaskStore.getState().tasks.find((t) => t.id === gone.id)!.completedAt!
    // The garden remembers: this fruit must survive the clear.
    useFruitStore.getState().addFruit({ taskId: gone.id, taskName: 'Gone', difficulty: 5, completedAt })

    useTaskStore.getState().clearCompleted()

    expect(useTaskStore.getState().tasks.map((t) => t.name)).toEqual(['Keep'])
    expect(useFruitStore.getState().fruits.map((f) => f.taskId)).toEqual([gone.id])
  })

  it('is a no-op without completed tasks', () => {
    useTaskStore.getState().addTask(makeTask({ name: 'Active' }))
    useTaskStore.getState().clearCompleted()
    expect(useTaskStore.getState().tasks.map((t) => t.name)).toEqual(['Active'])
  })
})

describe('externalId (schema v6)', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
  })

  it('defaults to null for app-made tasks and keeps an importer id', () => {
    useTaskStore.getState().addTask(makeTask({ name: 'mine' }))
    useTaskStore.getState().addTask(makeTask({ name: 'imported', externalId: 'plan:S001' }))
    const [mine, imported] = useTaskStore.getState().tasks
    expect(mine.externalId).toBeNull()
    expect(imported.externalId).toBe('plan:S001')
  })

  it('cannot be changed through updateTask', () => {
    useTaskStore.getState().addTask(makeTask({ externalId: 'plan:S001' }))
    const id = useTaskStore.getState().tasks[0].id
    useTaskStore.getState().updateTask(id, { name: 'renamed', externalId: 'forged' } as unknown as Partial<Task>)
    const t = useTaskStore.getState().tasks[0]
    expect(t.name).toBe('renamed')
    expect(t.externalId).toBe('plan:S001')
  })

  it('sanitizes missing, empty and non-string values to null', () => {
    expect(sanitizeTask({ name: 'a' }).externalId).toBeNull()
    expect(sanitizeTask({ name: 'a', externalId: '   ' }).externalId).toBeNull()
    expect(sanitizeTask({ name: 'a', externalId: 42 }).externalId).toBeNull()
    expect(sanitizeTask({ name: 'a', externalId: 'x'.repeat(201) }).externalId).toBeNull()
    expect(sanitizeTask({ name: 'a', externalId: ' plan:S1 ' }).externalId).toBe('plan:S1')
  })

  it('loads a v5 save (as written by an old app or restored from a v5 backup)', async () => {
    const v5Task = {
      id: 'old-1', name: 'Old task', description: '', category: 'general', difficulty: 4,
      estimatedTime: 30, dueDate: null, reminder: null, repeatType: 'none', repeatInterval: 0,
      subtasks: [], isCompleted: true, completedAt: '2026-11-01T10:00:00.000Z', streakCount: 2,
      lastStreakDay: '2026-11-01', createdAt: '2026-10-01T10:00:00.000Z', order: 0,
    }
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [v5Task] }, version: 5 }))
    await useTaskStore.persist.rehydrate()
    const [t] = useTaskStore.getState().tasks
    expect(t).toMatchObject({ id: 'old-1', name: 'Old task', isCompleted: true, streakCount: 2, externalId: null })
    // v7: the legacy 'general' default becomes "no category".
    expect(t.category).toBe('')
  })

  it('round-trips externalId through persistence (backup → restore)', async () => {
    useTaskStore.getState().addTask(makeTask({ externalId: 'plan:S002' }))
    const saved = localStorage.getItem('task-store')!
    expect(JSON.parse(saved).version).toBe(STORE_SCHEMA_VERSION)
    useTaskStore.setState({ tasks: [] })
    localStorage.setItem('task-store', saved)
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState().tasks[0].externalId).toBe('plan:S002')
  })
})

describe('importTasks', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
    useFruitStore.setState({ fruits: [] })
  })

  const imported = (key: string): ImportItem['input'] => ({
    ...makeTask({ name: `S ${key}` }),
    externalId: `plan:${key}`,
    subtasks: [{ name: 'a', isCompleted: false }],
  })

  it('appends adds after existing tasks in plan order, with fresh ids and active state', () => {
    useTaskStore.getState().addTask(makeTask({ name: 'mine' }))
    const res = useTaskStore.getState().importTasks({ toAdd: [imported('S1'), imported('S2')], toUpdate: [] })
    expect(res).toEqual({ added: 2, updated: 0 })
    const tasks = useTaskStore.getState().tasks
    expect(tasks.map((t) => [t.name, t.order, t.externalId])).toEqual([
      ['mine', 0, null],
      ['S S1', 1, 'plan:S1'],
      ['S S2', 2, 'plan:S2'],
    ])
    expect(tasks[1].subtasks[0].id).toEqual(expect.any(String))
    expect(tasks.every((t) => !t.isCompleted && t.completedAt === null)).toBe(true)
  })

  it('updates in place, keeps order, completion and existing subtask ticks; never touches fruits', () => {
    useTaskStore.getState().importTasks({ toAdd: [imported('S1'), imported('S2')], toUpdate: [] })
    const target = useTaskStore.getState().tasks[1]
    useTaskStore.getState().toggleSubtask(target.id, target.subtasks[0].id)
    const subId = target.subtasks[0].id
    const res = useTaskStore.getState().importTasks({
      toAdd: [],
      toUpdate: [
        {
          id: target.id,
          externalId: 'plan:S2',
          changes: {
            name: 'Renamed',
            difficulty: 99 as never,
            subtasks: [{ id: subId, name: 'a', isCompleted: false }, { name: 'b', isCompleted: true }],
            // forged fields must be ignored
            ...({ order: 50, isCompleted: true, externalId: 'x' } as object),
          },
        },
      ],
    })
    expect(res).toEqual({ added: 0, updated: 1 })
    const t = useTaskStore.getState().tasks[1]
    expect(t).toMatchObject({ name: 'Renamed', difficulty: 10, order: 1, isCompleted: false, externalId: 'plan:S2' })
    expect(t.subtasks.map((s) => [s.id === subId, s.name, s.isCompleted])).toEqual([
      [true, 'a', true],
      [false, 'b', false],
    ])
    expect(useFruitStore.getState().fruits).toEqual([])
  })

  it('skips stale updates (task completed since planning) and duplicate adds', () => {
    useTaskStore.getState().importTasks({ toAdd: [imported('S1')], toUpdate: [] })
    const t = useTaskStore.getState().tasks[0]
    useTaskStore.getState().toggleTask(t.id)
    const res = useTaskStore.getState().importTasks({
      toAdd: [imported('S1')],
      toUpdate: [{ id: t.id, externalId: 'plan:S1', changes: { name: 'late' } }],
    })
    expect(res).toEqual({ added: 0, updated: 0 })
    expect(useTaskStore.getState().tasks).toHaveLength(1)
    expect(useTaskStore.getState().tasks[0].name).toBe('S S1')
  })

  it('places a task on a planned board and changes nothing else; a deleted board means none', () => {
    const uni = useTaskStore.getState().addBoard('Uni')!
    useTaskStore.getState().importTasks({ toAdd: [imported('S1'), imported('S2')], toUpdate: [] })
    const [first, second] = useTaskStore.getState().tasks
    useTaskStore.getState().toggleSubtask(first.id, first.subtasks[0].id)
    const before = useTaskStore.getState().tasks[0]
    useTaskStore.getState().importTasks({
      toAdd: [{ ...imported('S3'), boardId: 'gone' }],
      toUpdate: [
        { id: first.id, externalId: 'plan:S1', changes: { boardId: uni } },
        { id: second.id, externalId: 'plan:S2', changes: { boardId: 'gone' } },
      ],
    })
    const after = useTaskStore.getState().tasks
    expect(after[0]).toEqual({ ...before, boardId: uni })
    expect(after.map((t) => t.boardId)).toEqual([uni, '', ''])
  })

  it('writes to storage once per import', () => {
    let writes = 0
    const unsub = useTaskStore.subscribe(() => writes++)
    useTaskStore.getState().importTasks({ toAdd: [imported('S1'), imported('S2'), imported('S3')], toUpdate: [] })
    unsub()
    expect(writes).toBe(1)
  })
})

describe('task timers (schema v9)', () => {
  const base = Date.UTC(2026, 11, 23, 9)
  it('runs one timer at a time and adds elapsed time on stop or completion', () => {
    useTaskStore.setState({ tasks: [] })
    useTaskStore.getState().addTask(makeTask({ name: 'A' }))
    useTaskStore.getState().addTask(makeTask({ name: 'B' }))
    const [a, b] = useTaskStore.getState().tasks
    useTaskStore.getState().startTimer(a.id, base)
    useTaskStore.getState().startTimer(b.id, base + 600_000) // stops A after 10 min
    const get = (id: string) => useTaskStore.getState().tasks.find((t) => t.id === id)!
    expect(get(a.id)).toMatchObject({ trackedSeconds: 600, timerStartedAt: null })
    expect(get(b.id).timerStartedAt).not.toBeNull()
    useTaskStore.getState().stopTimer(b.id, base + 900_000)
    expect(get(b.id).trackedSeconds).toBe(300)
    // Edits can't write tracked time.
    useTaskStore.getState().updateTask(a.id, { trackedSeconds: 99 } as never)
    expect(get(a.id).trackedSeconds).toBe(600)
  })

  it('a v8 save loads with no tracked time; bad values are repaired', async () => {
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [{ id: 'x', name: 'Old' }, { id: 'y', name: 'Bad', trackedSeconds: -5, timerStartedAt: 'nope' }] }, version: 8 }))
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState().tasks.map((t) => [t.trackedSeconds, t.timerStartedAt])).toEqual([[0, null], [0, null]])
  })
})

describe('monthly repeats (schema v15)', () => {
  it('remembers the 31st through February, until the date is edited', () => {
    const iso = (m: number, d: number) => new Date(2027, m - 1, d).toISOString()
    const saved = sanitizeTask({ id: 'm', name: 'Rent', repeatType: 'monthly', dueDate: iso(1, 31), isCompleted: true, completedAt: iso(1, 31) })
    expect(saved.monthDay).toBeNull() // older saves have none
    useTaskStore.setState({ tasks: [saved] })
    useTaskStore.getState().checkRepeatingTasks(Date.parse(iso(2, 28)))
    const task = () => useTaskStore.getState().tasks[0]
    expect(task()).toMatchObject({ dueDate: iso(2, 28), monthDay: 31, isCompleted: false })
    // Saving the form with the same date keeps it; a new date forgets it.
    useTaskStore.getState().updateTask('m', { name: 'Rent!', dueDate: iso(2, 28) })
    expect(task().monthDay).toBe(31)
    useTaskStore.getState().updateTask('m', { dueDate: iso(3, 5) })
    expect(task().monthDay).toBeNull()
  })
})

describe('study links (schema v17)', () => {
  const link = { label: 'Moodle', url: 'https://moodle.example.org/' }

  it('older saves load without links; saved ones survive, repaired', async () => {
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [{ id: 'a', name: 'A' }] }, version: 16 }))
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState()).toMatchObject({ tasks: [{ links: [] }], categoryLinks: {} })
    const bad = { label: 'x', url: 'javascript:alert(1)' }
    localStorage.setItem('task-store', JSON.stringify({ state: { tasks: [{ id: 'a', links: [bad, link] }], categoryLinks: { gee: [link, bad] } }, version: STORE_SCHEMA_VERSION }))
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState()).toMatchObject({ tasks: [{ links: [link] }], categoryLinks: { gee: [link] } })
  })

  it('only setTaskLinks writes links, and an emptied category goes', () => {
    useTaskStore.setState({ tasks: [sanitizeTask({ id: 'a', name: 'A' })], categoryLinks: {} })
    const store = useTaskStore.getState()
    store.setTaskLinks('a', [link])
    store.updateTask('a', { links: [] } as never)
    expect(useTaskStore.getState().tasks[0].links).toEqual([link])
    store.setCategoryLinks('GEE', [link])
    expect(useTaskStore.getState().categoryLinks).toEqual({ gee: [link] })
    store.setCategoryLinks('gee', [])
    expect(useTaskStore.getState().categoryLinks).toEqual({})
  })
})
