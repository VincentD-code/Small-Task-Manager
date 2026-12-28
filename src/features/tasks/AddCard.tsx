import { useMemo, useState } from 'react'
import { SOURCE_LABEL, suggestEstimate } from '../../domain/estimates'
import { parseQuickAdd, quickTaskInput } from '../../domain/quick-parse'
import { estimateLabel } from '../../domain/task-dates'
import type { NewTaskInput } from '../../domain/types'
import { useCategories } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'

/** "+ Add a task" at the foot of a board column. Reads the same details as Quick add. */
export function AddCard({ column, onAdd }: { column: string; onAdd: (input: NewTaskInput) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  /** The name whose suggested time was turned down. */
  const [declined, setDeclined] = useState<string | null>(null)
  const tasks = useTaskStore((s) => s.tasks)
  const boards = useTaskStore((s) => s.boards)
  const categories = useCategories()
  const parsed = useMemo(() => parseQuickAdd(text, new Date(), categories.map((c) => c.name), boards), [text, categories, boards])
  const guess = useMemo(() => (parsed.name && parsed.estimatedTime === null ? suggestEstimate(parsed.name, tasks) : null), [parsed, tasks])
  const suggestion = guess && declined !== parsed.name ? guess : null

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={`Add a task to ${column}`} className="mt-1.5 w-full rounded-xl px-3 py-2 text-left text-sm text-stone-400 transition-colors hover:bg-stone-700/50 hover:text-stone-50">
        + Add a task
      </button>
    )
  }
  return (
    <form
      className="mt-1.5 space-y-1"
      onSubmit={(e) => {
        e.preventDefault()
        if (!parsed.name) return
        onAdd(quickTaskInput(parsed, 5, suggestion?.minutes ?? 0))
        // Stays open: Enter chains into the next task.
        setText('')
        setDeclined(null)
      }}
    >
      <input
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- it replaces the button just pressed
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() === '' && setOpen(false)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          setText('')
          setOpen(false)
        }}
        aria-label={`New task in ${column}`}
        placeholder="Name, then Enter (tomorrow 1h d3)"
        autoComplete="off"
        className="w-full rounded-xl border border-stone-600 bg-stone-900/70 px-3 py-2 text-sm text-stone-100"
      />
      {suggestion && (
        <p className="flex items-center gap-1 px-1 text-xs text-emerald-300">
          About {estimateLabel(suggestion.minutes)}, {SOURCE_LABEL[suggestion.source]}
          <button type="button" aria-label="Don't use this time" title="Don't use this time" onClick={() => setDeclined(parsed.name)} className="h-5 w-5 rounded-full leading-none hover:bg-stone-700">
            ×
          </button>
        </p>
      )}
    </form>
  )
}
