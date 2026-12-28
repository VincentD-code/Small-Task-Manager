import { useEffect, useMemo, useRef, useState } from 'react'
import { subscribeLaunch, takeNewTaskIntent } from '../../platform/pwa/launch'
import type { Difficulty, NewTaskInput } from '../../domain/types'
import { useTaskStore } from '../../state/taskStore'
import { addTasks } from '../../state/actions'
import { fullSpectrum, spectrumFor } from '../../domain/difficulty-spectrum'
import { parseQuickAdd, quickTaskInput, withDetail, type QuickParse } from '../../domain/quick-parse'
import { SOURCE_LABEL, suggestEstimate } from '../../domain/estimates'
import { useCategories } from '../../state/hooks'
import { estimateLabel } from '../../domain/task-dates'
import { addDays, dayKeyToDate, localDayKey } from '../../domain/dates'
import { repeatLabel } from '../../domain/recurrence'
import { newFieldSubtaskId } from '../../domain/task-fields'
import { iconButton } from '../../ui/styles'
import { Icon } from '../../ui/icons'

/** A pasted list longer than this is cut (it is most likely not a task list). */
const MAX_PASTED = 100
const TIMES = [15, 30, 60, 120] as const
const chip = 'rounded-full border px-2 py-0.5 text-xs transition-colors'
const chipOff = `${chip} border-stone-700 bg-stone-900/60 text-stone-300 hover:border-stone-500 hover:text-stone-50`
const chipOn = `${chip} border-emerald-600 bg-emerald-900/50 text-emerald-100`

/** What the parser understood, as short chips under the field. */
function understood(p: QuickParse, boardName: string | undefined): string[] {
  const out: string[] = []
  if (p.dueDay) out.push(`Due ${dayKeyToDate(p.dueDay).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`)
  const est = p.estimatedTime !== null ? estimateLabel(p.estimatedTime) : null
  if (est) out.push(est)
  if (p.difficulty) out.push(`D${p.difficulty} · ${spectrumFor(p.difficulty).name}`)
  const rep = repeatLabel(p)
  if (rep) out.push(rep)
  if (p.category) out.push(p.category)
  if (boardName) out.push(`Board: ${boardName}`)
  return out
}

/**
 * Persistent quick-add row: type a name, hit Enter. The text may carry
 * details ("Do the laundry tomorrow 1h d3", see domain/quick-parse); the
 * buttons underneath type them for you, and a time is suggested when none is
 * given. Pasting several lines adds a task per line. Stays focused so Enter
 * chains into the next task. `boardId` is where new tasks go.
 */
export function QuickAdd({ onMore, moreOpen = false, boardId = '' }: { onMore?: () => void; moreOpen?: boolean; boardId?: string }) {
  const addTask = useTaskStore((s) => s.addTask)
  const [name, setName] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>(5)
  /** The name whose suggested time was turned down. */
  const [declined, setDeclined] = useState<string | null>(null)
  const [withSteps, setWithSteps] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const tasks = useTaskStore((s) => s.tasks)
  const boards = useTaskStore((s) => s.boards)
  const categories = useCategories()
  const known = useMemo(() => categories.map((c) => c.name), [categories])
  const parsed = useMemo(() => parseQuickAdd(name, new Date(), known, boards), [name, known, boards])
  const guess = useMemo(() => (parsed.name && parsed.estimatedTime === null ? suggestEstimate(parsed.name, tasks) : null), [parsed, tasks])
  const suggestion = guess && declined !== parsed.name ? guess : null
  const steps = guess?.steps ?? []
  const board = boards.find((b) => b.id === (parsed.boardId ?? boardId))
  const chips = understood(parsed, name !== '' ? board?.name : undefined)
  const today = localDayKey(new Date())

  // "New task" app shortcut: land with the cursor in the name field.
  useEffect(() => {
    const focusIfAsked = () => {
      if (takeNewTaskIntent()) inputRef.current?.focus()
    }
    focusIfAsked()
    return subscribeLaunch(focusIfAsked)
  }, [])

  const toInput = (p: QuickParse, minutes: number): NewTaskInput => ({ ...quickTaskInput(p, difficulty, minutes), boardId: p.boardId ?? boardId })

  const submit = () => {
    if (!parsed.name) return
    const input = toInput(parsed, suggestion?.minutes ?? 0)
    if (withSteps) input.subtasks = steps.map((s) => ({ id: newFieldSubtaskId(), name: s, isCompleted: false }))
    addTask(input)
    setName('')
    setDeclined(null)
    setWithSteps(false)
    // Keep the chain going: refocus for the next quick entry.
    inputRef.current?.focus()
  }

  const paste = (e: React.ClipboardEvent) => {
    const lines = e.clipboardData
      .getData('text')
      .split(/\r?\n/)
      // List marks and tick boxes are not part of the name.
      .map((l) => l.replace(/^\s*(?:[-*•–]\s+|\d+[.)]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim())
      .filter(Boolean)
      .slice(0, MAX_PASTED)
    if (lines.length < 2) return
    e.preventDefault()
    addTasks(
      lines
        .map((l) => parseQuickAdd(l, new Date(), known, boards))
        .filter((p) => p.name)
        .map((p) => toInput(p, suggestEstimate(p.name, tasks)?.minutes ?? 0)),
    )
  }

  /** A quick button: type the word, or take it back when it is already on. */
  const set = (key: 'dueDay' | 'estimatedTime', word: string, on: boolean) => {
    setName(withDetail(name, key, on ? '' : word))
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
          onPaste={paste}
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
        <div className="space-y-2 px-4 pb-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Difficulty">
            {fullSpectrum().map((s) => {
              const selected = (parsed.difficulty ?? difficulty) === s.difficulty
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
                    // The dot wins over a difficulty typed earlier.
                    if (parsed.difficulty) setName(withDetail(name, 'difficulty', ''))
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
          {parsed.name !== '' && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <div role="group" aria-label="Due" className="flex flex-wrap gap-1">
                {[
                  { label: 'Today', word: 'today', day: today },
                  { label: 'Tomorrow', word: 'tomorrow', day: addDays(today, 1) },
                  { label: 'In a week', word: 'in 7 days', day: addDays(today, 7) },
                ].map((d) => (
                  <button key={d.word} type="button" aria-pressed={parsed.dueDay === d.day} onClick={() => set('dueDay', d.word, parsed.dueDay === d.day)} className={parsed.dueDay === d.day ? chipOn : chipOff}>
                    {d.label}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Time needed" className="flex flex-wrap gap-1">
                {TIMES.map((m) => (
                  <button key={m} type="button" aria-pressed={parsed.estimatedTime === m} onClick={() => set('estimatedTime', m < 60 ? `${m}min` : `${m / 60}h`, parsed.estimatedTime === m)} className={parsed.estimatedTime === m ? chipOn : chipOff}>
                    {estimateLabel(m)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {(chips.length > 0 || suggestion || steps.length > 0) && (
        <div className="flex flex-wrap items-center gap-1 px-4 pb-2 text-xs text-stone-400" aria-live="polite">
          <span className="sr-only">Understood:</span>
          {chips.map((c) => (
            <span key={c} className="px-2 py-0.5 rounded-full bg-stone-900 border border-stone-700 text-stone-300">
              {c}
            </span>
          ))}
          {suggestion && (
            <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-emerald-600 bg-emerald-900/30 py-0.5 pl-2 pr-1 text-emerald-100">
              About {estimateLabel(suggestion.minutes)}, {SOURCE_LABEL[suggestion.source]}
              <button type="button" aria-label="Don't use this time" title="Don't use this time" onClick={() => setDeclined(parsed.name)} className="h-4 w-4 rounded-full leading-none hover:bg-emerald-800">
                ×
              </button>
            </span>
          )}
          {steps.length > 0 && (
            <button type="button" aria-pressed={withSteps} title={steps.join(' · ')} onClick={() => setWithSteps(!withSteps)} className={withSteps ? chipOn : chipOff}>
              {withSteps ? `${steps.length} steps added` : `+ ${steps.length} steps`}
            </button>
          )}
        </div>
      )}
    </form>
  )
}
