/**
 * What finishing a task is worth to the tree: its difficulty, scaled by how
 * long it took. An hour counts once; the square root keeps one long day from
 * outgrowing a week of small tasks. Pure.
 */
import type { Subtask, Task, TaskFruit } from './types'
import { spectrumFor } from './difficulty-spectrum'
import { roundSeconds } from './time-tracking'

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
  const tracked = Math.round(roundSeconds(t, nowMs) / 60)
  const minutes = tracked >= MIN_TRACKED_MINUTES || t.estimatedTime <= 0 ? tracked : t.estimatedTime
  return minutes > 0 ? minutes : undefined
}

type StepTask = Pick<Task, 'difficulty' | 'estimatedTime' | 'trackedSeconds' | 'earlierSeconds' | 'subtasks' | 'isCompleted' | 'grownEarlier'>

/** What an unfinished task is expected to be worth. A timer that has only just begun must not shrink it. */
function expectedGrowth(t: StepTask): number {
  const tracked = Math.round((t.trackedSeconds - t.earlierSeconds) / 60)
  return fruitGrowth({ difficulty: t.difficulty, minutes: Math.max(tracked, t.estimatedTime) })
}

/** How much of the task a step is, by the same rule as tasks: its difficulty and time (without them: the task's difficulty, an hour). */
const stepWeight = (t: Pick<Task, 'difficulty'>, s: Subtask): number => spectrumFor(s.difficulty ?? t.difficulty).growth * timeFactor(s.estimatedTime)

const weightOf = (t: Pick<Task, 'difficulty'>, steps: readonly Subtask[]): number => steps.reduce((sum, s) => sum + stepWeight(t, s), 0)

/** 0-1: how much of the task its finished steps are. */
export function stepShare(t: Pick<Task, 'difficulty' | 'subtasks'>): number {
  return t.subtasks.length === 0 ? 0 : weightOf(t, t.subtasks.filter((s) => s.isCompleted)) / weightOf(t, t.subtasks)
}

/** Whole points of a share; the tiny extra makes up for rounding of the weights. */
const pointsOf = (t: StepTask, share: number): number => Math.floor(expectedGrowth(t) * share + 1e-9)

/** What the finished steps of an open task have given this season: their share of its worth. Its fruit takes over once it is done. */
export function stepGrowth(t: StepTask): number {
  if (t.isCompleted || t.subtasks.length === 0) return 0
  return Math.max(0, pointsOf(t, stepShare(t)) - (t.grownEarlier ?? 0))
}

export const growthOfSteps = (tasks: readonly StepTask[]): number => tasks.reduce((sum, t) => sum + stepGrowth(t), 0)

/** About what this step gives; 0 when it is less than a point. */
export const growthOfStep = (t: StepTask, s: Subtask): number => pointsOf(t, stepWeight(t, s) / weightOf(t, t.subtasks))

/** About what each step gives when they all give the same; null when they differ. */
export function growthPerStep(t: StepTask): number | null {
  const each = new Set(t.subtasks.map((s) => growthOfStep(t, s)))
  return each.size > 1 ? null : ([...each][0] ?? 0)
}
