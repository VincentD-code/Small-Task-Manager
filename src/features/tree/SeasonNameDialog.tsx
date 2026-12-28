import { useState } from 'react'
import { MAX_GOAL_NAME, type SeasonGoal } from '../../domain/season-goal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { fieldInput, fieldLabel } from '../../ui/styles'

export function SeasonNameField({ id, label, value, onChange, onEnter, placeholder = 'e.g. Exam block, Spring cleaning, Moving house', focusFirst = false }: { id: string; label: string; value: string; onChange: (name: string) => void; onEnter?: () => void; placeholder?: string; focusFirst?: boolean }) {
  return (
    <div className="text-left">
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      <input
        id={id}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- only in the dialog opened to type a name
        autoFocus={focusFirst}
        type="text"
        value={value}
        maxLength={MAX_GOAL_NAME}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) onEnter?.()
        }}
        className={fieldInput}
      />
    </div>
  )
}

interface Props {
  generation: number
  goal: SeasonGoal | null | undefined
  /** A past season has no end day left to plan. */
  past?: boolean
  onSave: (goal: SeasonGoal) => void
  onClose: () => void
}

/** Name a season, the current one or any past one. */
export function SeasonNameDialog({ generation, goal, past = false, onSave, onClose }: Props) {
  const [name, setName] = useState(goal?.name ?? '')
  const [endDay, setEndDay] = useState(goal?.endDay ?? '')
  const save = () => {
    onSave({ name, endDay: endDay || null })
    onClose()
  }
  return (
    <ConfirmDialog
      title={`Name season ${generation + 1}`}
      summary={past ? 'Its name shows in the Grove and in Stats. Leave it empty for just the number.' : 'Name it after what it is for. The name shows here, in the Grove and in Stats. Nothing ends on its own.'}
      confirmLabel="Save"
      onConfirm={save}
      onCancel={onClose}
    >
      <div className="space-y-3">
        <SeasonNameField id="season-name" label="Name" value={name} onChange={setName} onEnter={save} focusFirst />
        {!past && (
          <div className="text-left">
            <label htmlFor="season-goal-end" className={fieldLabel}>
              Ends on (optional)
            </label>
            <input id="season-goal-end" type="date" value={endDay} onChange={(e) => setEndDay(e.target.value)} className={fieldInput} />
          </div>
        )}
      </div>
    </ConfirmDialog>
  )
}
