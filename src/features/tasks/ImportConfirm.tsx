import { useState } from 'react'
import { planTaskImport, summarizeImportPlan, type ImportPlan, type ParsedImport } from '../../domain/task-import'
import { useTaskStore } from '../../state/taskStore'
import { ConfirmDialog } from '../../ui/ConfirmDialog'

const MAX_SKIP_LINES = 5
const MAX_BOARD_LINES = 5

/** What importing would do to the list as it is now. */
function planNow(parsed: ParsedImport): ImportPlan {
  const { tasks, boards, categories } = useTaskStore.getState()
  return planTaskImport(tasks, parsed, { boards, categories })
}

interface Props {
  parsed: ParsedImport
  /** Imported; `status` says what happened. */
  onDone: (status: string) => void
  onCancel: () => void
}

/** The step before a task list is imported, from a file or pasted text. */
export function ImportConfirm({ parsed, onDone, onCancel }: Props) {
  const [plan] = useState(() => planNow(parsed))

  const confirm = () => {
    // Re-plan against the live list so nothing changed since opening goes stale.
    const { added, updated } = useTaskStore.getState().importTasks(planNow(parsed))
    if (added > 0 && updated === 0) onDone(`Imported ${added} task${added === 1 ? '' : 's'}.`)
    else if (added + updated > 0) onDone(`Imported: ${added} added, ${updated} updated.`)
    else onDone('Tasks already up to date.')
  }

  const nothingToDo = plan.toAdd.length + plan.toUpdate.length === 0
  const repaired = parsed.items.filter((i) => i.repairs.length > 0)
  const notes: string[] = []
  if (plan.placedOnBoards > 0) notes.push(`${plan.placedOnBoards} go onto their boards`)
  for (const name of plan.unknownBoards.slice(0, MAX_BOARD_LINES)) notes.push(`Board "${name}" not found — placed by category instead`)
  if (repaired.length > 0) notes.push(`${repaired.length} with something to correct (${[...new Set(repaired.flatMap((i) => i.repairs))].join(', ')})`)
  if (plan.unchanged > 0) notes.push(`${plan.unchanged} already up to date`)
  if (plan.unchangedCompleted > 0) notes.push(`${plan.unchangedCompleted} completed — left as they are`)
  if (plan.markedDoneInSource > 0) notes.push(`${plan.markedDoneInSource} marked done in source — imported as active`)
  if (plan.missingFromFile > 0) notes.push(`${plan.missingFromFile} no longer in the file — kept; delete them by hand if you like`)

  return (
    <ConfirmDialog
      title="Import tasks?"
      summary={summarizeImportPlan(plan)}
      confirmLabel="Import"
      cancelLabel={nothingToDo ? 'Close' : 'Cancel'}
      hideConfirm={nothingToDo}
      onConfirm={confirm}
      onCancel={onCancel}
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
  )
}
