/**
 * Planning views (review I-T5, I-T6): what is on today and this week, with
 * time totals from estimates, and moving overdue work in one go. Pure.
 */
import type { Task } from './types'
import { isActive } from './task-dates'
import { addDays, dayDiff, localDayKey } from './dates'

export interface PlanBucket {
  tasks: number
  /** Sum of estimates, minutes. */
  minutes: number
  /** Tasks without an estimate (their time is unknown). */
  unestimated: number
}

export interface Plan {
  /** Overdue + due today. */
  today: PlanBucket
  /** Overdue + due in the next 7 days (today included). */
  week: PlanBucket
  overdue: number
}

function dueKey(t: Pick<Task, 'dueDate'>): string | null {
  if (!t.dueDate) return null
  const d = new Date(t.dueDate)
  return Number.isNaN(d.getTime()) ? null : localDayKey(d)
}

const empty = (): PlanBucket => ({ tasks: 0, minutes: 0, unestimated: 0 })

function add(b: PlanBucket, t: Pick<Task, 'estimatedTime'>): void {
  b.tasks++
  const m = Math.max(0, Math.floor(t.estimatedTime) || 0)
  b.minutes += m
  if (m === 0) b.unestimated++
}

export function planOf(tasks: readonly Pick<Task, 'dueDate' | 'estimatedTime' | 'isCompleted' | 'paused'>[], nowMs = Date.now()): Plan {
  const today = localDayKey(new Date(nowMs))
  const weekEnd = addDays(today, 6)
  const plan: Plan = { today: empty(), week: empty(), overdue: 0 }
  for (const t of tasks) {
    if (!isActive(t)) continue
    const key = dueKey(t)
    if (key === null) continue
    if (key < today) plan.overdue++
    if (key <= today) add(plan.today, t)
    if (key <= weekEnd) add(plan.week, t)
  }
  return plan
}

/** "6 h 30 min planned" / "no estimates". */
export function plannedLabel(b: PlanBucket): string {
  const h = Math.floor(b.minutes / 60)
  const m = b.minutes % 60
  const time = b.minutes === 0 ? null : h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`
  return time ? `${time} planned` : 'no estimates'
}

/**
 * Move every active overdue task to `targetDay`: the due date becomes that
 * day (local midnight) and a reminder moves by the same number of days,
 * keeping its time of day.
 */
export function rescheduleOverdue(
  tasks: readonly Task[],
  targetDay: string,
  nowMs = Date.now(),
): { id: string; dueDate: string; reminder: string | null }[] {
  const today = localDayKey(new Date(nowMs))
  const out: { id: string; dueDate: string; reminder: string | null }[] = []
  for (const t of tasks) {
    const key = dueKey(t)
    if (!isActive(t) || key === null || key >= today) continue
    const shift = dayDiff(key, targetDay)
    const [y, mo, d] = targetDay.split('-').map(Number)
    let reminder = t.reminder
    if (reminder) {
      const r = new Date(reminder)
      if (!Number.isNaN(r.getTime())) {
        r.setDate(r.getDate() + shift)
        reminder = r.toISOString()
      }
    }
    out.push({ id: t.id, dueDate: new Date(y, mo - 1, d).toISOString(), reminder })
  }
  return out
}
