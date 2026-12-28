/** Task timer display rules (review I-T7). Pure. */
import type { Task } from './types'

/** Tracked time including a running timer, seconds. */
export function elapsedSeconds(t: Pick<Task, 'trackedSeconds' | 'timerStartedAt'>, nowMs = Date.now()): number {
  const started = t.timerStartedAt ? Date.parse(t.timerStartedAt) : NaN
  const running = Number.isFinite(started) ? Math.min(86_400, Math.max(0, Math.round((nowMs - started) / 1000))) : 0
  return t.trackedSeconds + running
}

/** Time spent on this round, seconds. A repeating task's tracked time adds up over all its rounds; its estimate is for one. */
export function roundSeconds(t: Pick<Task, 'trackedSeconds' | 'timerStartedAt'> & Partial<Pick<Task, 'earlierSeconds'>>, nowMs = Date.now()): number {
  return Math.max(0, elapsedSeconds(t, nowMs) - (t.earlierSeconds ?? 0))
}

/** "45 min", "1 h 05 min", "< 1 min". */
export function durationLabel(seconds: number): string {
  const m = Math.floor(seconds / 60)
  if (m < 1) return '< 1 min'
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

/** "25 min of 2 h" against the estimate, or just the time without one. */
export function trackedLabel(seconds: number, estimateMinutes: number): string {
  const spent = durationLabel(seconds)
  if (estimateMinutes <= 0) return spent
  const est = estimateMinutes < 60 ? `${estimateMinutes} min` : estimateMinutes % 60 === 0 ? `${estimateMinutes / 60} h` : durationLabel(estimateMinutes * 60)
  return `${spent} of ${est}`
}

/** True once the tracked time passes the estimate. */
export function isOverEstimate(seconds: number, estimateMinutes: number): boolean {
  return estimateMinutes > 0 && seconds > estimateMinutes * 60
}
