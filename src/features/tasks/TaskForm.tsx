import { useState } from 'react'
import { TaskFields } from './TaskFields'
import type { NewTaskInput } from '../../domain/types'
import { SOURCE_LABEL } from '../../domain/estimates'
import { estimateForSteps } from '../../domain/steps'
import { emptyTaskFields, fieldsToCreateInput, taskToFields, type TaskFieldsValue } from '../../domain/task-fields'
import { finishFields, readNameField } from '../../domain/typed-details'
import { useNameContext, useSuggestTime } from '../../state/hooks'
import { buttonPrimary, panel } from '../../ui/styles'

interface TaskFormProps {
  onSubmit: (task: NewTaskInput) => void
  onCancel: () => void
  /** The board new tasks start on. */
  boardId?: string
  /** What was already typed in quick add. */
  initial?: NewTaskInput | null
}

export function TaskForm({ onSubmit, onCancel, boardId = '', initial = null }: TaskFormProps) {
  const suggestTime = useSuggestTime()
  const context = useNameContext()
  const [fields, setFields] = useState<TaskFieldsValue>(() => (initial ? taskToFields(initial) : { ...emptyTaskFields(), boardId }))
  /** Set by hand: the name no longer changes it. */
  const [ownTime, setOwnTime] = useState((initial?.estimatedTime ?? 0) > 0)
  const guess = ownTime ? null : suggestTime(fields.name)

  /** With the time filled in for its name, unless there is one already. */
  const suggested = (next: TaskFieldsValue, own: boolean) => (own ? next : { ...next, estimatedTime: estimateForSteps(suggestTime(next.name)?.minutes ?? 0, next.subtasks) })
  const change = (next: TaskFieldsValue) => {
    const own = ownTime || next.estimatedTime !== fields.estimatedTime
    setOwnTime(own)
    setFields(suggested(next, own))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const done = finishFields(fields, '', context())
    if (!done.name.trim()) return
    onSubmit(fieldsToCreateInput({ ...done, name: done.name.trim() }))
  }

  return (
    <form onSubmit={handleSubmit} aria-label="New task" className={`${panel} panel-in space-y-4 p-4`}>
      <TaskFields value={fields} onChange={change} idPrefix="task" slim onNameDone={() => change(readNameField(fields, '', context()))} estimateHint={guess ? `Filled in for you: ${SOURCE_LABEL[guess.source]}` : undefined} />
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
