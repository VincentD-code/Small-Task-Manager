import { useEffect } from 'react'
import { subscribeLaunch, takeNewTaskIntent } from '../../platform/pwa/launch'
import type { NewTaskInput } from '../../domain/types'
import { useTaskStore } from '../../state/taskStore'
import { addTasks } from '../../state/actions'
import { fullSpectrum } from '../../domain/difficulty-spectrum'
import { withDetail } from '../../domain/quick-parse'
import { estimateLabel } from '../../domain/task-dates'
import { addDays, localDayKey } from '../../domain/dates'
import { chipOff, chipOn, iconButton } from '../../ui/styles'
import { Icon } from '../../ui/icons'
import { EntryHints, EntryOffers } from './TaskEntry'
import { useTaskEntry } from './use-task-entry'

const TIMES = [15, 30, 60, 120] as const

/**
 * Persistent quick-add row: type a name, hit Enter. The text may carry
 * details (see use-task-entry); the buttons underneath type them for you.
 * Pasting several lines adds a task per line. Stays focused so Enter chains
 * into the next task. `onMore` opens the full form with what was typed.
 */
export function QuickAdd({ onMore, moreOpen = false, boardId = '' }: { onMore?: (typed: NewTaskInput | null) => void; moreOpen?: boolean; boardId?: string }) {
  const addTask = useTaskStore((s) => s.addTask)
  const entry = useTaskEntry({ boardId, onPasteMany: addTasks })
  const { text, setText, parsed, inputRef } = entry
  const today = localDayKey(new Date())

  // "New task" app shortcut: land with the cursor in the name field.
  useEffect(() => {
    const focusIfAsked = () => {
      if (takeNewTaskIntent()) inputRef.current?.focus()
    }
    focusIfAsked()
    return subscribeLaunch(focusIfAsked)
  }, [inputRef])

  const submit = () => {
    const input = entry.take()
    if (!input) return
    addTask(input)
    // Keep the chain going: refocus for the next quick entry.
    inputRef.current?.focus()
  }

  /** A quick button: type the word, or take it back when it is already on. */
  const set = (key: 'dueDay' | 'estimatedTime', word: string, on: boolean) => {
    setText(withDetail(text, key, on ? '' : word, new Date(), entry.boards))
    inputRef.current?.focus()
  }

  return (
    <form
      aria-label="Quick add a task"
      data-tour="add"
      className="glass drawer-host rounded-3xl p-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="flex items-center gap-1">
        <input
          {...entry.field}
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
          <button type="button" onClick={() => onMore(moreOpen ? null : entry.take())} aria-expanded={moreOpen} aria-label={moreOpen ? 'Close the full form' : '+ New Task'} title={moreOpen ? 'Close the full form' : 'New task with every field'} className={iconButton}>
            <Icon name="plus" className={`h-5 w-5 transition-transform duration-300 ${moreOpen ? 'rotate-45' : ''}`} />
          </button>
        )}
      </div>
      <EntryOffers entry={entry} />
      <div className="drawer" data-open={text !== ''}>
        <div className="space-y-2 px-4 pb-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Difficulty">
            {fullSpectrum().map((s) => {
              const selected = entry.difficulty === s.difficulty
              return (
                <button
                  key={s.difficulty}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`Difficulty ${s.difficulty}: ${s.name}`}
                  title={`D${s.difficulty} · ${s.name}`}
                  onClick={() => {
                    entry.setDifficulty(s.difficulty)
                    // The dot wins over a difficulty typed earlier.
                    if (parsed.difficulty) setText(withDetail(text, 'difficulty', '', new Date(), entry.boards))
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
      <div className="px-4 pb-2 empty:hidden">
        <EntryHints entry={entry} />
      </div>
    </form>
  )
}
