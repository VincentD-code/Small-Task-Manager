import { useState } from 'react'
import { TaskFields } from './TaskFields'
import type { NewTaskInput } from '../../domain/types'
import { emptyTaskFields, fieldsToCreateInput, type TaskFieldsValue } from '../../domain/task-fields'
import { buttonPrimary } from '../../ui/styles'

interface TaskFormProps {
  onSubmit: (task: NewTaskInput) => void
  onCancel: () => void
}

export function TaskForm({ onSubmit, onCancel }: TaskFormProps) {
  const [fields, setFields] = useState<TaskFieldsValue>(emptyTaskFields)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!fields.name.trim()) return
    onSubmit(fieldsToCreateInput({ ...fields, name: fields.name.trim() }))
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4 border rounded-lg bg-stone-800/50 border-stone-700">
      <TaskFields value={fields} onChange={setFields} idPrefix="task" slim />
      <div className="flex gap-3 justify-end">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-stone-400 hover:text-stone-200">
          Cancel
        </button>
        <button type="submit" className={buttonPrimary}>
          Create Task
        </button>
      </div>
    </form>
  )
}
