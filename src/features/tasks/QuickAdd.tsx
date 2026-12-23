import { useEffect, useMemo, useRef, useState } from 'react'
import { subscribeLaunch, takeNewTaskIntent } from '../../platform/pwa/launch'
import type { Difficulty } from '../../domain/types'
import { useTaskStore } from '../../state/taskStore'
import { fullSpectrum, spectrumFor } from '../../domain/difficulty-spectrum'
import { parseQuickAdd, type QuickParse } from '../../domain/quick-parse'
import { categoriesOf } from '../../domain/categories'
import { parseDueDate } from '../../domain/task-fields'
import { estimateLabel } from '../../domain/task-dates'
import { dayKeyToDate } from '../../domain/dates'
import { repeatLabel } from '../../domain/recurrence'

/** What the parser understood, as short chips under the field. */
function understood(p: QuickParse): string[] {
  const out: string[] = []
  if (p.dueDay) out.push(`Due ${dayKeyToDate(p.dueDay).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`)
  const est = p.estimatedTime !== null ? estimateLabel(p.estimatedTime) : null
  if (est) out.push(est)
  if (p.difficulty) out.push(`D${p.difficulty} · ${spectrumFor(p.difficulty).name}`)
  const rep = repeatLabel(p)
  if (rep) out.push(rep)
  if (p.category) out.push(p.category)
  return out
}

/**
 * Persistent quick-add row: type a name, pick a difficulty dot, hit Enter.
 * The text may carry details ("Do the laundry tomorrow 1h d3", see
 * domain/quick-parse); what was understood shows under the field.
 * Stays focused so Enter chains into the next task. Full details live in
 * the row expander / New Task form (the power path).
 */
export function QuickAdd() {
  const addTask = useTaskStore((s) => s.addTask)
  const [name, setName] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>(5)
  const inputRef = useRef<HTMLInputElement>(null)
  const tasks = useTaskStore((s) => s.tasks)
  const known = useMemo(() => categoriesOf(tasks).map((c) => c.name), [tasks])
  const parsed = useMemo(() => parseQuickAdd(name, new Date(), known), [name, known])
  const chips = understood(parsed)

  // "New task" app shortcut: land with the cursor in the name field.
  useEffect(() => {
    const focusIfAsked = () => {
      if (takeNewTaskIntent()) inputRef.current?.focus()
    }
    focusIfAsked()
    return subscribeLaunch(focusIfAsked)
  }, [])

  const submit = () => {
    const p = parseQuickAdd(name, new Date(), known)
    if (!p.name) return
    addTask({
      name: p.name,
      description: '',
      category: p.category ?? '',
      // A typed d1–d10 wins over the dots.
      difficulty: p.difficulty ?? difficulty,
      estimatedTime: p.estimatedTime ?? 0,
      dueDate: p.dueDay ? parseDueDate(p.dueDay) : null,
      reminder: null,
      repeatType: p.repeatType,
      repeatInterval: p.repeatInterval,
      subtasks: [],
    })
    setName('')
    // Keep the chain going: refocus for the next quick entry.
    inputRef.current?.focus()
  }

  return (
    <form
      aria-label="Quick add a task"
      className="flex flex-wrap items-center gap-2 p-2 bg-stone-800/50 border border-stone-700 rounded-lg"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <input
        ref={inputRef}
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Add a task… e.g. Do the laundry tomorrow 1h d3"
        aria-label="Task name"
        className="basis-full sm:basis-auto flex-1 min-w-0 px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100 placeholder:text-stone-400"
      />
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Difficulty">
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
              onClick={() => {
                setDifficulty(s.difficulty)
                inputRef.current?.focus()
              }}
              className={`w-6 h-6 sm:w-5 sm:h-5 rounded-full border-2 transition-all ${
                selected ? 'border-stone-50 scale-110' : 'border-transparent hover:border-stone-400'
              }`}
              style={{ background: s.css }}
            />
          )
        })}
      </div>
      <button
        type="submit"
        disabled={!parsed.name}
        className="ml-auto sm:ml-0 px-3 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium"
      >
        Add
      </button>
      {chips.length > 0 && (
        <p className="basis-full text-xs text-stone-400 flex flex-wrap gap-1" aria-live="polite">
          <span className="sr-only">Understood:</span>
          {chips.map((c) => (
            <span key={c} className="px-2 py-0.5 rounded-full bg-stone-900 border border-stone-700 text-stone-300">
              {c}
            </span>
          ))}
        </p>
      )}
    </form>
  )
}
