import { parseDueDate } from '../../domain/task-fields'
import { dueLabel, estimateLabel, isOverdue } from '../../domain/task-dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import type { StepDetails as Details } from '../../domain/steps'

const chip = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 text-xs'

interface Props {
  step: Details & { isCompleted?: boolean }
  /** In the editor: a press takes the detail off. */
  onRemove?: (key: keyof Details) => void
}

/** A step's own day, time and difficulty as small chips. */
export function StepDetails({ step, onRemove }: Props) {
  const due = { dueDate: step.dueDay ? parseDueDate(step.dueDay) : null, isCompleted: step.isCompleted === true }
  const parts: { key: keyof Details; text: string | null; late?: boolean; color?: string }[] = [
    { key: 'dueDay', text: dueLabel(due), late: isOverdue(due) },
    { key: 'estimatedTime', text: estimateLabel(step.estimatedTime ?? 0) },
    { key: 'difficulty', text: step.difficulty ? `D${step.difficulty}` : null, color: step.difficulty && spectrumFor(step.difficulty).css },
  ]
  return parts.map(({ key, text, late, color }) => {
    if (!text) return null
    const look = `${chip} ${late ? 'border-red-800 bg-red-900/60 text-red-300' : 'border-stone-700 bg-stone-900/60 text-stone-300'}`
    const inside = (
      <>
        {color && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: color }} />}
        {text}
      </>
    )
    if (!onRemove) return <span key={key} className={look}>{inside}</span>
    return (
      <button key={key} type="button" className={`${look} hover:border-stone-500`} aria-label={`Remove ${text}`} title="Remove" onClick={() => onRemove(key)}>
        {inside} <span aria-hidden="true">×</span>
      </button>
    )
  })
}
