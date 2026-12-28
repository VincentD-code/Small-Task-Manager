/**
 * What finishing a task is worth to the tree: its difficulty, scaled by how
 * long it took. An hour counts once; the square root keeps one long day from
 * outgrowing a week of small tasks. Pure.
 */
import type { Task, TaskFruit } from './types'
import { spectrumFor } from './difficulty-spectrum'
import { elapsedSeconds } from './time-tracking'

const HOUR = 60
export const MIN_TIME_FACTOR = 0.5
export const MAX_TIME_FACTOR = 3
/** A timer that ran shorter than this was a slip; the estimate says more. */
const MIN_TRACKED_MINUTES = 5

/** 15 min → ×0.5, 1 h → ×1, 4 h → ×2, 9 h and more → ×3; unknown → ×1. */
export function timeFactor(minutes: number | undefined): number {
  if (minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) return 1
  return Math.min(MAX_TIME_FACTOR, Math.max(MIN_TIME_FACTOR, Math.sqrt(minutes / HOUR)))
}

/** Whole growth points of a finished task, at least 1. Fruits from before v20 have no time and keep their worth. */
export function fruitGrowth(f: Pick<TaskFruit, 'minutes' | 'grownEarlier'> & { difficulty: number }): number {
  return Math.max(1, Math.round(spectrumFor(f.difficulty).growth * timeFactor(f.minutes)) - (f.grownEarlier ?? 0))
}

/** Minutes this round of the task took: tracked if the timer was used, else the estimate, else unknown. */
export function workMinutes(t: Pick<Task, 'trackedSeconds' | 'timerStartedAt' | 'earlierSeconds' | 'estimatedTime'>, nowMs = Date.now()): number | undefined {
  const tracked = Math.round(Math.max(0, elapsedSeconds(t, nowMs) - t.earlierSeconds) / 60)
  const minutes = tracked >= MIN_TRACKED_MINUTES || t.estimatedTime <= 0 ? tracked : t.estimatedTime
  return minutes > 0 ? minutes : undefined
}

type StepTask = Pick<Task, 'difficulty' | 'estimatedTime' | 'trackedSeconds' | 'earlierSeconds' | 'subtasks' | 'isCompleted' | 'grownEarlier'>

/** What an unfinished task is expected to be worth. A timer that has only just begun must not shrink it. */
function expectedGrowth(t: StepTask): number {
  const tracked = Math.round((t.trackedSeconds - t.earlierSeconds) / 60)
  return fruitGrowth({ difficulty: t.difficulty, minutes: Math.max(tracked, t.estimatedTime) })
}

/** What the finished steps of an open task have given this season: their share of its worth. Its fruit takes over once it is done. */
export function stepGrowth(t: StepTask): number {
  if (t.isCompleted || t.subtasks.length === 0) return 0
  const done = t.subtasks.filter((s) => s.isCompleted).length
  return Math.max(0, Math.floor((expectedGrowth(t) * done) / t.subtasks.length) - (t.grownEarlier ?? 0))
}

export const growthOfSteps = (tasks: readonly StepTask[]): number => tasks.reduce((sum, t) => sum + stepGrowth(t), 0)

/** About what one step gives; 0 when it is less than a point. */
export const growthPerStep = (t: StepTask): number => (t.subtasks.length === 0 ? 0 : Math.floor(expectedGrowth(t) / t.subtasks.length))
