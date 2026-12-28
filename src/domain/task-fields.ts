/** Pure task-form field model + conversions shared by TaskForm and TaskRow. */
import type { Difficulty, NewTaskInput, RepeatType, Subtask, Task, TaskUpdate } from './types'
import { dayKeyOf } from './dates'

export interface TaskFieldSubtask extends Subtask {
  /** Its name before the edit going on (details typed in it are read afterwards). */
  was?: string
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
  /** Weekly: chosen weekdays (0 = Sunday); [] = none. */
  repeatDays: number[]
  subtasks: TaskFieldSubtask[]
  /** Text in the new-step field, not added yet. */
  stepDraft: string
  /** '' = on no board. */
  boardId: string
}

export function emptyTaskFields(): TaskFieldsValue {
  return {
    name: '',
    description: '',
    category: '',
    difficulty: 5,
    // 0 = unknown: a time nobody chose would count as real.
    estimatedTime: 0,
    dueDate: '',
    reminder: '',
    repeatType: 'none',
    repeatInterval: 1,
    repeatDays: [],
    subtasks: [],
    stepDraft: '',
    boardId: '',
  }
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * Stored due dates are local midnight (see parseDueDate), so read them back
 * in LOCAL time. Reading the UTC date drifted the task a day earlier on every
 * edit in zones east of UTC.
 */
export function toDateInputValue(iso: string | null): string {
  if (!iso) return ''
  return dayKeyOf(iso) ?? ''
}

/** datetime-local inputs are local wall-clock time, like parseReminder reads them. */
function toReminderInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${toDateInputValue(iso)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** A task, or one about to be made, as form fields. */
export function taskToFields(t: Task | NewTaskInput): TaskFieldsValue {
  return {
    name: t.name,
    description: t.description,
    category: t.category,
    difficulty: t.difficulty,
    estimatedTime: t.estimatedTime,
    dueDate: toDateInputValue(t.dueDate),
    reminder: toReminderInputValue(t.reminder),
    repeatType: t.repeatType,
    repeatInterval: t.repeatInterval || 1,
    repeatDays: t.repeatDays ?? [],
    subtasks: (t.subtasks ?? []).map((s) => ({ ...s })),
    stepDraft: '',
    boardId: t.boardId ?? '',
  }
}

/** Local calendar date "YYYY-MM-DD" → ISO instant of local midnight (or null). */
export function parseDueDate(input: string): string | null {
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
export function fieldsToCreateInput(v: TaskFieldsValue): NewTaskInput {
  return {
    name: v.name,
    description: v.description,
    category: v.category,
    difficulty: v.difficulty,
    estimatedTime: Math.max(0, Math.floor(v.estimatedTime) || 0),
    dueDate: parseDueDate(v.dueDate),
    reminder: parseReminder(v.reminder),
    repeatType: v.repeatType,
    boardId: v.boardId,
    repeatInterval: v.repeatType === 'every_x_days' ? Math.max(1, Math.floor(v.repeatInterval) || 1) : 0,
    repeatDays: v.repeatType === 'weekly' ? v.repeatDays : [],
    subtasks: v.subtasks
      .filter((s) => s.name.trim() !== '')
      .map((s) => ({ ...s, name: s.name.trim() })),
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
    boardId: v.boardId,
    repeatInterval: v.repeatType === 'every_x_days' ? Math.max(1, Math.floor(v.repeatInterval) || 1) : 0,
    repeatDays: v.repeatType === 'weekly' ? v.repeatDays : [],
    subtasks: v.subtasks
      // A renamed-to-blank subtask is removed, ticked or not.
      .filter((s) => s.name.trim() !== '')
      .map((s) => ({ ...s, name: s.name.trim() })),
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
