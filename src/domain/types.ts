import type { StudyLink } from './study-links'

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
  /** v24: weekly tasks: the weekdays they are for (0 = Sunday … 6), sorted; absent = no fixed days. */
  repeatDays?: number[]
  /**
   * Day of the month a monthly task belongs on (schema v15), kept because
   * short months clamp it: 31 Jan → 28 Feb → 31 Mar. Written only when the
   * task comes back; null until then and after its date is edited.
   */
  monthDay: number | null
  subtasks: Subtask[]
  isCompleted: boolean
  completedAt: string | null
  /**
   * Completion streak, counted in LOCAL calendar days. Grows when the task is
   * completed on a new day no more than one repeat step after the previous
   * streak day (1 day for daily/non-repeating, 7 weekly, X every-X-days, 31
   * monthly); otherwise restarts at 1. Un-completing never changes it.
   */
  streakCount: number
  /** Local day key (YYYY-MM-DD) of the last completion that counted toward the
   * streak. Saves before 2026-12-23 hold UTC keys; at most one day off once. */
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
  /** Time tracked with the task's timer, seconds (schema v9). */
  trackedSeconds: number
  /** When the running timer started (ISO), or null. At most one runs. */
  timerStartedAt: string | null
  /** v20: tracked in earlier rounds of a repeating task (part of trackedSeconds). */
  earlierSeconds: number
  /** v21: growth its finished steps already gave to earlier seasons' trees; absent = none. */
  grownEarlier?: number
  /** v23: set aside by the user (inactive); absent = active. Open tasks only. Written only by setPaused and completion. */
  paused?: boolean
  /** In the board's Growing column (schema v18). Written only by setDoing and completion. */
  doing: boolean
  /** The board it is on (schema v19), or '' for none. */
  boardId: string
  /** "Study with" links of this task alone (schema v17). Written only by setTaskLinks. */
  links: StudyLink[]
}

/** addTask input: everything the app assigns itself is left out;
 * externalId is optional (only the importer sets it). */
export type NewTaskInput = Omit<
  Task,
  'id' | 'createdAt' | 'completedAt' | 'isCompleted' | 'streakCount' | 'lastStreakDay' | 'order' | 'externalId' | 'trackedSeconds' | 'timerStartedAt' | 'earlierSeconds' | 'monthDay' | 'links' | 'doing' | 'paused' | 'boardId'
> & { externalId?: string | null; boardId?: string }

/** Safe update payload — id/createdAt/order/externalId/completion state are immutable here
 * (completion flows through toggleTask, ordering through moveTask, enforced
 * again at runtime). */
export type TaskUpdate = Partial<
  Omit<Task, 'id' | 'createdAt' | 'order' | 'externalId' | 'isCompleted' | 'completedAt' | 'streakCount' | 'lastStreakDay' | 'trackedSeconds' | 'timerStartedAt' | 'earlierSeconds' | 'monthDay' | 'links' | 'doing' | 'paused'>
>

export interface Subtask {
  id: string
  name: string
  isCompleted: boolean
  /** v26: its own difficulty; absent = its task's. */
  difficulty?: Difficulty
  /** v26: minutes; absent = unknown. */
  estimatedTime?: number
  /** v26: local day it is due; absent = its task's. */
  dueDay?: string
}

export type TreeStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

/** One completion's fruit on the tree (one per completion; repeats root one per cycle). */
export interface TaskFruit {
  /** Unique per completion: `${taskId}:${completedAt}` (or suffixed). */
  id: string
  taskId: string
  taskName: string
  difficulty: Difficulty
  completedAt: string
  /** v20: how long it took (tracked, else estimated); absent = unknown. */
  minutes?: number
  /** v21: part of its worth that its steps gave to earlier seasons. */
  grownEarlier?: number
}
