import { useState } from 'react'
import type { Difficulty, RepeatType } from '../../types'
import { fullSpectrum } from '../../lib/difficulty-spectrum'

function newSubtaskId(): string {
  try {
    const c = (globalThis as unknown as { crypto?: { randomUUID?: () => string } }).crypto
    if (c?.randomUUID) return c.randomUUID()
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffffff).toString(36)}`
}

interface TaskFormProps {
  onSubmit: (task: {
    name: string
    description: string
    category: string
    difficulty: Difficulty
    estimatedTime: number
    dueDate: string | null
    reminder: string | null
    repeatType: RepeatType
    repeatInterval: number
    subtasks: { name: string; isCompleted: boolean; id: string }[]
  }) => void
  onCancel: () => void
}

export function TaskForm({ onSubmit, onCancel }: TaskFormProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>(5)
  const [estimatedTime, setEstimatedTime] = useState(30)
  const [dueDate, setDueDate] = useState('')
  const [reminder, setReminder] = useState('')
  const [repeatType, setRepeatType] = useState<RepeatType>('none')
  const [repeatInterval, setRepeatInterval] = useState(1)
  const [subtaskInput, setSubtaskInput] = useState('')
  const [subtasks, setSubtasks] = useState<{ name: string; isCompleted: boolean; id: string }[]>([])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onSubmit({
      name,
      description,
      category,
      difficulty,
      estimatedTime: Math.max(0, Math.floor(estimatedTime) || 0),
      dueDate: dueDate ? new Date(`${dueDate}T00:00:00`).toISOString() : null,
      reminder: reminder ? new Date(reminder).toISOString() : null,
      repeatType,
      repeatInterval,
      subtasks: subtasks.map((s) => ({ ...s, isCompleted: false })),
    })
  }

  const addSubtask = () => {
    if (!subtaskInput.trim()) return
    setSubtasks([...subtasks, { name: subtaskInput.trim(), isCompleted: false, id: newSubtaskId() }])
    setSubtaskInput('')
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4 border rounded-lg bg-stone-800/50 border-stone-700">
      <div>
        <label htmlFor="task-name" className="block text-sm font-medium text-stone-300">Task Name</label>
        <input
          id="task-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          placeholder="What do you need to do?"
          required
        />
      </div>

      <div>
        <span id="task-difficulty-label" className="block text-sm font-medium text-stone-300">
          Difficulty — the fruit your tree grows
        </span>
        <div role="radiogroup" aria-labelledby="task-difficulty-label" className="mt-2 flex flex-wrap gap-1.5">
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
                onClick={() => setDifficulty(s.difficulty)}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-full border text-xs transition-all ${
                  selected
                    ? 'border-white text-white'
                    : 'border-stone-700 text-stone-400 hover:border-stone-500'
                }`}
                style={selected ? { background: s.css, color: '#09090b' } : undefined}
              >
                <span
                  aria-hidden="true"
                  className="inline-block w-3 h-3 rounded-full"
                  style={{ background: s.css }}
                />
                {s.difficulty} {s.name}
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <label htmlFor="task-category" className="block text-sm font-medium text-stone-300">Category</label>
        <input
          id="task-category"
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          placeholder="Work, Study, Health..."
        />
      </div>

      <div>
        <label htmlFor="task-description" className="block text-sm font-medium text-stone-300">Description</label>
        <textarea
          id="task-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          rows={2}
        />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label htmlFor="task-estimate" className="block text-sm font-medium text-stone-300">Est. minutes</label>
          <input
            id="task-estimate"
            type="number"
            min={0}
            value={estimatedTime}
            onChange={(e) => setEstimatedTime(Number(e.target.value))}
            className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          />
        </div>
        <div>
          <label htmlFor="task-duedate" className="block text-sm font-medium text-stone-300">Due date</label>
          <input
            id="task-duedate"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          />
        </div>
        <div>
          <label htmlFor="task-reminder" className="block text-sm font-medium text-stone-300">Reminder</label>
          <input
            id="task-reminder"
            type="datetime-local"
            value={reminder}
            onChange={(e) => setReminder(e.target.value)}
            className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="task-repeat" className="block text-sm font-medium text-stone-300">Repeat</label>
          <select
            id="task-repeat"
            value={repeatType}
            onChange={(e) => setRepeatType(e.target.value as RepeatType)}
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
            <label htmlFor="task-interval" className="block text-sm font-medium text-stone-300">Interval (days)</label>
            <input
              id="task-interval"
              type="number"
              min={1}
              value={repeatInterval}
              onChange={(e) => setRepeatInterval(Number(e.target.value))}
              className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
            />
          </div>
        )}
      </div>

      <div>
        <label htmlFor="task-subtask" className="block text-sm font-medium text-stone-300">Subtasks</label>
        <div className="flex gap-2 mt-1">
          <input
            id="task-subtask"
            type="text"
            value={subtaskInput}
            onChange={(e) => setSubtaskInput(e.target.value)}
            className="flex-1 px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
            placeholder="Add a subtask"
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubtask())}
          />
          <button type="button" onClick={addSubtask} aria-label="Add subtask" className="px-3 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white">
            +
          </button>
        </div>
        {subtasks.length > 0 && (
          <ul className="mt-2 space-y-1">
            {subtasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm text-stone-400">
                <span>•</span> {s.name}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex gap-3 justify-end">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-stone-400 hover:text-stone-200">
          Cancel
        </button>
        <button type="submit" className="px-4 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white">
          Create Task
        </button>
      </div>
    </form>
  )
}
