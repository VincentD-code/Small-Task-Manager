export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export type RepeatType = 'none' | 'daily' | 'weekly' | 'monthly' | 'every_x_days'

export interface Task {
  id: string
  name: string
  description: string
  category: string
  difficulty: Difficulty
  estimatedTime: number
  /** ISO date string or null. Canonical due date. */
  dueDate: string | null
  /**
   * @deprecated Legacy duplicate of dueDate. Kept optional for persisted-data
   * migration only. New code must use dueDate.
   */
  deadline?: string | null
  /** ISO datetime string or null. */
  reminder: string | null
  repeatType: RepeatType
  repeatInterval: number
  subtasks: Subtask[]
  isCompleted: boolean
  completedAt: string | null
  /**
   * Consecutive-day completion streak (UTC calendar days). Incremented only
   * when completing on a new day after the previous streak day; reset to 1
   * after a gap longer than 1 day. Un-completing never changes it.
   */
  streakCount: number
  /** UTC day key (YYYY-MM-DD) of the last completion that counted toward the streak. */
  lastStreakDay: string | null
  createdAt: string
  /**
   * Manual position among active tasks (0-based, dense). The list order is
   * the source of truth for "Sort: Manual"; due-date sort is a view-only
   * overlay. Written only by addTask/moveTask/sanitize — never by updateTask.
   */
  order: number
  /**
   * Stable id from an imported file ("<sourceId>:<key>"), or null for tasks
   * made in the app. Written only by addTask (importer) and sanitize — never
   * by updateTask — so a re-import can find what it imported before.
   */
  externalId: string | null
}

/** addTask input: everything the app assigns itself is left out;
 * externalId is optional (only the importer sets it). */
export type NewTaskInput = Omit<
  Task,
  'id' | 'createdAt' | 'completedAt' | 'isCompleted' | 'streakCount' | 'lastStreakDay' | 'order' | 'externalId'
> & { externalId?: string | null }

/** Safe update payload — id/createdAt/order/externalId/completion state are immutable here
 * (completion flows through toggleTask, ordering through moveTask, enforced
 * again at runtime). */
export type TaskUpdate = Partial<
  Omit<Task, 'id' | 'createdAt' | 'order' | 'externalId' | 'isCompleted' | 'completedAt' | 'streakCount' | 'lastStreakDay'>
>

export interface Subtask {
  id: string
  name: string
  isCompleted: boolean
}

export type TreeStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
