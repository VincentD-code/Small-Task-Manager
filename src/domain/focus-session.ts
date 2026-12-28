/**
 * Focus mode (wild idea W3): one timed session on one task. While it runs a
 * bud swells on the tree; completing the task turns that bud into its fruit.
 * Gentle by design: leaving the window is fine, a pause just waits, and
 * stopping early costs nothing. Pure.
 *
 * The session does not count time itself: it reads the task's timer, so
 * pausing either one pauses both, and the time lands in the task's total.
 * (Not to be confused with "today's focus", the three daily picks: focus.ts.)
 */
import type { Task } from './types'
import { elapsedSeconds } from './time-tracking'

/** Quick choices; any whole number of minutes up to the maximum works. */
export const FOCUS_LENGTHS = [15, 25, 45, 60] as const
export const DEFAULT_FOCUS_MINUTES = 25
export const MAX_FOCUS_MINUTES = 240

export interface FocusSession {
  taskId: string
  minutes: number
  /** The task's tracked seconds when the session began. */
  baseSeconds: number
  /** Id of the bud; the task's fruit gets one made from it, so it roots where the bud hangs. */
  budId: string
  /** The full time has been reached; the bud waits for the task to be done. */
  finished: boolean
  /** Full sessions already done on this bud; it stays ripe after the first. */
  rounds: number
}

/** Whole minutes within 1 and the maximum. */
export const clampFocusMinutes = (minutes: number): number => Math.max(1, Math.min(MAX_FOCUS_MINUTES, Math.round(minutes) || 1))

/** A stored length; anything that isn't a positive number is the default. */
export function parseFocusMinutes(raw: unknown): number {
  const m = Number(raw)
  return Number.isFinite(m) && m >= 1 ? clampFocusMinutes(m) : DEFAULT_FOCUS_MINUTES
}

type TimedTask = Pick<Task, 'estimatedTime' | 'trackedSeconds' | 'timerStartedAt' | 'repeatType'>

/**
 * Whole minutes already spent on this round of the task. A repeating task's
 * tracked time adds up over all its rounds, so it says nothing about this one.
 */
const minutesSpent = (task: TimedTask, nowMs: number): number => (task.repeatType === 'none' ? Math.floor(elapsedSeconds(task, nowMs) / 60) : 0)

/** Minutes the task still needs by its estimate; null without one or once it is used up. */
export function minutesToFinish(task: TimedTask, nowMs: number): number | null {
  const left = task.estimatedTime - minutesSpent(task, nowMs)
  return task.estimatedTime > 0 && left > 0 ? left : null
}

/** How long a session on this task is: the time it still needs, else the usual length. */
export function focusMinutesFor(task: TimedTask, usual: number, nowMs: number): number {
  return clampFocusMinutes(minutesToFinish(task, nowMs) ?? usual)
}

/** Another round: as long as the last one, or less if the task needs less. */
export function nextRoundMinutes(last: FocusSession, task: TimedTask, usual: number, nowMs: number): number {
  const left = minutesToFinish(task, nowMs)
  return left === null ? usual : Math.min(last.minutes, left)
}

/** The estimate that would match finishing the task with a session this long. */
export function estimateWith(task: TimedTask, minutes: number, nowMs: number): number {
  return minutesSpent(task, nowMs) + minutes
}

/** Read a stored session; anything malformed is no session. */
export function parseFocusSession(raw: string | null): FocusSession | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<FocusSession> | null
    if (!v || typeof v.taskId !== 'string' || !v.taskId || typeof v.budId !== 'string' || !v.budId) return null
    if (typeof v.baseSeconds !== 'number' || !(v.baseSeconds >= 0)) return null
    return { taskId: v.taskId, minutes: parseFocusMinutes(v.minutes), baseSeconds: v.baseSeconds, budId: v.budId, finished: v.finished === true, rounds: typeof v.rounds === 'number' && v.rounds > 0 ? Math.floor(v.rounds) : 0 }
  } catch {
    return null
  }
}

export function newFocusSession(task: Pick<Task, 'id' | 'trackedSeconds' | 'timerStartedAt'>, minutes: number, nowMs: number, budId: string, last: FocusSession | null = null): FocusSession {
  // Another round on the same task keeps its ripe bud.
  const again = last?.taskId === task.id && last.finished
  return {
    taskId: task.id,
    minutes,
    baseSeconds: elapsedSeconds(task, nowMs),
    budId: again ? last.budId : budId,
    finished: false,
    rounds: again ? last.rounds + 1 : 0,
  }
}

export interface FocusProgress {
  /** 0–1: how much of the session is done. */
  share: number
  secondsLeft: number
  running: boolean
  /** Seconds the timer ran past the end (the app was closed or asleep). */
  overrun: number
}

export function focusProgress(s: FocusSession, task: Pick<Task, 'trackedSeconds' | 'timerStartedAt'>, nowMs: number): FocusProgress {
  if (s.finished) return { share: 1, secondsLeft: 0, running: false, overrun: 0 }
  const total = s.minutes * 60
  const done = Math.max(0, elapsedSeconds(task, nowMs) - s.baseSeconds)
  return { share: Math.min(1, done / total), secondsLeft: Math.max(0, total - done), running: task.timerStartedAt !== null, overrun: Math.max(0, done - total) }
}

/** 0–1: how far the bud has swollen. */
export const budShare = (s: FocusSession, p: FocusProgress): number => (s.rounds > 0 ? 1 : p.share)

/** "24:59", "1:20:00". */
export function clockLabel(seconds: number): string {
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0')
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}:${two((seconds % 3600) / 60)}:${two(seconds % 60)}`
  return `${Math.floor(seconds / 60)}:${two(seconds % 60)}`
}
