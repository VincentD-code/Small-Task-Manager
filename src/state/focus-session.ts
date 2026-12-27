/** The one focus session: stored as a pref, live across components and windows. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { clampFocusMinutes, focusMinutesFor, focusProgress, newFocusSession, parseFocusMinutes, parseFocusSession, type FocusProgress, type FocusSession } from '../domain/focus-session'
import type { Task } from '../domain/types'
import { growthPointsFor } from '../engine/fruits'
import { budIdFor } from '../engine/pixel/fruits'
import { pixelRecipeFor } from '../engine/pixel/recipes'
import { generateSkeleton } from '../engine/pixel/skeleton'
import { emit } from '../platform/events'
import { safeStorage } from '../platform/storage'
import { useFruitStore } from './fruitStore'
import { useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

export const SESSION_KEY = 'task-tree-focus-session'
export const FOCUS_MINUTES_KEY = 'task-tree-focus-minutes'

const listeners = new Set<() => void>()
let cache: { raw: string | null; session: FocusSession | null } | null = null

export function readFocusSession(): FocusSession | null {
  const raw = safeStorage.get(SESSION_KEY)
  if (!cache || cache.raw !== raw) cache = { raw, session: parseFocusSession(raw) }
  return cache.session
}

function write(session: FocusSession | null): void {
  if (session) safeStorage.set(SESSION_KEY, JSON.stringify(session))
  else safeStorage.remove(SESSION_KEY)
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY) l()
  }
  listeners.add(l)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

export function useFocusSession(): FocusSession | null {
  return useSyncExternalStore(subscribe, readFocusSession, readFocusSession)
}

/** The usual session length, for tasks without an estimate. */
export const readFocusMinutes = (): number => parseFocusMinutes(safeStorage.get(FOCUS_MINUTES_KEY))
export const writeFocusMinutes = (m: number): void => void safeStorage.set(FOCUS_MINUTES_KEY, String(m))

const taskOf = (s: FocusSession): Task | undefined => useTaskStore.getState().tasks.find((t) => t.id === s.taskId)

function newBudId(task: Task, nowMs: number): string {
  const base = `${task.id}:focus:${new Date(nowMs).toISOString()}`
  const { tree, carryPoints } = useTreeGrowthStore.getState()
  if (!tree) return base
  const earned = growthPointsFor(useFruitStore.getState().fruits, carryPoints)
  const skel = generateSkeleton(pixelRecipeFor(tree.species), tree.seed)
  return budIdFor(skel, base, task.difficulty, earned, Math.max(earned, tree.grownPoints))
}

/**
 * Start focusing on an active task (replaces any session) and start its
 * timer. Without `minutes` it lasts as long as the task still needs.
 */
export function startFocusSession(taskId: string, nowMs = Date.now(), minutes?: number): boolean {
  const task = useTaskStore.getState().tasks.find((t) => t.id === taskId)
  if (!task || task.isCompleted) return false
  const length = minutes === undefined ? focusMinutesFor(task, readFocusMinutes(), nowMs) : clampFocusMinutes(minutes)
  write(newFocusSession(task, length, nowMs, newBudId(task, nowMs), readFocusSession()))
  useTaskStore.getState().startTimer(taskId, nowMs)
  return true
}

/** End the session without finishing it; the tracked time stays on the task. */
export function stopFocusSession(nowMs = Date.now()): void {
  const s = readFocusSession()
  if (!s) return
  if (!s.finished) useTaskStore.getState().stopTimer(s.taskId, nowMs)
  write(null)
}

/** Forget the session (its task was completed or deleted). */
export function clearFocusSession(): void {
  if (readFocusSession()) write(null)
}

/**
 * Bring the session up to date: drop it when its task is gone or done, and
 * finish it once the time is reached. Time the timer ran past the end
 * (laptop asleep, app closed) is not counted. Announced once, whichever
 * window gets here first.
 */
export function checkFocusSession(nowMs = Date.now()): void {
  const s = readFocusSession()
  if (!s) return
  const task = taskOf(s)
  if (!task || task.isCompleted) {
    write(null)
    return
  }
  if (s.finished) return
  const p = focusProgress(s, task, nowMs)
  if (p.share < 1) return
  write({ ...s, finished: true })
  useTaskStore.getState().stopTimer(task.id, nowMs - p.overrun * 1000)
  emit('focus-finished', { taskId: task.id, taskName: task.name, minutes: s.minutes })
}

const TICK_MS = 1000

/**
 * The running session with its task and progress, ticking every second.
 * Whatever shows it is also its clock: it notices the end (background tabs
 * tick about once a minute, which is close enough).
 */
export function useFocusClock(): { session: FocusSession; task: Task; progress: FocusProgress } | null {
  const session = useFocusSession()
  const task = useTaskStore((s) => (session ? s.tasks.find((t) => t.id === session.taskId) : undefined))
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (!session) return
    const tick = () => {
      checkFocusSession()
      setNow(Date.now())
    }
    tick()
    const id = setInterval(tick, TICK_MS)
    return () => clearInterval(id)
  }, [session, task])

  return session && task ? { session, task, progress: focusProgress(session, task, now) } : null
}
