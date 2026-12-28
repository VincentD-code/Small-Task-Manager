import { useState } from 'react'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { useTaskStore } from '../../state/taskStore'
import { LOCAL_SOURCE_ID, buildTaskExport, exportSources } from '../../domain/task-export'
import { localDayKey } from '../../domain/dates'
import { downloadJson } from '../../platform/download'
import { buttonSmall } from '../../ui/styles'

/** Header "Export tasks": one `task-tree-tasks` file per source. */
export function ExportTasks({ onStatus }: { onStatus: (message: string) => void }) {
  const [open, setOpen] = useState(false)
  const tasks = useTaskStore((s) => s.tasks)
  const sources = open ? exportSources(tasks) : []

  const download = (sourceId: string) => {
    const { tasks: all, boards } = useTaskStore.getState()
    const file = buildTaskExport(all, sourceId, new Date(), boards)
    downloadJson(`${sourceId}-tasks-${localDayKey(new Date())}.json`, file)
    setOpen(false)
    onStatus(`Exported ${file.tasks.length} task${file.tasks.length === 1 ? '' : 's'}.`)
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Download tasks as a task list file (the Import tasks format), with what is done"
        className={buttonSmall}
      >
        Export tasks
      </button>
      {open && (
        <ConfirmDialog
          title="Export tasks"
          summary="Download one task list file per source, in the format Import tasks reads. Completed tasks and ticked steps are included."
          confirmLabel="Close"
          cancelLabel="Close"
          hideConfirm
          onConfirm={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        >
          {sources.length === 0 ? (
            <p className="text-sm text-stone-400">No tasks to export yet.</p>
          ) : (
            <ul className="space-y-2">
              {sources.map((s) => (
                <li key={s.sourceId} className="flex items-center justify-between gap-2 text-sm text-stone-300">
                  <span>
                    {s.sourceId === LOCAL_SOURCE_ID ? 'Tasks made here' : s.sourceId}
                    <span className="text-stone-400">
                      {' '}
                      · {s.count} task{s.count === 1 ? '' : 's'}, {s.done} done
                    </span>
                  </span>
                  <button
                    onClick={() => download(s.sourceId)}
                    className={buttonSmall}
                    aria-label={`Download ${s.sourceId === LOCAL_SOURCE_ID ? 'tasks made here' : s.sourceId}`}
                  >
                    Download
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}
