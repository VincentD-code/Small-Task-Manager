import type { Task, TaskFruit } from './types'
import { dayKeyOf, isDayKey } from './dates'

/**
 * Daily focus (review I-G5): up to three tasks picked for today. Finishing
 * all of them earns a visual bonus on the tree (birds), never points.
 * A focus belongs to one local day; a stale one reads as empty.
 */
export const MAX_FOCUS = 3

export interface Focus {
  day: string
  taskIds: string[]
}

export const EMPTY_FOCUS: Focus = { day: '', taskIds: [] }

/** Parse a stored focus; anything malformed is empty. */
export function parseFocus(raw: string | null): Focus {
  if (!raw) return EMPTY_FOCUS
  try {
    const v = JSON.parse(raw) as Partial<Focus>
    if (!isDayKey(v.day) || !Array.isArray(v.taskIds)) return EMPTY_FOCUS
    const ids = [...new Set(v.taskIds.filter((id): id is string => typeof id === 'string'))].slice(0, MAX_FOCUS)
    return { day: v.day, taskIds: ids }
  } catch {
    return EMPTY_FOCUS
  }
}

/** Today's picks (a focus from another day counts as none). */
export function focusIds(focus: Focus, today: string): string[] {
  return focus.day === today ? focus.taskIds : []
}

/** Add or remove a task; adding beyond three is refused (returns null). */
export function toggleFocus(focus: Focus, taskId: string, today: string): Focus | null {
  const ids = focusIds(focus, today)
  if (ids.includes(taskId)) return { day: today, taskIds: ids.filter((id) => id !== taskId) }
  if (ids.length >= MAX_FOCUS) return null
  return { day: today, taskIds: [...ids, taskId] }
}

export interface FocusItem {
  id: string
  name: string
  done: boolean
}

/**
 * Where today's focus stands. Done = the task rooted a fruit today (works
 * for repeating tasks, which reset after completing). Deleted and inactive tasks drop out.
 */
export function focusStatus(focus: Focus, tasks: readonly Task[], fruits: readonly TaskFruit[], today: string) {
  const doneToday = new Set(fruits.filter((f) => dayKeyOf(f.completedAt) === today).map((f) => f.taskId))
  const items: FocusItem[] = []
  for (const id of focusIds(focus, today)) {
    const task = tasks.find((t) => t.id === id)
    if (task && !task.paused) items.push({ id, name: task.name, done: doneToday.has(id) })
  }
  return { items, complete: items.length > 0 && items.every((i) => i.done) }
}
