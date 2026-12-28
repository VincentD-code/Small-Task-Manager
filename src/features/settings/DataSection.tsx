import { useEffect, useRef, useState } from 'react'
import { ImportTasks } from '../tasks/ImportTasks'
import { ExportTasks } from '../tasks/ExportTasks'
import { RestoreChooser } from './RestoreChooser'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { toast } from '../../ui/toast-store'
import { describeBackup } from '../../ui/backup-text'
import { buttonSmall } from '../../ui/styles'
import { openAiImport } from '../../state/guide'
import { MAX_JSON_FILE_BYTES } from '../../state/persist'
import { RESET_KEYS, reloadWhenSaved, safeStorage } from '../../platform/storage'
import { LAST_BACKUP_KEY, applyBackup, collectStores, downloadBackup, parseBackup, readTime, summarizeStores, type ParsedBackup } from '../../platform/backup'
import { snapshotBackend } from '../../platform/idb'
import { takeSafetySnapshot } from '../../platform/snapshots'
import { lastBackupLabel } from '../../domain/backup-reminder'

const status = (text: string) => toast({ text, tone: 'info' })
const fail = (text: string | null) => {
  if (text) toast({ text, tone: 'error' })
}

/** Backup, Restore (file or snapshot), Import/Export tasks and Reset. */
export function DataSection() {
  const [showReset, setShowReset] = useState(false)
  const [resetBackedUp, setResetBackedUp] = useState(false)
  const [pendingRestore, setPendingRestore] = useState<ParsedBackup | null>(null)
  const [choosingRestore, setChoosingRestore] = useState(false)
  const [snapshots] = useState(snapshotBackend)
  const [lastBackup, setLastBackup] = useState(() => readTime(LAST_BACKUP_KEY))
  const fileRef = useRef<HTMLInputElement>(null)

  // The reminder toast's "Backup now" can run while this is open.
  useEffect(() => {
    const t = setInterval(() => setLastBackup(readTime(LAST_BACKUP_KEY)), 5000)
    return () => clearInterval(t)
  }, [])

  const keepSafetyCopy = () => (snapshots ? takeSafetySnapshot(snapshots).catch(() => undefined) : Promise.resolve())

  const backup = () => {
    try {
      downloadBackup()
      setLastBackup(readTime(LAST_BACKUP_KEY))
      status('Backup downloaded.')
    } catch {
      fail('Backup failed (storage unreadable?)')
    }
  }

  const readFile = (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_JSON_FILE_BYTES) {
      fail('Backup file too large (>20MB).')
      return
    }
    file
      .text()
      .then((text) => {
        const parsed = parseBackup(text)
        if (parsed.ok) {
          setChoosingRestore(false)
          setPendingRestore(parsed.backup)
        } else fail(`Restore failed: ${parsed.error}`)
      })
      .catch(() => fail('Restore failed: the file could not be read.'))
  }

  const confirmRestore = () => {
    const chosen = pendingRestore
    if (!chosen) return
    void keepSafetyCopy().then(() => {
      try {
        applyBackup(chosen.stores)
        reloadWhenSaved()
      } catch (err) {
        setPendingRestore(null)
        fail(err instanceof Error ? err.message : 'Restore failed.')
      }
    })
  }

  const reset = () => {
    // Keep a copy first: Reset is the one action with no undo otherwise.
    void keepSafetyCopy().then(() => {
      for (const key of RESET_KEYS) safeStorage.remove(key)
      reloadWhenSaved()
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={backup} aria-label="Export progress backup as JSON" className={buttonSmall}>
          Backup
        </button>
        <button onClick={() => setChoosingRestore(true)} aria-label="Restore progress from a backup file or snapshot" className={buttonSmall}>
          Restore
        </button>
        <span className="text-xs text-stone-400">{lastBackupLabel(Date.now(), lastBackup)}</span>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          aria-label="Choose backup file"
          onChange={(e) => {
            readFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      <p className="text-xs text-stone-400">
        Backup downloads everything as one file; Restore replaces everything from a file or from an automatic daily
        snapshot.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <ImportTasks onError={fail} onStatus={status} />
        <button type="button" onClick={openAiImport} className={buttonSmall} title="Let an AI write a task list you can import">
          Import with an AI
        </button>
        <ExportTasks onStatus={status} />
      </div>
      <p className="text-xs text-stone-400">Task list files add or update tasks only; your tree and fruits are not touched.</p>
      <div>
        <button
          onClick={() => setShowReset(true)}
          aria-label="Reset all progress"
          className="text-xs px-3 py-1.5 rounded bg-red-900/40 hover:bg-red-800/50 text-red-300 border border-red-800/40 transition-colors"
        >
          Reset everything…
        </button>
      </div>

      {choosingRestore && (
        <RestoreChooser
          snapshots={snapshots}
          onChooseFile={() => fileRef.current?.click()}
          onPick={(b) => {
            setChoosingRestore(false)
            setPendingRestore(b)
          }}
          onError={(m) => {
            setChoosingRestore(false)
            fail(m)
          }}
          onCancel={() => setChoosingRestore(false)}
        />
      )}

      {pendingRestore && (
        <ConfirmDialog
          title="Replace everything with this backup?"
          summary={describeBackup(pendingRestore)}
          confirmLabel="Replace and reload"
          tone="danger"
          onConfirm={confirmRestore}
          onCancel={() => setPendingRestore(null)}
        >
          <p className="text-sm text-stone-400">Now on this device: {describeBackup({ exportedAt: null, summary: summarizeStores(collectStores()) })}</p>
        </ConfirmDialog>
      )}

      {showReset && (
        <ConfirmDialog
          title="Reset all progress?"
          summary="This deletes tasks, fruits and the tree on this device. A safety snapshot is kept (Restore lists it), but download a backup if you might want it elsewhere."
          confirmLabel="Delete everything"
          tone="danger"
          onConfirm={reset}
          onCancel={() => {
            setShowReset(false)
            setResetBackedUp(false)
          }}
        >
          <button
            type="button"
            onClick={() => {
              backup()
              setResetBackedUp(true)
            }}
            className="w-full px-4 py-2.5 rounded font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-600 transition-colors"
          >
            {resetBackedUp ? 'Backed up ✓ — restore it later with Restore' : 'Download a backup first'}
          </button>
        </ConfirmDialog>
      )}
    </div>
  )
}
