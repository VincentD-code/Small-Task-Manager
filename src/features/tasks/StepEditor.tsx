import { stepFromText, linesOf, renamedStep, stepsFromText } from '../../domain/typed-details'
import type { TaskFieldSubtask } from '../../domain/task-fields'
import { fieldInput, fieldLabel } from '../../ui/styles'
import { StepDetails } from './StepDetails'

interface Props {
  idPrefix: string
  steps: TaskFieldSubtask[]
  draft: string
  onChange: (steps: TaskFieldSubtask[], draft: string) => void
}

/** A task's steps: add (with typed details, or a pasted list), rename, tick, order, remove. */
export function StepEditor({ idPrefix, steps, draft, onChange }: Props) {
  const typed = stepFromText(draft, new Date())
  const add = (text: string) => {
    const added = stepsFromText(text, new Date())
    if (added.length > 0) onChange([...steps, ...added], '')
  }
  const update = (id: string, change: (s: TaskFieldSubtask) => TaskFieldSubtask) => onChange(steps.map((s) => (s.id === id ? change(s) : s)), draft)
  const move = (index: number, by: -1 | 1) => {
    const next = [...steps]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    onChange(next, draft)
  }
  /** Read what was typed in a name. A cleared one stays until Save, which drops it. */
  const settle = (s: TaskFieldSubtask) => {
    if (s.was === undefined) return
    const { was, ...step } = s
    update(s.id, () => (step.name.trim() === '' ? s : renamedStep(step, was, step.name, new Date())))
  }
  const small = 'min-w-6 min-h-6 text-stone-400 hover:text-stone-100 disabled:opacity-30'

  return (
    <div>
      <label htmlFor={`${idPrefix}-subtask`} className={fieldLabel}>
        Steps
      </label>
      <div className="flex gap-2 mt-1">
        <input
          id={`${idPrefix}-subtask`}
          type="text"
          value={draft}
          onChange={(e) => onChange(steps, e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            add(draft)
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text')
            if (linesOf(pasted).length < 2) return
            e.preventDefault()
            add(pasted)
          }}
          aria-describedby={`${idPrefix}-subtask-hint`}
          autoComplete="off"
          className={`${fieldInput} mt-0 min-w-0 flex-1`}
          placeholder="e.g. First draft friday 2h d6"
        />
        <button type="button" onClick={() => add(draft)} aria-label="Add step" className="shrink-0 px-3 py-2 bg-emerald-700 rounded-xl hover:bg-emerald-600 text-white">
          +
        </button>
      </div>
      <p id={`${idPrefix}-subtask-hint`} className="mt-1 flex min-h-5 flex-wrap items-center gap-1 text-xs text-stone-400" aria-live="polite">
        {typed && (typed.dueDay || typed.estimatedTime || typed.difficulty) ? <StepDetails step={typed} /> : 'A day, a time and a difficulty (d1 to d10) are read from the text, like in Add a task.'}
      </p>
      {steps.length > 0 && (
        <ul className="mt-2 space-y-1" aria-label="Steps">
          {steps.map((s, i) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm text-stone-300">
              <input type="checkbox" checked={s.isCompleted} onChange={() => update(s.id, (x) => ({ ...x, isCompleted: !x.isCompleted }))} aria-label={`Done: ${s.name || 'step'}`} className="accent-emerald-600" />
              <input
                type="text"
                value={s.name}
                onChange={(e) => update(s.id, (x) => ({ ...x, name: e.target.value, was: x.was ?? x.name }))}
                onBlur={() => settle(s)}
                aria-label={`Step ${i + 1} name`}
                className={`flex-1 min-w-32 px-2 py-1 rounded-lg bg-stone-900 border border-stone-700 text-stone-100 ${s.isCompleted ? 'line-through text-stone-400' : ''}`}
              />
              <StepDetails step={s} onRemove={(key) => update(s.id, ({ [key]: _gone, ...x }) => x as TaskFieldSubtask)} />
              <span className="flex">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move step up: ${s.name}`} className={small}>
                  ↑
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === steps.length - 1} aria-label={`Move step down: ${s.name}`} className={small}>
                  ↓
                </button>
                <button type="button" onClick={() => onChange(steps.filter((x) => x.id !== s.id), draft)} aria-label={`Remove step: ${s.name}`} className="min-w-6 min-h-6 text-stone-400 hover:text-red-400">
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
