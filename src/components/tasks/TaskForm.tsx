import { useState } from 'react'
import type { Difficulty, RepeatType } from '../../types'

interface TaskFormProps {
  onSubmit: (task: {
    name: string
    description: string
    category: string
    difficulty: Difficulty
    estimatedTime: number
    dueDate: string | null
    deadline: string | null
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
  const [estimatedTime] = useState(30)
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
      estimatedTime,
      dueDate: null,
      deadline: null,
      reminder: null,
      repeatType,
      repeatInterval,
      subtasks: subtasks.map((s) => ({ ...s, isCompleted: false })),
    })
  }

  const addSubtask = () => {
    if (!subtaskInput.trim()) return
    setSubtasks([...subtasks, { name: subtaskInput.trim(), isCompleted: false, id: crypto.randomUUID() }])
    setSubtaskInput('')
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4 border rounded-lg bg-stone-800/50 border-stone-700">
      <div>
        <label className="block text-sm font-medium text-stone-300">Task Name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          placeholder="What do you need to do?"
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-stone-300">Difficulty (1-10)</label>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(Number(e.target.value) as Difficulty)}
            className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-300">Category</label>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
            placeholder="Work, Study, Health..."
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-300">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
          rows={2}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-stone-300">Repeat</label>
          <select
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
            <label className="block text-sm font-medium text-stone-300">Interval (days)</label>
            <input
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
        <label className="block text-sm font-medium text-stone-300">Subtasks</label>
        <div className="flex gap-2 mt-1">
          <input
            type="text"
            value={subtaskInput}
            onChange={(e) => setSubtaskInput(e.target.value)}
            className="flex-1 px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100"
            placeholder="Add a subtask"
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubtask())}
          />
          <button type="button" onClick={addSubtask} className="px-3 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white">
            +
          </button>
        </div>
        {subtasks.length > 0 && (
          <ul className="mt-2 space-y-1">
            {subtasks.map((s, i) => (
              <li key={i} className="flex items-center gap-2 text-sm text-stone-400">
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
