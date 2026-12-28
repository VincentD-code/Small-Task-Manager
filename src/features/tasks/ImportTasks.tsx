import { useEffect, useRef, useState } from 'react'
import { subscribeLaunch, takeLaunchFiles } from '../../platform/pwa/launch'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { useTaskStore } from '../../state/taskStore'
import { MAX_JSON_FILE_BYTES } from '../../state/persist'
import { parseTaskImport, planTaskImport, summarizeImportPlan, type ImportPlan, type ParsedImport } from '../../domain/task-import'
import { buttonSmall } from '../../ui/styles'

interface Props {
  /** Shown in the header's role="alert" line. */
  onError: (message: string | null) => void
  /** Shown in the header's role="status" line. */
  onStatus: (message: string) => void
}

const MAX_SKIP_LINES = 5
const MAX_BOARD_LINES = 5

/** What importing would do to the list as it is now. */
function planNow(parsed: ParsedImport): ImportPlan {
  const { tasks, boards, categories } = useTaskStore.getState()
  return planTaskImport(tasks, parsed, { boards, categories })
}

/**
 * Header "Import tasks" button + confirm dialog. Merge-only: adds and updates
 * tasks keyed by externalId; never touches the tree, fruits or achievements,
 * and never reloads the page (unlike Restore).
 */
export function ImportTasks({ onError, onStatus }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ parsed: ParsedImport; plan: ImportPlan } | null>(null)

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
        setPending({ parsed, plan: planNow(parsed) })
      })
      .catch(() => onError('Import failed: the file could not be read.'))
  }

  // "Open with Hourwood" on a .json file goes through the same confirm step.
  const handleFileRef = useRef(handleFile)
  handleFileRef.current = handleFile
  useEffect(() => {
    const openLaunched = () => {
      const [file] = takeLaunchFiles()
      if (file) handleFileRef.current(file)
    }
    openLaunched()
    return subscribeLaunch(openLaunched)
  }, [])

  const handleConfirm = () => {
    if (!pending) return
    // Re-plan against the live list so nothing changed since opening goes stale.
    const plan = planNow(pending.parsed)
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
    if (plan.placedOnBoards > 0) notes.push(`${plan.placedOnBoards} go onto their boards`)
    for (const name of plan.unknownBoards.slice(0, MAX_BOARD_LINES)) notes.push(`Board "${name}" not found — placed by category instead`)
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
        className={buttonSmall}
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
        <ConfirmDialog
          title="Import tasks?"
          summary={summarizeImportPlan(plan)}
          confirmLabel="Import"
          cancelLabel={nothingToDo ? 'Close' : 'Cancel'}
          hideConfirm={nothingToDo}
          onConfirm={handleConfirm}
          onCancel={() => setPending(null)}
        >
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
          <p className="text-xs text-stone-400">Only your task list changes. The tree, fruits and achievements stay as they are.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
