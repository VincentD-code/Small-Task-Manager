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

export const FOCUS_LENGTHS = [15, 25, 45] as const
export type FocusMinutes = (typeof FOCUS_LENGTHS)[number]
export const DEFAULT_FOCUS_MINUTES: FocusMinutes = 25

export interface FocusSession {
  taskId: string
  minutes: FocusMinutes
  /** The task's tracked seconds when the session began. */
  baseSeconds: number
  /** Id the fruit gets if the task is completed, so it roots where the bud hangs. */
  budId: string
  /** The full time has been reached; the bud waits for the task to be done. */
  finished: boolean
  /** Full sessions already done on this bud; it stays ripe after the first. */
  rounds: number
}

export function parseFocusMinutes(raw: unknown): FocusMinutes {
  return FOCUS_LENGTHS.find((m) => m === Number(raw)) ?? DEFAULT_FOCUS_MINUTES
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

export function newFocusSession(task: Pick<Task, 'id' | 'trackedSeconds' | 'timerStartedAt'>, minutes: FocusMinutes, nowMs: number, budId: string, last: FocusSession | null = null): FocusSession {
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

/** "24:59". */
export function clockLabel(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}
