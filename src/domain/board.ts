/** Kanban board: which columns there are and which task sits where. Pure. */
import type { Task } from './types'
import { categoryKey, categoryStacks, type CategoryEntry } from './categories'
import { sortByManual } from './task-dates'
import { elapsedSeconds } from './time-tracking'
import { asRecord, asRecords } from './sanitize'

/** A named board: its own Seeds, Growing and Harvest (schema v19). */
export interface Board {
  id: string
  name: string
}

export const MAX_BOARDS = 30
export const MAX_BOARD_NAME = 40

/** One line, trimmed and capped; '' = not a name. */
export const cleanBoardName = (raw: unknown): string => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, MAX_BOARD_NAME) : '')

export function sanitizeBoards(raw: unknown): Board[] {
  const seen = new Set<string>()
  const out: Board[] = []
  for (const entry of asRecords(raw)) {
    const { id } = asRecord(entry)
    const name = cleanBoardName(entry.name)
    if (typeof id !== 'string' || !id || !name || seen.has(id) || out.length >= MAX_BOARDS) continue
    seen.add(id)
    out.push({ id, name })
  }
  return out
}

/** "@uni" or "@summerjob" → the board it names (spaces and case don't matter). */
export function boardByTag(tag: string, boards: readonly Board[]): Board | undefined {
  const key = (s: string) => s.toLowerCase().replace(/\s+/g, '')
  return boards.find((b) => key(b.name) === key(tag))
}

export type GrowthStage = 'seed' | 'sprout' | 'sapling' | 'bud'

/** 0–1: how far a task is, by its steps or its tracked time, whichever is more. */
export function taskProgress(t: Pick<Task, 'subtasks' | 'estimatedTime' | 'trackedSeconds' | 'timerStartedAt' | 'repeatType'>, nowMs = Date.now()): number {
  const steps = t.subtasks.length > 0 ? t.subtasks.filter((s) => s.isCompleted).length / t.subtasks.length : 0
  // A repeating task's tracked time adds up over all its rounds.
  const time = t.estimatedTime > 0 && t.repeatType === 'none' ? elapsedSeconds(t, nowMs) / (t.estimatedTime * 60) : 0
  return Math.min(1, Math.max(steps, time))
}

/** The plant a card shows. */
export function growthStage(progress: number, doing: boolean): GrowthStage {
  if (progress >= 0.75) return 'bud'
  if (progress >= 0.35) return 'sapling'
  return progress > 0 || doing ? 'sprout' : 'seed'
}

export type BoardMode = 'progress' | 'category'

export interface BoardColumn {
  /** 'todo' | 'doing' | 'done', or a category key ('' = none). */
  id: string
  title: string
  hint: string
  tasks: Task[]
}

const newestFirst = (a: Task, b: Task) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')

/**
 * The categories that get a column on one board ('' = all tasks), in their
 * places: those of its tasks, those that belong to it, and those without a
 * task or a board anywhere.
 */
export function boardStacks(all: readonly Task[], kept: readonly CategoryEntry[], boardId: string): string[][] {
  const keys = (tasks: readonly Task[]) => new Set(tasks.map((t) => categoryKey(t.category)))
  const here = keys(all.filter((t) => t.boardId === boardId))
  const anywhere = keys(all)
  const shows = (c: CategoryEntry) => boardId === '' || c.boardId === boardId || here.has(categoryKey(c.name)) || (c.boardId === '' && !anywhere.has(categoryKey(c.name)))
  return categoryStacks(all, kept)
    .map((stack) => stack.filter(shows).map((c) => c.name))
    .filter((stack) => stack.length > 0)
}

/** `shown` are the active tasks after filtering; `all` gives the done ones; `categories` are the columns by category. */
export function boardColumns(shown: readonly Task[], all: readonly Task[], mode: BoardMode, categories: readonly string[] = boardStacks(all, [], '').flat()): BoardColumn[] {
  const active = sortByManual(shown.filter((t) => !t.isCompleted))
  if (mode === 'progress') {
    return [
      { id: 'todo', title: 'Seeds', hint: 'to do', tasks: active.filter((t) => !t.doing) },
      { id: 'doing', title: 'Growing', hint: 'doing', tasks: active.filter((t) => t.doing) },
      { id: 'done', title: 'Harvest', hint: 'done', tasks: all.filter((t) => t.isCompleted).sort(newestFirst) },
    ]
  }
  const named = categories.map((name) => ({ id: categoryKey(name), title: name }))
  return [...named, { id: '', title: 'No category' }].map((c) => ({
    ...c,
    hint: '',
    tasks: active.filter((t) => categoryKey(t.category) === c.id),
  }))
}
