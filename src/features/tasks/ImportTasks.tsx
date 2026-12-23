import { useEffect, useRef, useState } from 'react'
import { useTaskStore } from '../../state/taskStore'
import { MAX_JSON_FILE_BYTES } from '../../state/persist'
import { parseTaskImport, planTaskImport, summarizeImportPlan, type ImportPlan, type ParsedImport } from '../../domain/task-import'

interface Props {
  /** Shown in the header's role="alert" line. */
  onError: (message: string | null) => void
  /** Shown in the header's role="status" line. */
  onStatus: (message: string) => void
}

const MAX_SKIP_LINES = 5

/**
 * Header "Import tasks" button + confirm dialog. Merge-only: adds and updates
 * tasks keyed by externalId; never touches the tree, fruits or achievements,
 * and never reloads the page (unlike Restore).
 */
export function ImportTasks({ onError, onStatus }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [pending, setPending] = useState<{ parsed: ParsedImport; plan: ImportPlan } | null>(null)

  useEffect(() => {
    if (!pending) return
    // Focus the safe default (Cancel), like the Reset dialog.
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPending(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pending])

  const handleFile = (file: File | undefined) => {
    if (!file) return
    onError(null)
    if (file.size > MAX_JSON_FILE_BYTES) {
      onError('Import file too large (>20MB).')
      return
    }
    file
      .text()
      .then((text) => {
        const parsed = parseTaskImport(text)
        if (!parsed.ok) {
          onError(`Import failed: ${parsed.error}`)
          return
        }
        setPending({ parsed, plan: planTaskImport(useTaskStore.getState().tasks, parsed) })
      })
      .catch(() => onError('Import failed: the file could not be read.'))
  }

  const handleConfirm = () => {
    if (!pending) return
    // Re-plan against the live list so nothing changed since opening goes stale.
    const plan = planTaskImport(useTaskStore.getState().tasks, pending.parsed)
    const { added, updated } = useTaskStore.getState().importTasks(plan)
    setPending(null)
    if (added > 0 && updated === 0) onStatus(`Imported ${added} task${added === 1 ? '' : 's'}.`)
    else if (added + updated > 0) onStatus(`Imported: ${added} added, ${updated} updated.`)
    else onStatus('Tasks already up to date.')
  }

  const plan = pending?.plan
  const nothingToDo = plan ? plan.toAdd.length + plan.toUpdate.length === 0 : false
  const notes: string[] = []
  if (plan) {
    if (plan.unchanged > 0) notes.push(`${plan.unchanged} already up to date`)
    if (plan.unchangedCompleted > 0) notes.push(`${plan.unchangedCompleted} completed — left as they are`)
    if (plan.markedDoneInSource > 0) notes.push(`${plan.markedDoneInSource} marked done in source — imported as active`)
    if (plan.missingFromFile > 0) notes.push(`${plan.missingFromFile} no longer in the file — kept; delete them by hand if you like`)
  }

  return (
    <>
      <button
        onClick={() => fileRef.current?.click()}
        aria-label="Import tasks from JSON"
        title="Add or update tasks from a task list file. Your tree and fruits are not touched."
        className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors"
      >
        Import tasks
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Choose task list file"
        onChange={(e) => {
          handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {pending && plan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-title"
          aria-describedby="import-summary"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPending(null)
          }}
        >
          <div className="bg-stone-900 border border-stone-700 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 id="import-title" className="text-lg font-semibold text-stone-100">Import tasks?</h2>
            <p id="import-summary" className="text-sm text-stone-300">{summarizeImportPlan(plan)}</p>
            {notes.length > 0 && (
              <ul className="text-xs text-stone-400 list-disc pl-5 space-y-1">
                {notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            )}
            {plan.skipped.length > 0 && (
              <div className="text-xs text-amber-400">
                <p>Skipped entries:</p>
                <ul className="list-disc pl-5 space-y-1">
                  {plan.skipped.slice(0, MAX_SKIP_LINES).map((s) => (
                    <li key={s.index}>#{s.index + 1}{s.externalId ? ` (${s.externalId})` : ''}: {s.reason}</li>
                  ))}
                  {plan.skipped.length > MAX_SKIP_LINES && <li>…and {plan.skipped.length - MAX_SKIP_LINES} more</li>}
                </ul>
              </div>
            )}
            <p className="text-xs text-stone-500">Only your task list changes. The tree, fruits and achievements stay as they are.</p>
            <div className="flex gap-3">
              <button
                ref={cancelRef}
                onClick={() => setPending(null)}
                className="flex-1 px-4 py-2.5 rounded font-medium bg-stone-700 hover:bg-stone-600 text-stone-300 transition-colors"
              >
                {nothingToDo ? 'Close' : 'Cancel'}
              </button>
              {!nothingToDo && (
                <button
                  onClick={handleConfirm}
                  className="flex-1 px-4 py-2.5 rounded font-semibold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors"
                >
                  Import
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
