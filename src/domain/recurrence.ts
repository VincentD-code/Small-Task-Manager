import type { RepeatType, Task } from './types'
import { freshSteps } from './steps'
import { addDays, addMonths, dayDiff, dayKeyOf, dayKeyToDate, isMonthEnd, localDayKey } from './dates'

/** Days between occurrences, for streaks: how late can the next one be. */
export function repeatStepDays(t: Pick<Task, 'repeatType' | 'repeatInterval'> & Partial<Pick<Task, 'repeatDays' | 'dueDate' | 'reminder'>>): number {
  switch (t.repeatType) {
    case 'daily':
      return 1
    case 'weekly':
      // Chosen days: the widest gap between two of them.
      if (t.repeatDays?.length) return Math.max(...t.repeatDays.map((d, i, all) => (i + 1 < all.length ? all[i + 1] - d : all[0] + 7 - d)))
      // Any day: Monday of one week, Sunday of the next.
      return t.dueDate === null && t.reminder === null ? 13 : 7
    case 'monthly':
      return 31
    case 'every_x_days':
      return Math.max(1, Math.floor(t.repeatInterval) || 1)
    default:
      return 1
  }
}

const weekdayOf = (day: string) => dayKeyToDate(day).getDay()

/** Weekdays as saved: weekly tasks only, whole numbers 0 to 6, once each, sorted; undefined for none. */
export function cleanRepeatDays(type: RepeatType, raw: unknown): number[] | undefined {
  if (type !== 'weekly' || !Array.isArray(raw)) return undefined
  const days = [...new Set(raw.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
  return days.length > 0 ? days : undefined
}

/** The first of these weekdays from `day` on, that day included. */
export function firstRepeatDay(days: readonly number[], day: string): string {
  return addDays(day, Math.min(...days.map((d) => (d - weekdayOf(day) + 7) % 7)))
}

/**
 * A task with chosen weekdays always has a due date, so its plan, calendar and
 * reminders know the day: the first chosen one from today when it has none,
 * or when the days changed and its date is no longer one of them.
 */
export function onRepeatDays(prev: Task | null, next: Task, nowMs = Date.now()): Task {
  const days = next.repeatDays
  if (!days || next.isCompleted) return next
  const due = dayKeyOf(next.dueDate)
  const daysChanged = String(prev?.repeatDays ?? '') !== String(days)
  // A date the user gives is the first round, whatever its weekday.
  if (due && (!prev || !daysChanged || due !== dayKeyOf(prev.dueDate) || days.includes(weekdayOf(due)))) return next
  const day = firstRepeatDay(days, localDayKey(nowMs))
  const from = due ?? dayKeyOf(next.reminder)
  return { ...next, dueDate: dayKeyToDate(day).toISOString(), reminder: from ? shiftReminder(next.reminder, dayDiff(from, day)) : next.reminder }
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
 * Weekly tasks come back on their chosen weekdays (`repeatDays`); without any,
 * and without a date, they are for once a week on any day, and a new week
 * starts on Monday at 00:00, when Sunday ends.
 * Returns null for non-repeating, uncompleted or unreadable tasks.
 */
export function nextRecurrence(
  t: Pick<Task, 'repeatType' | 'repeatInterval' | 'isCompleted' | 'completedAt' | 'dueDate' | 'reminder'> & Partial<Pick<Task, 'monthDay' | 'repeatDays'>>,
): Recurrence | null {
  if (t.repeatType === 'none' || !t.isCompleted) return null
  const doneDay = dayKeyOf(t.completedAt)
  if (!doneDay) return null
  const dueDay = dayKeyOf(t.dueDate)
  const reminderDay = dayKeyOf(t.reminder)
  const anchor = dueDay ?? reminderDay ?? doneDay
  const monthDay = monthlyDay(anchor, t.monthDay)
  const days = t.repeatType === 'weekly' && t.repeatDays?.length ? t.repeatDays : null
  const anyDay = t.repeatType === 'weekly' && !days && !dueDay && !reminderDay
  let next = anchor
  // Done early counts for the day it was due.
  if (days) next = firstRepeatDay(days, addDays(anchor > doneDay ? anchor : doneDay, 1))
  else if (anyDay) next = firstRepeatDay([1], addDays(doneDay, 1))
  else for (let k = 1; k <= MAX_STEPS; k++) {
    next = occurrence(anchor, t.repeatType, t.repeatInterval, k, monthDay)
    if (next > doneDay) break
  }
  const shift = dayDiff(anchor, next)
  return {
    day: next,
    dueDate: dueDay || days ? dayKeyToDate(next).toISOString() : null,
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

/** Days its dated steps move for the next round: as far as the task does; without a date of its own, by whole weeks if weekly. */
function stepShift(t: Task, day: string): number {
  const anchor = dayKeyOf(t.dueDate) ?? dayKeyOf(t.reminder)
  if (anchor) return dayDiff(anchor, day)
  const days = dayDiff(dayKeyOf(t.completedAt) ?? day, day)
  return t.repeatType === 'weekly' ? Math.ceil(days / 7) * 7 : days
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
    subtasks: freshSteps(t.subtasks, next ? stepShift(t, next.day) : null),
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
  return next ? { ...back, dueDate: next.dueDate, reminder: next.reminder, monthDay: next.monthDay, subtasks: t.subtasks.map((s) => (s.dueDay ? { ...s, dueDay: addDays(s.dueDay, dayDiff(day, next.day)) } : s)) } : back
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** Weekdays in the order the app shows them, Monday first. */
export const WEEK: readonly { id: number; short: string }[] = [1, 2, 3, 4, 5, 6, 0].map((id) => ({ id, short: SHORT_DAYS[id] }))

function daysLabel(days: readonly number[]): string {
  if (days.length === 7) return 'Repeats daily'
  if (String(days) === '1,2,3,4,5') return 'Repeats every weekday'
  return `Repeats every ${WEEK.filter((d) => days.includes(d.id)).map((d) => d.short).join(', ')}`
}

/** Human label: "Repeats daily", "Repeats every 3 days"; null for none. */
export function repeatLabel(t: Pick<Task, 'repeatType' | 'repeatInterval'> & Partial<Pick<Task, 'repeatDays'>>): string | null {
  switch (t.repeatType) {
    case 'daily':
      return 'Repeats daily'
    case 'weekly':
      return t.repeatDays?.length ? daysLabel(t.repeatDays) : 'Repeats weekly'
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
