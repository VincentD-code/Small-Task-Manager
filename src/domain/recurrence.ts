import type { RepeatType, Task } from './types'
import { addDays, addMonths, dayDiff, dayKeyOf, dayKeyToDate, isMonthEnd, localDayKey } from './dates'

/** Days between occurrences, for streaks: how late can the next one be. */
export function repeatStepDays(t: Pick<Task, 'repeatType' | 'repeatInterval'>): number {
  switch (t.repeatType) {
    case 'daily':
      return 1
    case 'weekly':
      return 7
    case 'monthly':
      return 31
    case 'every_x_days':
      return Math.max(1, Math.floor(t.repeatInterval) || 1)
    default:
      return 1
  }
}

/**
 * The day of the month a monthly task belongs on. A task for the 31st sits
 * on the 28th in February; `monthDay` remembers the 31. It counts only while
 * the task still sits on a month's last day, where clamping put it.
 */
function monthlyDay(anchor: string, monthDay: number | null | undefined): number {
  const own = dayKeyToDate(anchor).getDate()
  return monthDay && monthDay > own && isMonthEnd(anchor) ? monthDay : own
}

/** The k-th occurrence after `anchor` (k ≥ 1). */
function occurrence(anchor: string, type: RepeatType, interval: number, k: number, monthDay: number): string {
  if (type === 'monthly') return addMonths(anchor, k, monthDay)
  const step = type === 'weekly' ? 7 : type === 'every_x_days' ? Math.max(1, Math.floor(interval) || 1) : 1
  return addDays(anchor, step * k)
}

/** Hard cap on stepping (a 1-day repeat left 10 years: 3650 steps). */
const MAX_STEPS = 5000

export interface Recurrence {
  /** Local day the task comes back (becomes active again). */
  day: string
  /** New due date (local midnight ISO), or null when the task had none. */
  dueDate: string | null
  /** Reminder moved by the same number of days, time of day kept; or null. */
  reminder: string | null
  /** Monthly tasks: the day of the month to come back to; null otherwise. */
  monthDay: number | null
}

/**
 * When a completed repeating task comes back, and with which dates.
 *
 * The schedule is anchored on the due date (else the reminder's day, else
 * the completion day). The next occurrence is the first one strictly after
 * the day it was completed, so finishing late doesn't leave it overdue, and
 * finishing early doesn't make it come back before its next slot.
 * Returns null for non-repeating, uncompleted or unreadable tasks.
 */
export function nextRecurrence(
  t: Pick<Task, 'repeatType' | 'repeatInterval' | 'isCompleted' | 'completedAt' | 'dueDate' | 'reminder'> & Partial<Pick<Task, 'monthDay'>>,
): Recurrence | null {
  if (t.repeatType === 'none' || !t.isCompleted) return null
  const doneDay = dayKeyOf(t.completedAt)
  if (!doneDay) return null
  const dueDay = dayKeyOf(t.dueDate)
  const reminderDay = dayKeyOf(t.reminder)
  const anchor = dueDay ?? reminderDay ?? doneDay
  const monthDay = monthlyDay(anchor, t.monthDay)
  let next = anchor
  for (let k = 1; k <= MAX_STEPS; k++) {
    next = occurrence(anchor, t.repeatType, t.repeatInterval, k, monthDay)
    if (next > doneDay) break
  }
  const shift = dayDiff(anchor, next)
  return {
    day: next,
    dueDate: dueDay ? dayKeyToDate(next).toISOString() : null,
    reminder: shiftReminder(t.reminder, shift),
    monthDay: t.repeatType === 'monthly' ? monthDay : null,
  }
}

/** Move an ISO datetime by whole local days, keeping its wall-clock time. */
function shiftReminder(iso: string | null, days: number): string | null {
  if (!iso) return null
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  const d = new Date(t)
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

/** A repeating task that is done and comes back by itself. */
export const isWaiting = (t: Pick<Task, 'repeatType' | 'isCompleted'>): boolean => t.isCompleted && t.repeatType !== 'none'

/** "back tomorrow", "back Mon, Jan 4"; '' for a task that doesn't come back. */
export function returnLabel(t: Parameters<typeof nextRecurrence>[0], nowMs = Date.now()): string {
  const next = nextRecurrence(t)
  if (!next) return ''
  if (dayDiff(localDayKey(nowMs), next.day) === 1) return 'back tomorrow'
  return `back ${dayKeyToDate(next.day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`
}

/** A finished task as a new round: active, its steps to do again and worth growth again. */
export function newRound(t: Task, next: Recurrence | null): Task {
  return {
    ...t,
    isCompleted: false,
    completedAt: null,
    dueDate: next ? (next.dueDate ?? t.dueDate) : null,
    reminder: next ? next.reminder : null,
    monthDay: next ? next.monthDay : null,
    // A one-off task's time is all of this round; a repeating one's adds up.
    trackedSeconds: next ? t.trackedSeconds : 0,
    earlierSeconds: next ? t.trackedSeconds : 0,
    subtasks: t.subtasks.map((s) => ({ ...s, isCompleted: false })),
    grownEarlier: undefined,
  }
}

/** A task that was set aside, active again: a repeating one doesn't come back overdue but on its next day. */
export function resumed(t: Task, nowMs = Date.now()): Task {
  const back = { ...t, paused: undefined }
  const today = localDayKey(nowMs)
  const day = dayKeyOf(t.dueDate) ?? dayKeyOf(t.reminder)
  if (!day || day >= today) return back
  const next = nextRecurrence({ ...t, isCompleted: true, completedAt: dayKeyToDate(addDays(today, -1)).toISOString() })
  return next ? { ...back, dueDate: next.dueDate, reminder: next.reminder, monthDay: next.monthDay } : back
}

/** Human label: "Repeats daily", "Repeats every 3 days"; null for none. */
export function repeatLabel(t: Pick<Task, 'repeatType' | 'repeatInterval'>): string | null {
  switch (t.repeatType) {
    case 'daily':
      return 'Repeats daily'
    case 'weekly':
      return 'Repeats weekly'
    case 'monthly':
      return 'Repeats monthly'
    case 'every_x_days': {
      const n = repeatStepDays(t)
      return n === 1 ? 'Repeats daily' : `Repeats every ${n} days`
    }
    default:
      return null
  }
}
