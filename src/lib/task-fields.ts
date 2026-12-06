/** Pure task-form field model + conversions shared by TaskForm and TaskRow. */
import type { Difficulty, RepeatType, Task, TaskUpdate } from '../types'

export interface TaskFieldSubtask {
  name: string
  isCompleted: boolean
  id: string
}

export interface TaskFieldsValue {
  name: string
  description: string
  category: string
  difficulty: Difficulty
  estimatedTime: number
  /** yyyy-mm-dd input value ('' = none) */
  dueDate: string
  /** datetime-local input value ('' = none) */
  reminder: string
  repeatType: RepeatType
  repeatInterval: number
  subtasks: TaskFieldSubtask[]
}

export function emptyTaskFields(): TaskFieldsValue {
  return {
    name: '',
    description: '',
    category: '',
    difficulty: 5,
    estimatedTime: 30,
    dueDate: '',
    reminder: '',
    repeatType: 'none',
    repeatInterval: 1,
    subtasks: [],
  }
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

function toReminderInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 16)
}

export function taskToFields(t: Task): TaskFieldsValue {
  return {
    name: t.name,
    description: t.description,
    category: t.category === 'general' ? '' : t.category,
    difficulty: t.difficulty,
    estimatedTime: t.estimatedTime,
    dueDate: toDateInputValue(t.dueDate),
    reminder: toReminderInputValue(t.reminder),
    repeatType: t.repeatType,
    repeatInterval: t.repeatInterval || 1,
    subtasks: (t.subtasks ?? []).map((s) => ({ ...s })),
  }
}

function parseDueDate(input: string): string | null {
  if (!input) return null
  const d = new Date(`${input}T00:00:00`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function parseReminder(input: string): string | null {
  if (!input) return null
  const d = new Date(input)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Shared conversion: field values → addTask input (create path). */
export function fieldsToCreateInput(v: TaskFieldsValue): Omit<
  Task,
  'id' | 'createdAt' | 'completedAt' | 'isCompleted' | 'streakCount' | 'lastStreakDay' | 'order'
> {
  return {
    name: v.name,
    description: v.description,
    category: v.category,
    difficulty: v.difficulty,
    estimatedTime: Math.max(0, Math.floor(v.estimatedTime) || 0),
    dueDate: parseDueDate(v.dueDate),
    reminder: parseReminder(v.reminder),
    repeatType: v.repeatType,
    repeatInterval: v.repeatType === 'every_x_days' ? Math.max(1, Math.floor(v.repeatInterval) || 1) : 0,
    subtasks: v.subtasks
      .filter((s) => s.name.trim() !== '')
      .map((s) => ({ ...s, name: s.name.trim(), isCompleted: false })),
  }
}

/** Shared conversion: field values → updateTask payload (edit path). */
export function fieldsToUpdateInput(v: TaskFieldsValue): TaskUpdate {
  return {
    name: v.name.trim() ? v.name : undefined,
    description: v.description,
    category: v.category,
    difficulty: v.difficulty,
    estimatedTime: Math.max(0, Math.floor(v.estimatedTime) || 0),
    dueDate: parseDueDate(v.dueDate),
    reminder: parseReminder(v.reminder),
    repeatType: v.repeatType,
    repeatInterval: v.repeatType === 'every_x_days' ? Math.max(1, Math.floor(v.repeatInterval) || 1) : 0,
    subtasks: v.subtasks
      .filter((s) => s.name.trim() !== '' || s.isCompleted)
      .map((s) => ({ ...s, name: s.name.trim() || s.name })),
  }
}

export function newFieldSubtaskId(): string {
  try {
    const c = (globalThis as unknown as { crypto?: { randomUUID?: () => string } }).crypto
    if (c?.randomUUID) return c.randomUUID()
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffffff).toString(36)}`
}
