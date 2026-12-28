import { useState } from 'react'
import { TaskFields } from './TaskFields'
import type { NewTaskInput } from '../../domain/types'
import { SOURCE_LABEL, suggestEstimate } from '../../domain/estimates'
import { emptyTaskFields, fieldsToCreateInput, type TaskFieldsValue } from '../../domain/task-fields'
import { useTaskStore } from '../../state/taskStore'
import { buttonPrimary, panel } from '../../ui/styles'

interface TaskFormProps {
  onSubmit: (task: NewTaskInput) => void
  onCancel: () => void
  /** The board new tasks start on. */
  boardId?: string
}

export function TaskForm({ onSubmit, onCancel, boardId = '' }: TaskFormProps) {
  const tasks = useTaskStore((s) => s.tasks)
  const [fields, setFields] = useState<TaskFieldsValue>(() => ({ ...emptyTaskFields(), boardId }))
  /** Set by hand: the name no longer changes it. */
  const [ownTime, setOwnTime] = useState(false)
  const guess = ownTime ? null : suggestEstimate(fields.name, tasks)

  const change = (next: TaskFieldsValue) => {
    if (next.estimatedTime !== fields.estimatedTime) {
      setOwnTime(true)
      setFields(next)
      return
    }
    const minutes = ownTime ? next.estimatedTime : (suggestEstimate(next.name, tasks)?.minutes ?? emptyTaskFields().estimatedTime)
    setFields({ ...next, estimatedTime: minutes })
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!fields.name.trim()) return
    onSubmit(fieldsToCreateInput({ ...fields, name: fields.name.trim() }))
  }

  return (
    <form onSubmit={handleSubmit} aria-label="New task" className={`${panel} panel-in space-y-4 p-4`}>
      <TaskFields value={fields} onChange={change} idPrefix="task" slim estimateHint={guess ? `Filled in for you: ${SOURCE_LABEL[guess.source]}` : undefined} />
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
