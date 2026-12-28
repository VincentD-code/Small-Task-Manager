/**
 * Planning views (review I-T5, I-T6): what is on today and this week, with
 * time totals from estimates, and moving overdue work in one go. Pure.
 */
import type { Task } from './types'
import { isActive } from './task-dates'
import { addDays, dayDiff, dayKeyOf, dayKeyToDate, localDayKey } from './dates'
import { minutesOfSteps, moveOverdueSteps } from './steps'

export interface PlanBucket {
  tasks: number
  /** Sum of the time still planned, minutes. */
  minutes: number
  /** Tasks whose time is unknown. */
  unestimated: number
}

export interface Plan {
  /** Overdue + due today. */
  today: PlanBucket
  /** Overdue + due in the next 7 days (today included). */
  week: PlanBucket
  overdue: number
}

const empty = (): PlanBucket => ({ tasks: 0, minutes: 0, unestimated: 0 })

type PlannedTask = Pick<Task, 'dueDate' | 'estimatedTime' | 'isCompleted' | 'paused'> & Partial<Pick<Task, 'subtasks'>>

/** The task's work by day: its dated open steps on theirs, the rest on its own due day. `minutes` null = unknown. */
function workByDay(t: PlannedTask): { day: string; minutes: number | null }[] {
  const steps = t.subtasks ?? []
  const parts: { day: string; minutes: number | null }[] = steps.flatMap((s) => (s.dueDay && !s.isCompleted ? [{ day: s.dueDay, minutes: s.estimatedTime ?? null }] : []))
  const own = dayKeyOf(t.dueDate)
  const estimate = Math.max(0, Math.floor(t.estimatedTime) || 0)
  const elsewhere = minutesOfSteps(steps.filter((s) => s.dueDay || s.isCompleted))
  if (own) parts.push({ day: own, minutes: estimate === 0 ? null : Math.max(0, estimate - elsewhere) })
  return parts
}

/** Count the task once, with the time of these parts. */
function add(b: PlanBucket, parts: readonly { minutes: number | null }[]): void {
  if (parts.length === 0) return
  const minutes = parts.reduce((sum, p) => sum + (p.minutes ?? 0), 0)
  b.tasks++
  b.minutes += minutes
  if (minutes === 0 && parts.some((p) => p.minutes === null)) b.unestimated++
}

export function planOf(tasks: readonly PlannedTask[], nowMs = Date.now()): Plan {
  const today = localDayKey(new Date(nowMs))
  const weekEnd = addDays(today, 6)
  const plan: Plan = { today: empty(), week: empty(), overdue: 0 }
  for (const t of tasks) {
    if (!isActive(t)) continue
    const parts = workByDay(t)
    if (parts.some((p) => p.day < today)) plan.overdue++
    add(plan.today, parts.filter((p) => p.day <= today))
    add(plan.week, parts.filter((p) => p.day <= weekEnd))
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

export interface Rescheduled {
  id: string
  dueDate: string | null
  reminder: string | null
  /** Only when steps moved. */
  subtasks?: Task['subtasks']
}

/**
 * Move every active overdue task, and overdue steps, to `targetDay`: the due
 * date becomes that day (local midnight) and a reminder moves by the same
 * number of days, keeping its time of day.
 */
export function rescheduleOverdue(tasks: readonly Task[], targetDay: string, nowMs = Date.now()): Rescheduled[] {
  const today = localDayKey(new Date(nowMs))
  const out: Rescheduled[] = []
  for (const t of tasks) {
    if (!isActive(t)) continue
    const key = dayKeyOf(t.dueDate)
    const late = key !== null && key < today
    const steps = moveOverdueSteps(t.subtasks, targetDay, nowMs)
    if (!late && steps === t.subtasks) continue
    let reminder = t.reminder
    if (late && reminder) {
      const r = new Date(reminder)
      if (!Number.isNaN(r.getTime())) {
        r.setDate(r.getDate() + dayDiff(key, targetDay))
        reminder = r.toISOString()
      }
    }
    out.push({ id: t.id, dueDate: late ? dayKeyToDate(targetDay).toISOString() : t.dueDate, reminder, ...(steps === t.subtasks ? {} : { subtasks: [...steps] }) })
  }
  return out
}
