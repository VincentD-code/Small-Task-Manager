import type { Task } from '../types'

/** Web reminders fire only while the tab is open (foreground poller). */
export const REMINDER_POLL_MS = 60_000
/** Stale reminders older than this never fire on load (no schema change). */
export const REMINDER_STALE_MS = 24 * 60 * 60 * 1000

function toMs(iso: string | null): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : t
}

/** True when an uncompleted task is past its due date. */
export function isOverdue(task: Pick<Task, 'dueDate' | 'isCompleted'>, nowMs = Date.now()): boolean {
  if (task.isCompleted) return false
  const due = toMs(task.dueDate)
  return due !== null && due < nowMs
}

/** Short due label: "Due Mar 4" / "Overdue" / null when no due date. */
export function dueLabel(task: Pick<Task, 'dueDate' | 'isCompleted'>, nowMs = Date.now()): string | null {
  const due = toMs(task.dueDate)
  if (due === null) return null
  if (!task.isCompleted && due < nowMs) return 'Overdue'
  return `Due ${new Date(due).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

/** Sort active tasks: dated first (soonest first), undated by creation. */
export function sortByDue<T extends Pick<Task, 'dueDate' | 'createdAt'>>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    const da = toMs(a.dueDate)
    const db = toMs(b.dueDate)
    if (da !== null && db !== null) return da - db
    if (da !== null) return -1
    if (db !== null) return 1
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
  })
}

/**
 * Tasks whose reminder time has passed and haven't fired this session.
 * Pure: the caller tracks fired ids (in-memory Set — no schema change).
 */
export function pendingReminders<T extends Pick<Task, 'id' | 'reminder' | 'isCompleted'>>(
  tasks: T[],
  nowMs: number,
  fired: ReadonlySet<string>,
): T[] {
  return tasks.filter((t) => {
    if (t.isCompleted || fired.has(t.id)) return false
    const at = toMs(t.reminder)
    return at !== null && at <= nowMs && nowMs - at <= REMINDER_STALE_MS
  })
}
