import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { parseBackup, type ParsedBackup } from '../../platform/backup'
import { getSnapshot, listSnapshots, type SnapshotBackend, type SnapshotInfo } from '../../platform/snapshots'
import { describeBackup } from '../../ui/backup-text'
import { buttonSmall } from '../../ui/styles'

interface Props {
  snapshots: SnapshotBackend | null
  onChooseFile: () => void
  /** A snapshot passed the backup checks: show the replace preview. */
  onPick: (backup: ParsedBackup) => void
  onError: (message: string) => void
  onCancel: () => void
}

/** Restore: from a backup file, or from one of the automatic snapshots. */
export function RestoreChooser({ snapshots, onChooseFile, onPick, onError, onCancel }: Props) {
  const [list, setList] = useState<SnapshotInfo[] | null>(snapshots ? null : [])

  useEffect(() => {
    if (!snapshots) return
    let live = true
    listSnapshots(snapshots)
      .then((l) => live && setList(l))
      .catch(() => live && setList([]))
    return () => {
      live = false
    }
  }, [snapshots])

  const pick = (id: string) => {
    if (!snapshots) return
    getSnapshot(snapshots, id)
      .then((file) => {
        const parsed = file ? parseBackup(JSON.stringify(file)) : null
        if (parsed?.ok) onPick(parsed.backup)
        else onError(`Restore failed: ${parsed && !parsed.ok ? parsed.error : 'snapshot not found.'}`)
      })
      .catch(() => onError('Restore failed: the snapshot could not be read.'))
  }

  return (
    <ConfirmDialog
      title="Restore"
      summary="Replace everything with a backup file or with an automatic snapshot. You see what it holds before anything changes."
      confirmLabel="Close"
      cancelLabel="Close"
      hideConfirm
      onConfirm={onCancel}
      onCancel={onCancel}
    >
      <button onClick={onChooseFile} className={`${buttonSmall} w-full`}>
        From a backup file…
      </button>
      <div>
        <h3 className="text-sm font-medium text-stone-300 mb-1">Automatic snapshots</h3>
        {list === null && <p className="text-sm text-stone-400">Loading…</p>}
        {list?.length === 0 && (
          <p className="text-sm text-stone-400">
            None yet. A snapshot is kept at the start of each day you use the app (the last 7 days), and before every
            Restore or Reset.
          </p>
        )}
        {list && list.length > 0 && (
          <ul className="space-y-1 max-h-60 overflow-y-auto">
            {list.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-stone-300">
                  {s.kind === 'safety' ? 'Before a restore/reset · ' : ''}
                  {describeBackup({ exportedAt: s.takenAt, summary: s.summary })}
                </span>
                <button onClick={() => pick(s.id)} className={buttonSmall} aria-label={`Restore snapshot from ${new Date(s.takenAt).toLocaleString()}`}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ConfirmDialog>
  )
}
