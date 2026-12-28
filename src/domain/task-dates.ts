import type { Task } from './types'
import { dayKeyToDate, localDayKey as toLocalDayKey } from './dates'
import { nextDueDay } from './steps'

/** To do now: neither finished nor set aside. */
export const isActive = (t: { isCompleted?: boolean; paused?: boolean }): boolean => !t.isCompleted && !t.paused

/** Web reminders fire only while the tab is open (foreground poller). */
export const REMINDER_POLL_MS = 60_000
/** Stale reminders older than this never fire on load (no schema change). */
export const REMINDER_STALE_MS = 24 * 60 * 60 * 1000

function toMs(iso: string | null): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : t
}

/**
 * True when an uncompleted task's due DAY is before today (local). Due dates
 * are stored as local midnight, so a task due today is never overdue on its
 * own day (matches dateGroup's Today bucket).
 */
export function isOverdue(task: Pick<Task, 'dueDate' | 'isCompleted'>, nowMs = Date.now()): boolean {
  if (task.isCompleted) return false
  const due = toMs(task.dueDate)
  return due !== null && toLocalDayKey(new Date(due)) < toLocalDayKey(new Date(nowMs))
}

/** Short due label: "Due Mar 4" / "Due today" / "Overdue" / null when no due date. */
export function dueLabel(task: Pick<Task, 'dueDate' | 'isCompleted'>, nowMs = Date.now()): string | null {
  const due = toMs(task.dueDate)
  if (due === null) return null
  if (isOverdue(task, nowMs)) return 'Overdue'
  if (!task.isCompleted && toLocalDayKey(new Date(due)) === toLocalDayKey(new Date(nowMs))) return 'Due today'
  // A date in another year names the year, so "Dec 21" can't mean two days.
  const sameYear = new Date(due).getFullYear() === new Date(nowMs).getFullYear()
  return `Due ${new Date(due).toLocaleDateString(undefined, sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })}`
}

type Due = Pick<Task, 'dueDate'> & Partial<Pick<Task, 'subtasks'>>

/** Start of the day a task is next due, open steps included. */
function nextDueMs(t: Due): number | null {
  const day = nextDueDay(t)
  return day ? dayKeyToDate(day).getTime() : null
}

/** Sort active tasks: dated first (soonest first, by the task or its next step), undated by creation. */
export function sortByDue<T extends Due & Pick<Task, 'createdAt'>>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    const da = nextDueMs(a)
    const db = nextDueMs(b)
    if (da !== null && db !== null) return da - db
    if (da !== null) return -1
    if (db !== null) return 1
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
  })
}

/** Sort by manual position (order asc, undated/legacy by creation). */
export function sortByManual<T extends Pick<Task, 'order' | 'createdAt'>>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    const oa = typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER
    const ob = typeof b.order === 'number' && Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER
    if (oa !== ob) return oa - ob
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
  })
}

/** Date-group keys for the Due-date view (calendar days, local timezone). */
export type DateGroup = 'overdue' | 'today' | 'upcoming' | 'nodate'

/**
 * Calendar-day group for a task's due date, or its next step's if that is sooner: past days → overdue, same day →
 * today, later → upcoming, none/invalid → nodate. Pure; the caller partitions
 * an already-sorted list so group order never re-sorts rows.
 */
export function dateGroup(task: Due, nowMs = Date.now()): DateGroup {
  const dueKey = nextDueDay(task)
  if (dueKey === null) return 'nodate'
  const todayKey = toLocalDayKey(new Date(nowMs))
  if (dueKey < todayKey) return 'overdue'
  if (dueKey === todayKey) return 'today'
  return 'upcoming'
}

/** Section metadata in render order for the Due-date view. */
export const DATE_GROUPS: { key: DateGroup; title: string; empty: string }[] = [
  { key: 'overdue', title: 'Overdue', empty: 'Nothing overdue — nice.' },
  { key: 'today', title: 'Today', empty: 'Nothing due today.' },
  { key: 'upcoming', title: 'Upcoming', empty: 'Nothing upcoming.' },
  { key: 'nodate', title: 'No date', empty: 'No undated tasks.' },
]

/** One reminder of one task: a moved reminder (repeat, edit) is a new one. */
export function reminderKey(t: Pick<Task, 'id' | 'reminder'>): string {
  return `${t.id}|${t.reminder ?? ''}`
}

/**
 * Tasks whose reminder time has passed and haven't fired this session.
 * Pure: the caller tracks fired `reminderKey`s (in-memory Set — no schema change).
 */
export function pendingReminders<T extends Pick<Task, 'id' | 'reminder' | 'isCompleted' | 'paused'>>(
  tasks: T[],
  nowMs: number,
  fired: ReadonlySet<string>,
): T[] {
  return tasks.filter((t) => {
    if (!isActive(t) || fired.has(reminderKey(t))) return false
    const at = toMs(t.reminder)
    return at !== null && at <= nowMs && nowMs - at <= REMINDER_STALE_MS
  })
}

/** Short estimate label: "45 min", "2 h", "2 h 30 min"; null for 0/invalid. */
export function estimateLabel(minutes: number): string | null {
  const m = Math.floor(minutes)
  if (!Number.isFinite(m) || m <= 0) return null
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest === 0 ? `${h} h` : `${h} h ${rest} min`
}
