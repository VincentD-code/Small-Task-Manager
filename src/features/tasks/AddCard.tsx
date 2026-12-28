import { useState } from 'react'
import type { NewTaskInput } from '../../domain/types'
import { EntryHints, EntryOffers } from './TaskEntry'
import { useTaskEntry } from './use-task-entry'

/** "+ Add a task" at the foot of a board column. Works like Quick add. */
export function AddCard({ column, boardId, onAdd }: { column: string; boardId: string; onAdd: (inputs: NewTaskInput[]) => void }) {
  const [open, setOpen] = useState(false)
  const entry = useTaskEntry({ boardId, onPasteMany: onAdd })

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={`Add a task to ${column}`} className="mt-1.5 w-full rounded-xl px-3 py-2 text-left text-sm text-stone-400 transition-colors hover:bg-stone-700/50 hover:text-stone-50">
        + Add a task
      </button>
    )
  }
  return (
    <form
      className="mt-1.5 space-y-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        // Stays open: Enter chains into the next task.
        const input = entry.take()
        if (input) onAdd([input])
      }}
    >
      <input
        {...entry.field}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- it replaces the button just pressed
        autoFocus
        onBlur={() => entry.text.trim() === '' && setOpen(false)}
        onKeyDown={(e) => {
          entry.field.onKeyDown(e)
          if (e.key !== 'Escape' || e.defaultPrevented) return
          entry.reset()
          setOpen(false)
        }}
        aria-label={`New task in ${column}`}
        placeholder="Name, then Enter (tomorrow 1h d3)"
        className="w-full rounded-xl border border-stone-600 bg-stone-900/70 px-3 py-2 text-sm text-stone-100"
      />
      <EntryOffers entry={entry} />
      <EntryHints entry={entry} />
    </form>
  )
}
