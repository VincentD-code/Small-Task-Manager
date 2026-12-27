import { useSyncExternalStore } from 'react'
import { safeStorage } from '../platform/storage'
import { localDayKey } from '../domain/dates'
import { focusStatus, MAX_FOCUS, parseFocus, toggleFocus, type Focus } from '../domain/focus'
import { useTaskStore } from './taskStore'
import { useFruitStore } from './fruitStore'

export const FOCUS_KEY = 'task-tree-focus'

const listeners = new Set<() => void>()
let cache: { raw: string | null; focus: Focus } | null = null

function read(): Focus {
  const raw = safeStorage.get(FOCUS_KEY)
  if (!cache || cache.raw !== raw) cache = { raw, focus: parseFocus(raw) }
  return cache.focus
}

function subscribe(l: () => void): () => void {
  // Also follows picks made in another window.
  const onStorage = (e: StorageEvent) => {
    if (e.key === FOCUS_KEY) l()
  }
  listeners.add(l)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

/** Today's focus, live across components. */
export function useFocus(): Focus {
  return useSyncExternalStore(subscribe, read, read)
}

/** Add/remove a task from today's focus; false when three are already picked. */
export function toggleTodayFocus(taskId: string, now = Date.now()): boolean {
  const next = toggleFocus(read(), taskId, localDayKey(now))
  if (!next) return false
  safeStorage.set(FOCUS_KEY, JSON.stringify(next))
  for (const l of listeners) l()
  return true
}

/** For achievements: today's key and whether a full three-task focus is done. */
export function usePlanningSignals(): { today: string; fullFocusDone: boolean } {
  const focus = useFocus()
  const tasks = useTaskStore((s) => s.tasks)
  const fruits = useFruitStore((s) => s.fruits)
  const today = localDayKey(Date.now())
  const status = focusStatus(focus, tasks, fruits, today)
  return { today, fullFocusDone: status.complete && status.items.length === MAX_FOCUS }
}
