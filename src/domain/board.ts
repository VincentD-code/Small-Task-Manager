/** Kanban board: which columns there are and which task sits where. Pure. */
import type { Task } from './types'
import { categoriesOf, categoryKey } from './categories'
import { sortByManual } from './task-dates'

export type BoardMode = 'progress' | 'category'

export interface BoardColumn {
  /** 'todo' | 'doing' | 'done', or a category key ('' = none). */
  id: string
  title: string
  hint: string
  tasks: Task[]
}

/** Finished cards shown on the board; the rest are in the list views. */
export const MAX_DONE_CARDS = 12

const newestFirst = (a: Task, b: Task) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')

/** `shown` are the active tasks after filtering; `all` gives the done ones and every category. */
export function boardColumns(shown: readonly Task[], all: readonly Task[], mode: BoardMode): BoardColumn[] {
  const active = sortByManual(shown.filter((t) => !t.isCompleted))
  if (mode === 'progress') {
    return [
      { id: 'todo', title: 'Seeds', hint: 'to do', tasks: active.filter((t) => !t.doing) },
      { id: 'doing', title: 'Growing', hint: 'doing', tasks: active.filter((t) => t.doing) },
      { id: 'done', title: 'Harvest', hint: 'done', tasks: all.filter((t) => t.isCompleted).sort(newestFirst).slice(0, MAX_DONE_CARDS) },
    ]
  }
  const named = categoriesOf([...all]).map((c) => ({ id: categoryKey(c.name), title: c.name }))
  return [...named, { id: '', title: 'No category' }].map((c) => ({
    ...c,
    hint: '',
    tasks: active.filter((t) => categoryKey(t.category) === c.id),
  }))
}
