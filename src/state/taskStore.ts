import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { NewTaskInput, Subtask, Task, TaskUpdate } from '../domain/types'
import type { ImportPlan } from '../domain/task-import'
import { dayDiff, dayKeyOf, isDayKey, localDayKey } from '../domain/dates'
import { cleanBoardName, MAX_BOARDS, sanitizeBoards, type Board } from '../domain/board'
import { boardOfCategory, categoryKey, categoryStacks, cleanCategoryName, entriesOf, MAX_CATEGORIES, placeCategory, sanitizeCategories, type CategoryEntry, type CategorySide } from '../domain/categories'
import { linksOfCategory, sanitizeCategoryLinks, sanitizeStudyLinks, type CategoryLinks, type StudyLink } from '../domain/study-links'
import { bankEntryOf, bankKey, putInBank, sanitizeBank, type BankEntry } from '../domain/task-bank'
import { stepGrowth } from '../domain/growth'
import { cleanStepDetails, estimateForSteps } from '../domain/steps'
import { earlierGrowth } from '../domain/sanitize'
import { cleanRepeatDays, isWaiting, newRound, nextRecurrence, onRepeatDays, repeatStepDays, resumed } from '../domain/recurrence'
import { isActive } from '../domain/task-dates'
import { STORE_SCHEMA_VERSION, asRecord, asRecords, clampDifficulty, clampInt, isNewerPersistedVersion, localStorageJSON, toFiniteNumber } from './persist'

/** Non-empty string (trimmed, capped) or null. v5 and older saves have none. */
export function sanitizeExternalId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim()
  return v && v.length <= 200 ? v : null
}

function sanitizeDayKey(raw: unknown): string | null {
  return isDayKey(raw) ? raw : null
}

export function sanitizeTask(raw: unknown, fallbackIndex = 0): Task {
  const r = asRecord(raw)
  // Repair instead of dropping: an id-less task keeps its content with a fresh id.
  const id = typeof r.id === 'string' && r.id ? r.id : makeTaskId()
  const dueDate = typeof r.dueDate === 'string' ? r.dueDate : null
  const legacyDeadline = typeof r.deadline === 'string' ? r.deadline : null
  const subtasksRaw = Array.isArray(r.subtasks) ? r.subtasks : []
  const name = typeof r.name === 'string' && r.name.trim() ? r.name : 'Untitled'
  // No persist bump: pre-order payloads fall back to their creation index,
  // so legacy lists keep insertion order under Manual sort.
  const order = Math.max(0, Math.floor(toFiniteNumber(r.order, fallbackIndex)))
  return {
    id,
    name,
    description: typeof r.description === 'string' ? r.description : '',
    // v7: the old 'general' default means "no category".
    category: typeof r.category === 'string' && r.category !== 'general' ? r.category.trim() : '',
    difficulty: clampDifficulty(r.difficulty),
    estimatedTime: clampInt(r.estimatedTime, 0, 10080, 30),
    dueDate: dueDate ?? legacyDeadline,
    reminder: typeof r.reminder === 'string' ? r.reminder : null,
    repeatType: r.repeatType === 'daily' || r.repeatType === 'weekly' || r.repeatType === 'monthly' || r.repeatType === 'every_x_days' ? r.repeatType : 'none',
    repeatInterval: clampInt(r.repeatInterval, 0, 3650, 0),
    // v24 (none before).
    ...(r.repeatType === 'weekly' && cleanRepeatDays('weekly', r.repeatDays) ? { repeatDays: cleanRepeatDays('weekly', r.repeatDays) } : {}),
    subtasks: subtasksRaw
      .map((s) => {
        const sr = asRecord(s)
        return {
          id: typeof sr.id === 'string' && sr.id ? sr.id : makeTaskId(),
          name: typeof sr.name === 'string' ? sr.name : '',
          isCompleted: sr.isCompleted === true,
          // v26 (none before).
          ...cleanStepDetails(sr),
        }
      })
      .filter((s) => s.name.trim() !== '' || s.isCompleted),
    isCompleted: r.isCompleted === true,
    completedAt: typeof r.completedAt === 'string' ? r.completedAt : null,
    streakCount: clampInt(r.streakCount, 0, 100000, 0),
    lastStreakDay: sanitizeDayKey(r.lastStreakDay),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    order,
    externalId: sanitizeExternalId(r.externalId),
    // v15: a monthly task's own day (none before).
    monthDay: typeof r.monthDay === 'number' && r.monthDay >= 1 && r.monthDay <= 31 ? Math.floor(r.monthDay) : null,
    // v9: time tracking (none before).
    trackedSeconds: clampInt(r.trackedSeconds, 0, 10_000_000, 0),
    timerStartedAt: typeof r.timerStartedAt === 'string' && Number.isFinite(Date.parse(r.timerStartedAt)) ? r.timerStartedAt : null,
    // v20: a repeating task's time until then can't be split, so this round starts at 0.
    earlierSeconds: clampInt(r.earlierSeconds, 0, 10_000_000, r.repeatType && r.repeatType !== 'none' ? clampInt(r.trackedSeconds, 0, 10_000_000, 0) : 0),
    // v21 (none before).
    ...earlierGrowth(r.grownEarlier),
    // v23: set aside (none before).
    ...(r.paused === true && r.isCompleted !== true ? { paused: true } : {}),
    // v17: "Study with" links (none before).
    links: sanitizeStudyLinks(r.links),
    // v18: the board's Growing column (none before).
    doing: r.doing === true && r.isCompleted !== true,
    // v19: its board (none before).
    boardId: typeof r.boardId === 'string' ? r.boardId : '',
  }
}

function makeTaskId(): string {
  try {
    const c = (globalThis as unknown as { crypto?: { randomUUID?: () => string } }).crypto
    if (c?.randomUUID) return c.randomUUID()
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffffff).toString(36)}`
}

/**
 * Next streak value if this task were completed on `todayKey` (pure, for
 * previews). Days are LOCAL. The streak continues when this completion is
 * no later than one repeat step after the last one (1 day for daily and
 * non-repeating tasks, 7 for weekly, X for every-X-days, 31 for monthly).
 */
export function previewNextStreak(
  t: Pick<Task, 'streakCount' | 'lastStreakDay' | 'completedAt'> & Partial<Pick<Task, 'repeatType' | 'repeatInterval' | 'repeatDays' | 'dueDate' | 'reminder'>>,
  todayKey: string,
): number {
  const lastKey = t.lastStreakDay ?? dayKeyOf(t.completedAt)
  if (lastKey === todayKey) return t.streakCount
  const step = repeatStepDays({ ...t, repeatType: t.repeatType ?? 'none', repeatInterval: t.repeatInterval ?? 0 })
  if (lastKey !== null && dayDiff(lastKey, todayKey) <= step) return t.streakCount + 1
  return 1
}

/** A task on a board that is gone is on none. */
function onKnownBoards(tasks: Task[], boards: readonly Board[]): Task[] {
  const known = new Set(boards.map((b) => b.id))
  return tasks.map((t) => (t.boardId === '' || known.has(t.boardId) ? t : { ...t, boardId: '' }))
}

function categoriesOnKnownBoards(categories: CategoryEntry[], boards: readonly Board[]): CategoryEntry[] {
  const known = new Set(boards.map((b) => b.id))
  return categories.map((c) => (c.boardId === '' || known.has(c.boardId) ? c : { ...c, boardId: '' }))
}

/** A task on no board, in a category that belongs to one, goes there. */
const onCategoryBoard = (t: Task, categories: readonly CategoryEntry[]): Task => (t.boardId === '' && t.category !== '' ? { ...t, boardId: boardOfCategory(categories, t.category) } : t)

/** The saved tasks, repaired; entries that are not objects are dropped. */
function readSaved(persisted: unknown): Pick<TaskStore, 'tasks' | 'categoryLinks' | 'boards' | 'categories' | 'bank'> {
  const r = asRecord(persisted)
  const boards = sanitizeBoards(r.boards)
  const tasks = onKnownBoards(asRecords(r.tasks).map(sanitizeTask), boards)
  // v25: before it, the finished tasks still in the list begin the bank.
  const bank = Array.isArray(r.bank) ? sanitizeBank(r.bank) : tasks.filter((t) => t.isCompleted).reduce<BankEntry[]>((all, t) => putInBank(all, bankEntryOf(t)), [])
  return { tasks, bank, boards, categories: categoriesOnKnownBoards(sanitizeCategories(r.categories), boards), categoryLinks: sanitizeCategoryLinks(r.categoryLinks) }
}

interface TaskStore {
  tasks: Task[]
  /** v19: the user's boards, in their order. */
  boards: Board[]
  /** Returns the new board's id, or null (no name, or too many). */
  addBoard: (name: string) => string | null
  renameBoard: (id: string, name: string) => void
  /** The board goes; its tasks stay, on no board. */
  removeBoard: (id: string) => void
  /** Undo of removeBoard. */
  restoreBoard: (board: Board, index: number, taskIds: readonly string[], categoryNames?: readonly string[]) => void
  /** Swap a board with its neighbour (`by` -1 or 1). */
  moveBoard: (id: string, by: -1 | 1) => void
  /** v20: categories the user made or ordered; they stay without tasks. Others come from the tasks. */
  categories: CategoryEntry[]
  /** Returns the category's name (an existing one keeps its spelling), or null (no name, or too many). */
  addCategory: (name: string, boardId?: string) => string | null
  /** Rename everywhere: tasks, shared links and the list. An existing name joins the two. Returns the new name. */
  renameCategory: (from: string, to: string) => string | null
  /** The category goes, with its shared links; its tasks stay, without one. */
  removeCategory: (name: string) => void
  /** Put a category's column beside another one's, or above or below it. */
  moveCategory: (name: string, side: CategorySide, other: string) => void
  /** Move a category and its tasks to a board ('' = none): the tasks of board `from`, or all of them for ''. */
  sendCategory: (name: string, from: string, to: string) => void
  /** Undo of a rename, removal or move: the lists as they were, and these tasks' places. */
  restoreCategories: (before: Pick<TaskStore, 'categories' | 'categoryLinks' | 'bank'>, places: ReadonlyMap<string, Pick<Task, 'category' | 'boardId'>>) => void
  /** v25: details of finished tasks, once per name (see domain/task-bank). */
  bank: BankEntry[]
  /** Add or replace an entry. */
  bankTask: (entry: BankEntry) => void
  /** Drop an entry (its task turned out not to be done). */
  unbankTask: (name: string) => void
  /** v17: "Study with" links shared by all tasks of a category. */
  categoryLinks: CategoryLinks
  setTaskLinks: (id: string, links: readonly StudyLink[]) => void
  setCategoryLinks: (category: string, links: readonly StudyLink[]) => void
  /** Board: started (Growing) or not. Active tasks only. */
  setDoing: (id: string, doing: boolean) => void
  /** Set an open task aside (inactive), or make it active again. */
  setPaused: (id: string, paused: boolean, nowMs?: number) => void
  /** A finished task as a new, fresh round right now. */
  startRound: (id: string) => void
  addTask: (task: NewTaskInput) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  /** Start this task's timer; any other running timer stops first. */
  startTimer: (id: string, nowMs?: number) => void
  /** Stop a running timer, adding the elapsed time. */
  stopTimer: (id: string, nowMs?: number) => void
  /** Undo: put tasks back as they were (same ids; an existing id is replaced). */
  restoreTasks: (tasks: readonly Task[]) => void
  /**
   * Remove all completed tasks (of one board, if given), except repeating ones:
   * those wait for their next round. Fruits stay (the garden remembers) —
   * fruitStore is never touched here; growth is monotonic anyway.
   */
  clearCompleted: (boardId?: string) => void
  updateTask: (id: string, updates: TaskUpdate) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  /** A season ends: what the finished steps of open tasks gave stays with it. */
  settleSteps: () => void
  /** Add steps to an open task; its estimate covers at least theirs. */
  addSteps: (id: string, steps: readonly Subtask[]) => void
  /**
   * Move an active task to `toIndex` in manual order (0-based among active
   * tasks, clamped). Completed tasks are untouched. Active orders are
   * renormalized dense (0..n-1) so the field never drifts.
   */
  moveTask: (id: string, toIndex: number) => void
  /**
   * Bring back completed repeating tasks whose next occurrence has arrived
   * (see nextRecurrence): active again, due date and reminder moved to it.
   */
  checkRepeatingTasks: (nowMs?: number) => void
  /**
   * Apply a planTaskImport result in ONE set() (one persist write). Adds
   * append to manual order in plan order; updates go through the same
   * cleaning as updateTask. Never writes completion, order or externalId of
   * existing tasks, and touches no other store. Stale entries (task gone or
   * completed since planning) are skipped.
   */
  importTasks: (plan: Pick<ImportPlan, 'toAdd' | 'toUpdate'>) => { added: number; updated: number }
}

// Completion state is owned by toggleTask and manual position by moveTask;
// updates through updateTask must not be able to forge either.
const COMPLETION_FIELDS = ['isCompleted', 'completedAt', 'streakCount', 'lastStreakDay'] as const

function maxOrderOf(tasks: Task[]): number {
  return tasks.reduce(
    (m, t) => (typeof t.order === 'number' && Number.isFinite(t.order) ? Math.max(m, Math.floor(t.order)) : m),
    -1,
  )
}

/** The task with its running timer stopped and the time added (capped at a day per run). */
function stopped(t: Task, nowMs: number): Task {
  const started = t.timerStartedAt ? Date.parse(t.timerStartedAt) : NaN
  const seconds = Number.isFinite(started) ? Math.min(86_400, Math.max(0, Math.round((nowMs - started) / 1000))) : 0
  return { ...t, trackedSeconds: t.trackedSeconds + seconds, timerStartedAt: null }
}

/** A fresh active task from addTask input (shared by addTask and importTasks). */
function buildNewTask(task: NewTaskInput, order: number): Task {
  const cleanSubtasks = (task.subtasks ?? [])
    .map((s) => ({
      id: typeof s.id === 'string' && s.id ? s.id : makeTaskId(),
      name: typeof s.name === 'string' ? s.name : '',
      isCompleted: false,
      ...cleanStepDetails(s),
    }))
    .filter((s) => s.name.trim() !== '')
  const name = typeof task.name === 'string' && task.name.trim() ? task.name : 'Untitled'
  return onRepeatDays(null, {
    ...task,
    repeatDays: cleanRepeatDays(task.repeatType, task.repeatDays),
    name,
    difficulty: clampDifficulty(task.difficulty),
    estimatedTime: clampInt(task.estimatedTime, 0, 10080, 30),
    repeatInterval: clampInt(task.repeatInterval, 0, 3650, 0),
    id: makeTaskId(),
    createdAt: new Date().toISOString(),
    completedAt: null,
    isCompleted: false,
    streakCount: 0,
    lastStreakDay: null,
    order,
    externalId: sanitizeExternalId(task.externalId),
    subtasks: cleanSubtasks,
    trackedSeconds: 0,
    timerStartedAt: null,
    earlierSeconds: 0,
    monthDay: null,
    links: [],
    doing: false,
    boardId: typeof task.boardId === 'string' ? task.boardId : '',
  })
}

/** updateTask's cleaning: strip identity/completion/order, clamp numbers. */
function cleanUpdate(updates: TaskUpdate): Partial<Task> {
  const { ...safeUpdates } = updates as Record<string, unknown>
  for (const field of COMPLETION_FIELDS) delete safeUpdates[field]
  // Manual position flows only through moveTask; the import key only
  // through addTask/importTasks.
  delete safeUpdates.id
  delete safeUpdates.createdAt
  delete safeUpdates.order
  delete safeUpdates.externalId
  delete (safeUpdates as Partial<Task>).trackedSeconds
  delete (safeUpdates as Partial<Task>).timerStartedAt
  delete (safeUpdates as Partial<Task>).earlierSeconds
  delete (safeUpdates as Partial<Task>).grownEarlier
  delete (safeUpdates as Partial<Task>).monthDay
  delete (safeUpdates as Partial<Task>).links
  delete (safeUpdates as Partial<Task>).doing
  delete (safeUpdates as Partial<Task>).paused
  if (safeUpdates.difficulty !== undefined) {
    safeUpdates.difficulty = clampDifficulty(safeUpdates.difficulty)
  }
  if (safeUpdates.estimatedTime !== undefined) {
    safeUpdates.estimatedTime = clampInt(safeUpdates.estimatedTime, 0, 10080, 30)
  }
  if (safeUpdates.repeatInterval !== undefined) {
    safeUpdates.repeatInterval = clampInt(safeUpdates.repeatInterval, 0, 3650, 0)
  }
  return safeUpdates as Partial<Task>
}

/** The day a repeat counts from (see nextRecurrence). */
const anchorDay = (t: Task) => dayKeyOf(t.dueDate) ?? dayKeyOf(t.reminder)

/** Apply cleaned changes; a new date or repeat forgets the old month day. */
function withChanges(t: Task, updates: Partial<Task>): Task {
  const merged = { ...t, ...updates }
  const next = onRepeatDays(t, { ...merged, repeatDays: cleanRepeatDays(merged.repeatType, merged.repeatDays) })
  return next.repeatType === t.repeatType && anchorDay(next) === anchorDay(t) ? next : { ...next, monthDay: null }
}

export const useTaskStore = create<TaskStore>()(
  persist(
    (set, get) => ({
      tasks: [],
      categoryLinks: {},
      boards: [],
      categories: [],
      bank: [],

      bankTask: (entry) => set((state) => ({ bank: putInBank(state.bank, entry) })),
      unbankTask: (name) => set((state) => ({ bank: state.bank.filter((e) => bankKey(e.name) !== bankKey(name)) })),

      moveBoard: (id, by) => {
        const boards = [...get().boards]
        const from = boards.findIndex((b) => b.id === id)
        const to = from + by
        if (from === -1 || to < 0 || to >= boards.length) return
        ;[boards[from], boards[to]] = [boards[to], boards[from]]
        set({ boards })
      },

      addCategory: (raw, boardId = '') => {
        const typed = cleanCategoryName(raw)
        if (!typed) return null
        const stacks = categoryStacks(get().tasks, get().categories)
        const known = stacks.flat().find((c) => categoryKey(c.name) === categoryKey(typed))
        if (!known && stacks.flat().length >= MAX_CATEGORIES) return null
        // A known one keeps its place and spelling.
        const next = known ? stacks.map((stack) => stack.map((c) => (c === known && boardId ? { ...c, boardId } : c))) : [...stacks, [{ name: typed, under: false, boardId }]]
        set({ categories: entriesOf(next) })
        return known?.name ?? typed
      },

      renameCategory: (from, raw) => {
        const { tasks, categories, categoryLinks, bank } = get()
        const typed = cleanCategoryName(raw)
        const key = categoryKey(from)
        if (!typed || !key) return null
        const stacks = categoryStacks(tasks, categories)
        const joined = stacks.flat().find((c) => categoryKey(c.name) !== key && categoryKey(c.name) === categoryKey(typed))
        const name = joined?.name ?? typed
        const { [key]: moved = [], ...links } = categoryLinks
        set({
          // In its old place; joining another one, that one's place wins.
          categories: entriesOf(stacks.map((stack) => stack.flatMap((c) => (categoryKey(c.name) !== key ? [c] : joined ? [] : [{ ...c, name }])))),
          categoryLinks: sanitizeCategoryLinks({ ...links, [categoryKey(name)]: [...linksOfCategory(links, name), ...moved] }),
          tasks: tasks.map((t) => (categoryKey(t.category) === key ? { ...t, category: name } : t)),
          bank: bank.map((e) => (categoryKey(e.category) === key ? { ...e, category: name } : e)),
        })
        return name
      },

      removeCategory: (gone) => {
        const key = categoryKey(gone)
        if (!key) return
        set((state) => {
          const { [key]: _links, ...categoryLinks } = state.categoryLinks
          return {
            // By column, so the ones under it don't slide to the column before.
            categories: entriesOf(categoryStacks(state.tasks, state.categories).map((stack) => stack.filter((c) => categoryKey(c.name) !== key))),
            categoryLinks,
            tasks: state.tasks.map((t) => (categoryKey(t.category) === key ? { ...t, category: '' } : t)),
            bank: state.bank.map((e) => (categoryKey(e.category) === key ? { ...e, category: '' } : e)),
          }
        })
      },

      moveCategory: (name, side, other) => {
        set((state) => ({ categories: entriesOf(placeCategory(categoryStacks(state.tasks, state.categories), name, side, other)) }))
      },

      sendCategory: (name, from, to) => {
        const { tasks, categories, boards } = get()
        const key = categoryKey(name)
        if (!key || (to !== '' && !boards.some((b) => b.id === to))) return
        set({
          categories: entriesOf(categoryStacks(tasks, categories).map((stack) => stack.map((c) => (categoryKey(c.name) === key ? { ...c, boardId: to } : c)))),
          tasks: tasks.map((t) => (categoryKey(t.category) === key && (from === '' || t.boardId === from) ? { ...t, boardId: to } : t)),
        })
      },

      restoreCategories: ({ categories, categoryLinks, bank }, places) => {
        set((state) => ({ categories, categoryLinks, bank, tasks: state.tasks.map((t) => (places.has(t.id) ? { ...t, ...places.get(t.id) } : t)) }))
      },

      addBoard: (raw) => {
        const name = cleanBoardName(raw)
        if (!name || get().boards.length >= MAX_BOARDS) return null
        const id = makeTaskId()
        set((state) => ({ boards: [...state.boards, { id, name }] }))
        return id
      },

      renameBoard: (id, raw) => {
        const name = cleanBoardName(raw)
        if (name) set((state) => ({ boards: state.boards.map((b) => (b.id === id ? { ...b, name } : b)) }))
      },

      removeBoard: (id) => {
        set((state) => {
          const boards = state.boards.filter((b) => b.id !== id)
          return { boards, tasks: onKnownBoards(state.tasks, boards), categories: categoriesOnKnownBoards(state.categories, boards) }
        })
      },

      restoreBoard: (board, index, taskIds, categoryNames = []) => {
        const ids = new Set(taskIds)
        const names = new Set(categoryNames)
        set((state) => ({
          categories: state.categories.map((c) => (names.has(c.name) && c.boardId === '' ? { ...c, boardId: board.id } : c)),
          boards: state.boards.some((b) => b.id === board.id) ? state.boards : state.boards.toSpliced(index, 0, board),
          tasks: state.tasks.map((t) => (ids.has(t.id) && t.boardId === '' ? { ...t, boardId: board.id } : t)),
        }))
      },

      setTaskLinks: (id, links) => {
        const clean = sanitizeStudyLinks(links)
        set((state) => ({ tasks: state.tasks.map((t) => (t.id === id ? { ...t, links: clean } : t)) }))
      },

      setCategoryLinks: (category, links) => {
        set((state) => ({ categoryLinks: sanitizeCategoryLinks({ ...state.categoryLinks, [categoryKey(category)]: links }) }))
      },

      setDoing: (id, doing) => {
        set((state) => ({ tasks: state.tasks.map((t) => (t.id === id && !t.isCompleted ? { ...t, doing } : t)) }))
      },

      setPaused: (id, paused, nowMs = Date.now()) => {
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id || t.isCompleted || paused === (t.paused === true)) return t
            return paused ? { ...(t.timerStartedAt ? stopped(t, nowMs) : t), paused: true, doing: false } : resumed(t, nowMs)
          }),
        }))
      },

      startRound: (id) => {
        set((state) => ({ tasks: state.tasks.map((t) => (t.id === id && t.isCompleted ? newRound(t, nextRecurrence(t)) : t)) }))
      },

      addTask: (task) => {
        // Append at the end of manual order (max + 1 survives deletes).
        set((state) => ({ tasks: [...state.tasks, ...onKnownBoards([onCategoryBoard(buildNewTask(task, maxOrderOf(state.tasks) + 1), state.categories)], state.boards)] }))
      },

      toggleTask: (id) => {
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id) return t
            const now = new Date().toISOString()
            if (t.isCompleted) {
              // Un-completing preserves the streak; lastStreakDay stays so a
              // same-day re-complete cannot inflate it again.
              return { ...t, isCompleted: false, completedAt: null }
            }
            const todayKey = localDayKey(new Date())
            const streakCount = previewNextStreak(t, todayKey)
            return { ...t, isCompleted: true, doing: false, paused: undefined, completedAt: now, streakCount, lastStreakDay: todayKey }
          }),
        }))
      },

      removeTask: (id) => {
        set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) }))
      },

      startTimer: (id, nowMs = Date.now()) => {
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id === id) return t.isCompleted || t.timerStartedAt ? t : { ...t, timerStartedAt: new Date(nowMs).toISOString() }
            return t.timerStartedAt ? stopped(t, nowMs) : t
          }),
        }))
      },

      stopTimer: (id, nowMs = Date.now()) => {
        set((state) => ({ tasks: state.tasks.map((t) => (t.id === id && t.timerStartedAt ? stopped(t, nowMs) : t)) }))
      },

      restoreTasks: (back) => {
        const clean = back.map((t, i) => sanitizeTask(t, i))
        const byId = new Map(clean.map((t) => [t.id, t]))
        set((state) => {
          const kept = state.tasks.map((t) => byId.get(t.id) ?? t)
          const present = new Set(state.tasks.map((t) => t.id))
          return { tasks: onKnownBoards([...kept, ...clean.filter((t) => !present.has(t.id))], state.boards) }
        })
      },

      clearCompleted: (boardId) => {
        set((state) => ({ tasks: state.tasks.filter((t) => !t.isCompleted || isWaiting(t) || (boardId !== undefined && t.boardId !== boardId)) }))
      },

      updateTask: (id, updates) => {
        const safeUpdates = cleanUpdate(updates)
        set((state) => ({
          tasks: onKnownBoards(state.tasks.map((t) => {
            if (t.id !== id) return t
            const next = withChanges(t, safeUpdates)
            return categoryKey(next.category) === categoryKey(t.category) ? next : onCategoryBoard(next, state.categories)
          }), state.boards),
        }))
      },

      toggleSubtask: (taskId, subtaskId) => {
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== taskId) return t
            return {
              ...t,
              subtasks: (t.subtasks ?? []).map((s) =>
                s.id === subtaskId ? { ...s, isCompleted: !s.isCompleted } : s,
              ),
            }
          }),
        }))
      },

      addSteps: (id, steps) => {
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id || t.isCompleted) return t
            const subtasks = [...t.subtasks, ...steps]
            return { ...t, subtasks, estimatedTime: estimateForSteps(t.estimatedTime, subtasks) }
          }),
        }))
      },

      settleSteps: () => {
        set((state) => ({ tasks: state.tasks.map((t) => (stepGrowth(t) > 0 ? { ...t, grownEarlier: (t.grownEarlier ?? 0) + stepGrowth(t) } : t)) }))
      },

      moveTask: (id, toIndex) => {
        const ordered = get()
          .tasks.filter(isActive)
          .sort((a, b) => {
            const oa = typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER
            const ob = typeof b.order === 'number' && Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER
            if (oa !== ob) return oa - ob
            return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
          })
        const from = ordered.findIndex((t) => t.id === id)
        // Unknown id or completed task: manual order is active-only, no-op.
        if (from === -1) return
        const seq = [...ordered]
        const [moved] = seq.splice(from, 1)
        const clamped = Math.max(0, Math.min(Math.floor(toIndex) || 0, seq.length))
        seq.splice(clamped, 0, moved)
        const orderOf = new Map(seq.map((t, i) => [t.id, i] as const))
        set((state) => ({
          tasks: state.tasks.map((t) => (orderOf.has(t.id) ? { ...t, order: orderOf.get(t.id)! } : t)),
        }))
      },

      importTasks: (plan) => {
        let added = 0
        let updated = 0
        set((state) => {
          const updates = new Map(plan.toUpdate.map((u) => [u.id, u] as const))
          const tasks = state.tasks.map((t) => {
            const u = updates.get(t.id)
            // Stale plan guard: the task was completed (or re-keyed) since planning.
            if (!u || t.isCompleted || t.externalId !== u.externalId) return t
            const { subtasks: plannedSubs, ...rest } = u.changes
            const next = withChanges(t, cleanUpdate(rest))
            if (plannedSubs) {
              const current = new Map((t.subtasks ?? []).map((s) => [s.id, s] as const))
              next.subtasks = plannedSubs
                .filter((s) => typeof s.name === 'string' && s.name.trim() !== '')
                .map((s) => {
                  const keep = s.id ? current.get(s.id) : undefined
                  // Only a subtask that still exists keeps its id and tick.
                  return keep
                    ? { ...cleanStepDetails(s), id: keep.id, name: s.name.trim(), isCompleted: keep.isCompleted }
                    : { ...cleanStepDetails(s), id: makeTaskId(), name: s.name.trim(), isCompleted: false }
                })
            }
            updated++
            return next
          })
          let order = maxOrderOf(tasks)
          const taken = new Set(tasks.map((t) => t.externalId).filter((x): x is string => x !== null))
          for (const input of plan.toAdd) {
            const key = sanitizeExternalId(input.externalId)
            // Never create a second task for an id that is already present.
            if (key !== null && taken.has(key)) continue
            if (key !== null) taken.add(key)
            tasks.push(onCategoryBoard(buildNewTask(input as NewTaskInput, ++order), state.categories))
            added++
          }
          // A board deleted since planning: no board, never one that isn't there.
          return added + updated > 0 ? { tasks: onKnownBoards(tasks, state.boards) } : state
        })
        return { added, updated }
      },

      checkRepeatingTasks: (nowMs = Date.now()) => {
        const today = localDayKey(nowMs)
        let changed = false
        const tasks = get().tasks.map((t) => {
          const next = nextRecurrence(t)
          if (!next || next.day > today) return t
          changed = true
          return newRound(t, next)
        })
        if (changed) set({ tasks })
      },
    }),
    {
      name: 'task-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ tasks: s.tasks, categoryLinks: s.categoryLinks, boards: s.boards, categories: s.categories, bank: s.bank }),
      migrate: (persisted, version) => {
        // Newer backup into older app: refuse instead of parsing unknowns.
        if (isNewerPersistedVersion(version)) return { tasks: [], categoryLinks: {}, boards: [], categories: [], bank: [] } as unknown as TaskStore
        return readSaved(persisted) as unknown as TaskStore
      },
      // Every load is repaired, not only old saves: a damaged one (or an
      // edited backup) must not crash the app.
      merge: (persisted, current) => (persisted === undefined ? current : { ...current, ...readSaved(persisted) }),
    },
  ),
)
