import { useState } from 'react'
import { fullSpectrum } from '../../domain/difficulty-spectrum'
import type { Difficulty, RepeatType } from '../../domain/types'
import { newFieldSubtaskId, type TaskFieldSubtask, type TaskFieldsValue } from '../../domain/task-fields'
import { WEEK } from '../../domain/recurrence'
import { fieldInput, fieldLabel, toggleSmall } from '../../ui/styles'
import { useTaskStore } from '../../state/taskStore'
import { useCategories } from '../../state/hooks'
import { fruitGrowth } from '../../domain/growth'
import { estimateLabel } from '../../domain/task-dates'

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
  /** Why the estimate is what it is, when it was filled in. */
  estimateHint?: string
}

function NameField({ idPrefix, name, onChange }: { idPrefix: string; name: string; onChange: (name: string) => void }) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-name`} className={fieldLabel}>
        Task Name
      </label>
      <input
        id={`${idPrefix}-name`}
        type="text"
        value={name}
        onChange={(e) => onChange(e.target.value)}
        className={fieldInput}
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
      <span id={`${idPrefix}-difficulty-label`} className={fieldLabel}>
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
                selected ? 'border-stone-50 text-stone-50' : 'border-stone-700 text-stone-400 hover:border-stone-500'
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
  // Suggest the categories already in use, so "GEE" isn't typed five ways.
  const known = useCategories()
  return (
    <div>
      <label htmlFor={`${idPrefix}-category`} className={fieldLabel}>
        Category
      </label>
      <input
        id={`${idPrefix}-category`}
        type="text"
        value={category}
        onChange={(e) => onChange(e.target.value)}
        className={fieldInput}
        placeholder="Work, Study, Health..."
        list={`${idPrefix}-category-list`}
        autoComplete="off"
      />
      <datalist id={`${idPrefix}-category-list`}>
        {known.map((c) => (
          <option key={c.name} value={c.name}>
            {c.name}
          </option>
        ))}
      </datalist>
    </div>
  )
}

/** Only once there are boards to choose from. */
function BoardField({ idPrefix, boardId, onChange }: { idPrefix: string; boardId: string; onChange: (boardId: string) => void }) {
  const boards = useTaskStore((s) => s.boards)
  if (boards.length === 0) return null
  return (
    <div>
      <label htmlFor={`${idPrefix}-board`} className={fieldLabel}>
        Board
      </label>
      <select id={`${idPrefix}-board`} value={boardId} onChange={(e) => onChange(e.target.value)} className={fieldInput}>
        <option value="">None</option>
        {boards.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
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
      <label htmlFor={`${idPrefix}-description`} className={fieldLabel}>
        Description
      </label>
      <textarea
        id={`${idPrefix}-description`}
        value={description}
        onChange={(e) => onChange(e.target.value)}
        className={fieldInput}
        rows={2}
      />
    </div>
  )
}

function EstimateField({
  idPrefix,
  estimatedTime,
  hint,
  onChange,
}: {
  idPrefix: string
  estimatedTime: number
  hint?: string
  onChange: (estimatedTime: number) => void
}) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-estimate`} className={fieldLabel}>
        Est. minutes
      </label>
      <input
        id={`${idPrefix}-estimate`}
        type="number"
        min={0}
        value={estimatedTime}
        onChange={(e) => onChange(Number(e.target.value))}
        className={fieldInput}
        aria-describedby={hint ? `${idPrefix}-estimate-hint` : undefined}
      />
      {hint && (
        <p id={`${idPrefix}-estimate-hint`} className="mt-1 text-xs text-emerald-300">
          {hint}
        </p>
      )}
    </div>
  )
}

function DueDateField({ idPrefix, dueDate, onChange }: { idPrefix: string; dueDate: string; onChange: (dueDate: string) => void }) {
  return (
    <div>
      <label htmlFor={`${idPrefix}-duedate`} className={fieldLabel}>
        Due date
      </label>
      <input
        id={`${idPrefix}-duedate`}
        type="date"
        value={dueDate}
        onChange={(e) => onChange(e.target.value)}
        className={fieldInput}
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
      <label htmlFor={`${idPrefix}-reminder`} className={fieldLabel}>
        Reminder
      </label>
      <input
        id={`${idPrefix}-reminder`}
        type="datetime-local"
        value={reminder}
        onChange={(e) => onChange(e.target.value)}
        className={fieldInput}
      />
    </div>
  )
}

function RepeatFields({
  idPrefix,
  repeatType,
  repeatInterval,
  repeatDays,
  dueDate,
  onChange,
}: {
  idPrefix: string
  repeatType: RepeatType
  repeatInterval: number
  repeatDays: number[]
  dueDate: string
  onChange: (patch: { repeatType?: RepeatType; repeatInterval?: number; repeatDays?: number[] }) => void
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <label htmlFor={`${idPrefix}-repeat`} className={fieldLabel}>
          Repeat
        </label>
        <select
          id={`${idPrefix}-repeat`}
          value={repeatType}
          onChange={(e) => onChange({ repeatType: e.target.value as RepeatType })}
          className={fieldInput}
        >
          <option value="none">None</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="every_x_days">Every X Days</option>
        </select>
        {repeatType !== 'none' && <p className="mt-1 text-xs text-stone-400">Once done, it waits under Inactive and comes back fresh, with its steps unticked.</p>}
      </div>

      {repeatType === 'weekly' && (
        <div>
          <p id={`${idPrefix}-days`} className={fieldLabel}>
            On these days
          </p>
          <div role="group" aria-labelledby={`${idPrefix}-days`} className="flex flex-wrap gap-1">
            {WEEK.map((d) => {
              const on = repeatDays.includes(d.id)
              return (
                <button key={d.id} type="button" aria-pressed={on} onClick={() => onChange({ repeatDays: on ? repeatDays.filter((x) => x !== d.id) : [...repeatDays, d.id] })} className={toggleSmall(on)}>
                  {d.short}
                </button>
              )
            })}
          </div>
          <p className="mt-1 text-xs text-stone-400">
            {repeatDays.length > 0
              ? 'Fresh at 00:00 on each of these days.'
              : dueDate
                ? 'None chosen: every week on the weekday of its due date.'
                : 'None chosen: once a week on any day. It resets when Sunday ends (Monday, 00:00).'}
          </p>
        </div>
      )}

      {repeatType === 'every_x_days' && (
        <div>
          <label htmlFor={`${idPrefix}-interval`} className={fieldLabel}>
            Interval (days)
          </label>
          <input
            id={`${idPrefix}-interval`}
            type="number"
            min={1}
            value={repeatInterval}
            onChange={(e) => onChange({ repeatInterval: Number(e.target.value) })}
            className={fieldInput}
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

  const update = (id: string, patch: Partial<TaskFieldSubtask>) => {
    onChange(subtasks.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  const move = (index: number, by: -1 | 1) => {
    const to = index + by
    if (to < 0 || to >= subtasks.length) return
    const next = [...subtasks]
    ;[next[index], next[to]] = [next[to], next[index]]
    onChange(next)
  }

  const removeSubtask = (id: string) => {
    onChange(subtasks.filter((s) => s.id !== id))
  }

  return (
    <div>
      <label htmlFor={`${idPrefix}-subtask`} className={fieldLabel}>
        Subtasks
      </label>
      <div className="flex gap-2 mt-1">
        <input
          id={`${idPrefix}-subtask`}
          type="text"
          value={subtaskInput}
          onChange={(e) => setSubtaskInput(e.target.value)}
          className="flex-1 min-w-0 px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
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
          className="shrink-0 px-3 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white"
        >
          +
        </button>
      </div>
      {subtasks.length > 0 && (
        <ul className="mt-2 space-y-1" aria-label="Subtasks">
          {subtasks.map((s, i) => (
            <li key={s.id} className="flex items-center gap-2 text-sm text-stone-300">
              <input
                type="checkbox"
                checked={s.isCompleted}
                onChange={() => update(s.id, { isCompleted: !s.isCompleted })}
                aria-label={`Done: ${s.name || 'subtask'}`}
                className="accent-emerald-600"
              />
              <input
                type="text"
                value={s.name}
                onChange={(e) => update(s.id, { name: e.target.value })}
                aria-label={`Subtask ${i + 1} name`}
                className={`flex-1 min-w-0 px-2 py-1 rounded bg-stone-900 border border-stone-700 text-stone-100 ${s.isCompleted ? 'line-through text-stone-400' : ''}`}
              />
              <button
                type="button"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                aria-label={`Move subtask up: ${s.name}`}
                className="min-w-6 min-h-6 text-stone-400 hover:text-stone-100 disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === subtasks.length - 1}
                aria-label={`Move subtask down: ${s.name}`}
                className="min-w-6 min-h-6 text-stone-400 hover:text-stone-100 disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => removeSubtask(s.id)}
                aria-label={`Remove subtask: ${s.name}`}
                className="min-w-6 min-h-6 text-stone-400 hover:text-red-400"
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

/** What finishing the task will add to the tree (domain/growth). */
function GrowthNote({ difficulty, estimatedTime, subtasks }: Pick<TaskFieldsValue, 'difficulty' | 'estimatedTime' | 'subtasks'>) {
  const minutes = estimatedTime > 0 ? estimatedTime : undefined
  return (
    <p className="text-xs text-stone-400">
      Grows the tree by about <strong className="text-emerald-300">{fruitGrowth({ difficulty, minutes })}</strong>: difficulty {difficulty}
      {minutes ? ` for ${estimateLabel(minutes)}` : ', no time given'}. Longer tasks grow more; tracked time counts first.
      {subtasks.length > 0 && ` Each of its ${subtasks.length} subtasks gives its share when you tick it.`}
    </p>
  )
}

export function TaskFields({ value, onChange, idPrefix, slim, estimateHint }: TaskFieldsProps) {
  const [showMore, setShowMore] = useState(false)
  const set = (patch: Partial<TaskFieldsValue>) => onChange({ ...value, ...patch })

  if (!slim) {
    return (
      <div className="space-y-4">
        <NameField idPrefix={idPrefix} name={value.name} onChange={(name) => set({ name })} />
        <DifficultyField idPrefix={idPrefix} difficulty={value.difficulty} onChange={(difficulty) => set({ difficulty })} />
        <CategoryField idPrefix={idPrefix} category={value.category} onChange={(category) => set({ category })} />
        <BoardField idPrefix={idPrefix} boardId={value.boardId} onChange={(boardId) => set({ boardId })} />
        <DescriptionField
          idPrefix={idPrefix}
          description={value.description}
          onChange={(description) => set({ description })}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <EstimateField
            idPrefix={idPrefix}
            estimatedTime={value.estimatedTime}
            onChange={(estimatedTime) => set({ estimatedTime })}
          />
          <DueDateField idPrefix={idPrefix} dueDate={value.dueDate} onChange={(dueDate) => set({ dueDate })} />
          <ReminderField idPrefix={idPrefix} reminder={value.reminder} onChange={(reminder) => set({ reminder })} />
        </div>
        <GrowthNote difficulty={value.difficulty} estimatedTime={value.estimatedTime} subtasks={value.subtasks} />
        <RepeatFields
          idPrefix={idPrefix}
          repeatType={value.repeatType}
          repeatInterval={value.repeatInterval}
          repeatDays={value.repeatDays}
          dueDate={value.dueDate}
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <DueDateField idPrefix={idPrefix} dueDate={value.dueDate} onChange={(dueDate) => set({ dueDate })} />
        <EstimateField idPrefix={idPrefix} estimatedTime={value.estimatedTime} hint={estimateHint} onChange={(estimatedTime) => set({ estimatedTime })} />
      </div>
      <GrowthNote difficulty={value.difficulty} estimatedTime={value.estimatedTime} subtasks={value.subtasks} />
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
          <BoardField idPrefix={idPrefix} boardId={value.boardId} onChange={(boardId) => set({ boardId })} />
          <DescriptionField
            idPrefix={idPrefix}
            description={value.description}
            onChange={(description) => set({ description })}
          />
          <ReminderField idPrefix={idPrefix} reminder={value.reminder} onChange={(reminder) => set({ reminder })} />
          <RepeatFields
            idPrefix={idPrefix}
            repeatType={value.repeatType}
            repeatInterval={value.repeatInterval}
            repeatDays={value.repeatDays}
            dueDate={value.dueDate}
            onChange={set}
          />
          <SubtaskEditor idPrefix={idPrefix} subtasks={value.subtasks} onChange={(subtasks) => set({ subtasks })} />
        </div>
      )}
    </div>
  )
}
