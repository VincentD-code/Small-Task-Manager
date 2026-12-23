import { useState } from 'react'
import { TaskFields } from './TaskFields'
import { emptyTaskFields, fieldsToCreateInput, type TaskFieldsValue } from '../../domain/task-fields'

interface TaskFormProps {
  onSubmit: (task: {
    name: string
    description: string
    category: string
    difficulty: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
    estimatedTime: number
    dueDate: string | null
    reminder: string | null
    repeatType: 'none' | 'daily' | 'weekly' | 'monthly' | 'every_x_days'
    repeatInterval: number
    subtasks: { name: string; isCompleted: boolean; id: string }[]
  }) => void
  onCancel: () => void
}

export function TaskForm({ onSubmit, onCancel }: TaskFormProps) {
  const [fields, setFields] = useState<TaskFieldsValue>(emptyTaskFields)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!fields.name.trim()) return
    onSubmit(fieldsToCreateInput({ ...fields, name: fields.name.trim() }) as Parameters<typeof onSubmit>[0])
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4 border rounded-lg bg-stone-800/50 border-stone-700">
      <TaskFields value={fields} onChange={setFields} idPrefix="task" slim />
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
