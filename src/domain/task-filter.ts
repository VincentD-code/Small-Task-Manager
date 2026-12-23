/**
 * Search and filters for the task list (review I-T3). Pure: the list view
 * keeps the filter in React state.
 */
import type { Task } from './types'
import { categoryKey } from './categories'
import { dateGroup } from './task-dates'
import { addDays, localDayKey } from './dates'

export type DueFilter = 'any' | 'overdue' | 'today' | 'week' | 'nodate'
export type DifficultyFilter = 'any' | 'easy' | 'medium' | 'hard'

export interface TaskFilter {
  /** Words that must all appear (name, description, category, subtasks). */
  text: string
  /** Category name; '' = any, NO_CATEGORY = tasks without one. */
  category: string
  difficulty: DifficultyFilter
  due: DueFilter
}

export const NO_CATEGORY = '\u0000none'

export const EMPTY_FILTER: TaskFilter = { text: '', category: '', difficulty: 'any', due: 'any' }

export const DIFFICULTY_BANDS: Record<Exclude<DifficultyFilter, 'any'>, { label: string; min: number; max: number }> = {
  easy: { label: 'Easy (1–3)', min: 1, max: 3 },
  medium: { label: 'Medium (4–6)', min: 4, max: 6 },
  hard: { label: 'Hard (7–10)', min: 7, max: 10 },
}

export function isFilterActive(f: TaskFilter): boolean {
  return f.text.trim() !== '' || f.category !== '' || f.difficulty !== 'any' || f.due !== 'any'
}

function haystack(t: Task): string {
  return [t.name, t.description, t.category, ...t.subtasks.map((s) => s.name)].join(' ').toLowerCase()
}

/** Due today or within the next 6 days (overdue counts too: it is still this week's work). */
function dueThisWeek(t: Task, nowMs: number): boolean {
  const due = t.dueDate ? new Date(t.dueDate) : null
  if (!due || Number.isNaN(due.getTime())) return false
  return localDayKey(due) <= addDays(localDayKey(new Date(nowMs)), 6)
}

export function matchesFilter(t: Task, f: TaskFilter, nowMs = Date.now()): boolean {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length > 0) {
    const hay = haystack(t)
    if (!words.every((w) => hay.includes(w))) return false
  }
  if (f.category === NO_CATEGORY) {
    if (t.category.trim() !== '') return false
  } else if (f.category !== '' && categoryKey(t.category) !== categoryKey(f.category)) {
    return false
  }
  if (f.difficulty !== 'any') {
    const band = DIFFICULTY_BANDS[f.difficulty]
    if (t.difficulty < band.min || t.difficulty > band.max) return false
  }
  if (f.due !== 'any') {
    if (f.due === 'week') return dueThisWeek(t, nowMs)
    if (dateGroup(t, nowMs) !== (f.due === 'nodate' ? 'nodate' : f.due)) return false
  }
  return true
}

export function filterTasks(tasks: readonly Task[], f: TaskFilter, nowMs = Date.now()): Task[] {
  if (!isFilterActive(f)) return [...tasks]
  return tasks.filter((t) => matchesFilter(t, f, nowMs))
}
