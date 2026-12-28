import { useEffect, useMemo, useRef, useState } from 'react'
import { subscribeLaunch, takeNewTaskIntent } from '../../platform/pwa/launch'
import type { Difficulty } from '../../domain/types'
import { useTaskStore } from '../../state/taskStore'
import { fullSpectrum, spectrumFor } from '../../domain/difficulty-spectrum'
import { parseQuickAdd, quickTaskInput, type QuickParse } from '../../domain/quick-parse'
import { categoriesOf } from '../../domain/categories'
import { estimateLabel } from '../../domain/task-dates'
import { dayKeyToDate } from '../../domain/dates'
import { repeatLabel } from '../../domain/recurrence'
import { iconButton } from '../../ui/styles'
import { Icon } from '../../ui/icons'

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
export function QuickAdd({ onMore, moreOpen = false }: { onMore?: () => void; moreOpen?: boolean }) {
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
    addTask(quickTaskInput(p, difficulty))
    setName('')
    // Keep the chain going: refocus for the next quick entry.
    inputRef.current?.focus()
  }

  return (
    <form
      aria-label="Quick add a task"
      className="glass drawer-host rounded-3xl p-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="flex items-center gap-1">
      <input
        ref={inputRef}
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Add a task… e.g. Do the laundry tomorrow 1h d3"
        aria-label="Task name"
        className="min-w-0 flex-1 rounded-full bg-transparent px-4 py-2 text-stone-50 placeholder:text-stone-400 focus-visible:outline-none"
      />
      <button
        type="submit"
        disabled={!parsed.name}
        className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-600 active:scale-95 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
      >
        Add
      </button>
      {onMore && (
        <button type="button" onClick={onMore} aria-expanded={moreOpen} aria-label={moreOpen ? 'Close the full form' : '+ New Task'} title={moreOpen ? 'Close the full form' : 'New task with every field'} className={iconButton}>
          <Icon name="plus" className={`h-5 w-5 transition-transform duration-300 ${moreOpen ? 'rotate-45' : ''}`} />
        </button>
      )}
      </div>
      <div className="drawer" data-open={name !== ''}>
        <div>
      <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2 pt-1" role="radiogroup" aria-label="Difficulty">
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
        </div>
      </div>
      {chips.length > 0 && (
        <p className="flex flex-wrap gap-1 px-4 pb-2 text-xs text-stone-400" aria-live="polite">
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
