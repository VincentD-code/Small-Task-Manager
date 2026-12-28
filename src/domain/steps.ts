/**
 * A task's steps (its subtasks). Like a task, a step may have its own day,
 * time and difficulty (schema v26); without them it follows its task. Pure.
 */
import type { Subtask, Task } from './types'
import { addDays, dayKeyOf, isDayKey, localDayKey } from './dates'
import { asRecord, clampDifficulty, clampInt } from './sanitize'

export type StepDetails = Pick<Subtask, 'difficulty' | 'estimatedTime' | 'dueDay'>

/** The details that hold up; anything else is left out. */
export function cleanStepDetails(raw: unknown): StepDetails {
  const r = asRecord(raw)
  const minutes = clampInt(r.estimatedTime, 0, 10080, 0)
  return {
    ...(typeof r.difficulty === 'number' && Number.isFinite(r.difficulty) ? { difficulty: clampDifficulty(r.difficulty) } : {}),
    ...(minutes > 0 ? { estimatedTime: minutes } : {}),
    ...(isDayKey(r.dueDay) ? { dueDay: r.dueDay } : {}),
  }
}

export const sameStepDetails = (a: StepDetails, b: StepDetails): boolean => a.difficulty === b.difficulty && a.estimatedTime === b.estimatedTime && a.dueDay === b.dueDay

/** What its steps take together, as far as they say. */
export const minutesOfSteps = (steps: readonly StepDetails[]): number => steps.reduce((sum, s) => sum + (s.estimatedTime ?? 0), 0)

/** A task takes at least as long as its steps. */
export const estimateForSteps = (estimatedTime: number, steps: readonly StepDetails[]): number => Math.max(estimatedTime, minutesOfSteps(steps))

/** The day of the open step that is due first, or null. */
export function firstStepDay(t: Pick<Task, 'subtasks'>): string | null {
  const days = t.subtasks.flatMap((s) => (!s.isCompleted && s.dueDay ? [s.dueDay] : []))
  return days.length > 0 ? days.reduce((a, b) => (b < a ? b : a)) : null
}

/** The day a task next needs attention: its own due day or an open step's, whichever comes first. */
export function nextDueDay(t: Pick<Task, 'dueDate'> & Partial<Pick<Task, 'subtasks'>>): string | null {
  const own = dayKeyOf(t.dueDate)
  const step = t.subtasks ? firstStepDay({ subtasks: t.subtasks }) : null
  return own && step ? (step < own ? step : own) : (own ?? step)
}

/** For a new round: nothing ticked, and dated steps `days` later (null = their dates are over). */
export function freshSteps(steps: readonly Subtask[], days: number | null): Subtask[] {
  return steps.map(({ dueDay, ...s }) => ({ ...s, isCompleted: false, ...(dueDay && days !== null ? { dueDay: addDays(dueDay, days) } : {}) }))
}

/** Open steps that are overdue, moved to `day`; the same list when there are none. */
export function moveOverdueSteps(steps: readonly Subtask[], day: string, nowMs: number): readonly Subtask[] {
  const today = localDayKey(nowMs)
  const late = (s: Subtask) => !s.isCompleted && s.dueDay !== undefined && s.dueDay < today
  return steps.some(late) ? steps.map((s) => (late(s) ? { ...s, dueDay: day } : s)) : steps
}
