import { useState } from 'react'
import type { Difficulty, RepeatType, Task, TaskUpdate } from '../../types'
import { fullSpectrum } from '../../lib/difficulty-spectrum'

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

interface TaskFieldsProps {
  value: TaskFieldsValue
  onChange: (next: TaskFieldsValue) => void
  /** Prefix for label/input ids so create + expanded editors never collide. */
  idPrefix: string
  /**
   * Slim create-mode: Name + difficulty + due date up front, everything else
   * behind a "More options" disclosure. The row editor stays full — its
   * chevron is already the disclosure.
   */
  slim?: boolean
}

function NameField({ idPrefix, name, onChange }: { idPrefix: string; name: string; onChange: (name: string) => void }) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-name`} className="block text-sm font-medium text-stone-300">
        Task Name
      </label>
      <input
        id={`${idPrefix}-name`}
        type="text"
        value={name}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
        placeholder="What do you need to do?"
      />
    </div>
  )
}

function DifficultyField({
  idPrefix,
  difficulty,
  onChange,
}: {
  idPrefix: string
  difficulty: Difficulty
  onChange: (difficulty: Difficulty) => void
}) {
  return (
    <div>
      <span id={`${idPrefix}-difficulty-label`} className="block text-sm font-medium text-stone-300">
        Difficulty — the fruit your tree grows
      </span>
      <div role="radiogroup" aria-labelledby={`${idPrefix}-difficulty-label`} className="mt-2 flex flex-wrap gap-1.5">
        {fullSpectrum().map((s) => {
          const selected = difficulty === s.difficulty
          return (
            <button
              key={s.difficulty}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`Difficulty ${s.difficulty}: ${s.name}`}
              title={`D${s.difficulty} · ${s.name}`}
              onClick={() => onChange(s.difficulty)}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-full border text-xs transition-all ${
                selected ? 'border-white text-white' : 'border-stone-700 text-stone-400 hover:border-stone-500'
              }`}
              style={selected ? { background: s.css, color: '#09090b' } : undefined}
            >
              <span aria-hidden="true" className="inline-block w-3 h-3 rounded-full" style={{ background: s.css }} />
              {s.difficulty} {s.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function CategoryField({
  idPrefix,
  category,
  onChange,
}: {
  idPrefix: string
  category: string
  onChange: (category: string) => void
}) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-category`} className="block text-sm font-medium text-stone-300">
        Category
      </label>
      <input
        id={`${idPrefix}-category`}
        type="text"
        value={category}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
        placeholder="Work, Study, Health..."
      />
    </div>
  )
}

function DescriptionField({
  idPrefix,
  description,
  onChange,
}: {
  idPrefix: string
  description: string
  onChange: (description: string) => void
}) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-description`} className="block text-sm font-medium text-stone-300">
        Description
      </label>
      <textarea
        id={`${idPrefix}-description`}
        value={description}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
        rows={2}
      />
    </div>
  )
}

function EstimateField({
  idPrefix,
  estimatedTime,
  onChange,
}: {
  idPrefix: string
  estimatedTime: number
  onChange: (estimatedTime: number) => void
}) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-estimate`} className="block text-sm font-medium text-stone-300">
        Est. minutes
      </label>
      <input
        id={`${idPrefix}-estimate`}
        type="number"
        min={0}
        value={estimatedTime}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
      />
    </div>
  )
}

function DueDateField({ idPrefix, dueDate, onChange }: { idPrefix: string; dueDate: string; onChange: (dueDate: string) => void }) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-duedate`} className="block text-sm font-medium text-stone-300">
        Due date
      </label>
      <input
        id={`${idPrefix}-duedate`}
        type="date"
        value={dueDate}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
      />
    </div>
  )
}

function ReminderField({
  idPrefix,
  reminder,
  onChange,
}: {
  idPrefix: string
  reminder: string
  onChange: (reminder: string) => void
}) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-reminder`} className="block text-sm font-medium text-stone-300">
        Reminder
      </label>
      <input
        id={`${idPrefix}-reminder`}
        type="datetime-local"
        value={reminder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
      />
    </div>
  )
}

function RepeatFields({
  idPrefix,
  repeatType,
  repeatInterval,
  onChange,
}: {
  idPrefix: string
  repeatType: RepeatType
  repeatInterval: number
  onChange: (patch: { repeatType?: RepeatType; repeatInterval?: number }) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label htmlFor={`${idPrefix}-repeat`} className="block text-sm font-medium text-stone-300">
          Repeat
        </label>
        <select
          id={`${idPrefix}-repeat`}
          value={repeatType}
          onChange={(e) => onChange({ repeatType: e.target.value as RepeatType })}
          className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
        >
          <option value="none">None</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="every_x_days">Every X Days</option>
        </select>
      </div>

      {repeatType === 'every_x_days' && (
        <div>
          <label htmlFor={`${idPrefix}-interval`} className="block text-sm font-medium text-stone-300">
            Interval (days)
          </label>
          <input
            id={`${idPrefix}-interval`}
            type="number"
            min={1}
            value={repeatInterval}
            onChange={(e) => onChange({ repeatInterval: Number(e.target.value) })}
            className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          />
        </div>
      )}
    </div>
  )
}

function SubtaskEditor({
  idPrefix,
  subtasks,
  onChange,
}: {
  idPrefix: string
  subtasks: TaskFieldSubtask[]
  onChange: (subtasks: TaskFieldSubtask[]) => void
}) {
  const [subtaskInput, setSubtaskInput] = useState('')

  const addSubtask = () => {
    if (!subtaskInput.trim()) return
    onChange([...subtasks, { name: subtaskInput.trim(), isCompleted: false, id: newFieldSubtaskId() }])
    setSubtaskInput('')
  }

  const removeSubtask = (id: string) => {
    onChange(subtasks.filter((s) => s.id !== id))
  }

  return (
    <div>
      <label htmlFor={`${idPrefix}-subtask`} className="block text-sm font-medium text-stone-300">
        Subtasks
      </label>
      <div className="flex gap-2 mt-1">
        <input
          id={`${idPrefix}-subtask`}
          type="text"
          value={subtaskInput}
          onChange={(e) => setSubtaskInput(e.target.value)}
          className="flex-1 px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          placeholder="Add a subtask"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addSubtask()
            }
          }}
        />
        <button
          type="button"
          onClick={addSubtask}
          aria-label="Add subtask"
          className="px-3 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white"
        >
          +
        </button>
      </div>
      {subtasks.length > 0 && (
        <ul className="mt-2 space-y-1">
          {subtasks.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-sm text-stone-400">
              <span aria-hidden="true">•</span>
              <span className="flex-1">{s.name}</span>
              <button
                type="button"
                onClick={() => removeSubtask(s.id)}
                aria-label={`Remove subtask: ${s.name}`}
                className="text-stone-500 hover:text-red-400"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function TaskFields({ value, onChange, idPrefix, slim }: TaskFieldsProps) {
  const [showMore, setShowMore] = useState(false)
  const set = (patch: Partial<TaskFieldsValue>) => onChange({ ...value, ...patch })

  if (!slim) {
    return (
      <div className="space-y-4">
        <NameField idPrefix={idPrefix} name={value.name} onChange={(name) => set({ name })} />
        <DifficultyField idPrefix={idPrefix} difficulty={value.difficulty} onChange={(difficulty) => set({ difficulty })} />
        <CategoryField idPrefix={idPrefix} category={value.category} onChange={(category) => set({ category })} />
        <DescriptionField
          idPrefix={idPrefix}
          description={value.description}
          onChange={(description) => set({ description })}
        />
        <div className="grid grid-cols-3 gap-4">
          <EstimateField
            idPrefix={idPrefix}
            estimatedTime={value.estimatedTime}
            onChange={(estimatedTime) => set({ estimatedTime })}
          />
          <DueDateField idPrefix={idPrefix} dueDate={value.dueDate} onChange={(dueDate) => set({ dueDate })} />
          <ReminderField idPrefix={idPrefix} reminder={value.reminder} onChange={(reminder) => set({ reminder })} />
        </div>
        <RepeatFields
          idPrefix={idPrefix}
          repeatType={value.repeatType}
          repeatInterval={value.repeatInterval}
          onChange={set}
        />
        <SubtaskEditor idPrefix={idPrefix} subtasks={value.subtasks} onChange={(subtasks) => set({ subtasks })} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <NameField idPrefix={idPrefix} name={value.name} onChange={(name) => set({ name })} />
      <DifficultyField idPrefix={idPrefix} difficulty={value.difficulty} onChange={(difficulty) => set({ difficulty })} />
      <DueDateField idPrefix={idPrefix} dueDate={value.dueDate} onChange={(dueDate) => set({ dueDate })} />
      <button
        type="button"
        aria-expanded={showMore}
        aria-controls={`${idPrefix}-more`}
        onClick={() => setShowMore((v) => !v)}
        className="text-sm text-stone-400 hover:text-stone-200 focus-visible:outline-2 focus-visible:outline-emerald-500 rounded"
      >
        {showMore ? 'Fewer options' : 'More options'}{' '}
        <span aria-hidden="true" className={`inline-block transition-transform ${showMore ? 'rotate-180' : ''}`}>
          ▾
        </span>
      </button>
      {showMore && (
        <div id={`${idPrefix}-more`} className="space-y-4">
          <CategoryField idPrefix={idPrefix} category={value.category} onChange={(category) => set({ category })} />
          <DescriptionField
            idPrefix={idPrefix}
            description={value.description}
            onChange={(description) => set({ description })}
          />
          <div className="grid grid-cols-2 gap-4">
            <EstimateField
              idPrefix={idPrefix}
              estimatedTime={value.estimatedTime}
              onChange={(estimatedTime) => set({ estimatedTime })}
            />
            <ReminderField idPrefix={idPrefix} reminder={value.reminder} onChange={(reminder) => set({ reminder })} />
          </div>
          <RepeatFields
            idPrefix={idPrefix}
            repeatType={value.repeatType}
            repeatInterval={value.repeatInterval}
            onChange={set}
          />
          <SubtaskEditor idPrefix={idPrefix} subtasks={value.subtasks} onChange={(subtasks) => set({ subtasks })} />
        </div>
      )}
    </div>
  )
}
