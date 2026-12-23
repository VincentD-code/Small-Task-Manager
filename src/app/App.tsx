import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { TaskList } from '../features/tasks/TaskList'
import { ImportTasks } from '../features/tasks/ImportTasks'
import { ExportTasks } from '../features/tasks/ExportTasks'
import { MAX_JSON_FILE_BYTES } from '../state/persist'
import { isDevMode } from '../platform/devmode'
import { DevPanel } from '../features/dev/DevPanel'
import { StatsPanel } from '../features/stats/StatsPanel'
import { UnlockWatcher } from './UnlockWatcher'
import { TaskScheduler } from './TaskScheduler'
import { ChunkErrorBoundary } from './ChunkErrorBoundary'
import { Toaster } from '../ui/Toaster'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { toast } from '../ui/toast-store'
import { completionNotes, play, readSoundFlag, writeSoundFlag } from '../platform/sound'
import { RESET_KEYS, reloadWhenSaved, safeStorage } from '../platform/storage'
import { BACKUP_NUDGE_KEY, LAST_BACKUP_KEY, readTime, applyBackup, downloadBackup, parseBackup, summarizeStores, collectStores, type ParsedBackup } from '../platform/backup'
import { describeBackup } from '../ui/backup-text'
import { snapshotBackend } from '../platform/idb'
import { takeSafetySnapshot } from '../platform/snapshots'
import { RestoreChooser } from './RestoreChooser'
import { backupReminder, lastBackupLabel } from '../domain/backup-reminder'
import { useTaskStore } from '../state/taskStore'
import { useFruitStore } from '../state/fruitStore'
import { buttonSmall, toggleSmall } from '../ui/styles'
import { canInstall, promptInstall, subscribeInstall } from '../platform/pwa/install'
import { subscribeLaunch, takeLaunchTab } from '../platform/pwa/launch'

/** Reset: every registered key (stores, prefs, dev knobs, legacy keys). */
function wipeAllProgress(): void {
  for (const key of RESET_KEYS) safeStorage.remove(key)
}

const TreeDisplay = lazy(() =>
  import('../features/tree/TreeDisplay').then((m) => ({ default: m.TreeDisplay })),
)

type Tab = 'tasks' | 'tree' | 'stats' | 'dev'

const TAB_KEY = 'task-tree-tab'
/** Pre-rebrand tab pref; read once as fallback, then dropped. */
const LEGACY_TAB_KEY = 'spirit-bonsai-tab'

function initialTab(): Tab {
  const v = safeStorage.get(TAB_KEY) ?? safeStorage.get(LEGACY_TAB_KEY)
  if (v === 'tasks' || v === 'tree' || v === 'stats') return v
  // A persisted dev tab in a non-dev session falls back to tasks.
  if (v === 'dev' && isDevMode()) return v
  return 'tasks'
}

function App() {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [showReset, setShowReset] = useState(false)
  const [resetBackedUp, setResetBackedUp] = useState(false)
  const [sound, setSound] = useState(readSoundFlag)
  const [pendingRestore, setPendingRestore] = useState<ParsedBackup | null>(null)
  const [choosingRestore, setChoosingRestore] = useState(false)
  const [snapshots] = useState(snapshotBackend)
  const fileRef = useRef<HTMLInputElement>(null)

  const installable = useSyncExternalStore(subscribeInstall, canInstall, () => false)

  // App shortcuts ("Tree", "New task") pick the tab, on open or re-focus.
  useEffect(() => {
    const followLaunch = () => {
      const t = takeLaunchTab()
      if (t) setTab(t)
    }
    followLaunch()
    return subscribeLaunch(followLaunch)
  }, [])

  const [lastBackup, setLastBackup] = useState(() => readTime(LAST_BACKUP_KEY))

  // Remind (at most weekly) when the last Backup is two weeks old.
  useEffect(() => {
    const times = [
      ...useTaskStore.getState().tasks.map((t) => Date.parse(t.createdAt)),
      ...useFruitStore.getState().fruits.map((f) => Date.parse(f.completedAt)),
    ].filter(Number.isFinite)
    const now = Date.now()
    const text = backupReminder({
      now,
      lastBackup: readTime(LAST_BACKUP_KEY),
      firstActivity: times.length > 0 ? Math.min(...times) : null,
      lastNudge: readTime(BACKUP_NUDGE_KEY),
    })
    if (!text) return
    safeStorage.set(BACKUP_NUDGE_KEY, String(now))
    toast({
      text,
      tone: 'info',
      ms: 15000,
      action: {
        label: 'Backup now',
        run: () => {
          try {
            downloadBackup()
            setLastBackup(readTime(LAST_BACKUP_KEY))
          } catch {
            toast({ text: 'Backup failed (storage unreadable?)', tone: 'error' })
          }
        },
      },
    })
  }, [])

  // Persist the active tab so restore/reset reloads land back here.
  useEffect(() => {
    safeStorage.set(TAB_KEY, tab)
  }, [tab])

  const handleReset = () => {
    // Keep a copy first: Reset is the one action with no undo otherwise.
    void keepSafetyCopy().then(() => {
      wipeAllProgress()
      reloadWhenSaved()
    })
  }

  const showStatus = (message: string) => {
    toast({ text: message, tone: 'info' })
  }
  const setImportError = (message: string | null) => {
    if (message) toast({ text: message, tone: 'error' })
  }

  const handleExportBackup = () => {
    try {
      downloadBackup()
      setLastBackup(readTime(LAST_BACKUP_KEY))
      showStatus('Backup downloaded.')
    } catch {
      setImportError('Backup failed (storage unreadable?)')
    }
  }

  const handleImportFile = (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_JSON_FILE_BYTES) {
      setImportError('Backup file too large (>20MB).')
      return
    }
    file
      .text()
      .then((text) => {
        const parsed = parseBackup(text)
        if (parsed.ok) {
          setChoosingRestore(false)
          setPendingRestore(parsed.backup)
        }
        else setImportError(`Restore failed: ${parsed.error}`)
      })
      .catch(() => setImportError('Restore failed: the file could not be read.'))
  }

  const keepSafetyCopy = () => (snapshots ? takeSafetySnapshot(snapshots).catch(() => undefined) : Promise.resolve())

  const handleConfirmRestore = () => {
    const backup = pendingRestore
    if (!backup) return
    void keepSafetyCopy().then(() => {
      try {
        applyBackup(backup.stores)
        reloadWhenSaved()
      } catch (err) {
        setPendingRestore(null)
        setImportError(err instanceof Error ? err.message : 'Restore failed.')
      }
    })
  }

  const showDev = isDevMode()
  const tabs: { id: Tab; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'tree', label: 'Tree' },
    { id: 'stats', label: 'Stats' },
    ...(showDev ? [{ id: 'dev' as Tab, label: 'Dev' }] : []),
  ]

  return (
    <div className="h-dvh bg-stone-950 text-stone-100 flex flex-col">
      <header className="border-b border-stone-800 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">
              Task Tree
              {showDev && (
                <span className="ml-2 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-800 text-red-200" title="Developer mode: cheats enabled, state tainted for testing">
                  DEV
                </span>
              )}
            </h1>
            <p className="text-sm text-stone-500">
              Complete tasks. Grow your tree.{' '}
              <span className="text-stone-600" title="App version (see CHANGELOG.md)">v{__APP_VERSION__}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {installable && (
              <button
                onClick={() => {
                  void promptInstall().then((ok) => {
                    if (ok) toast({ text: 'Installed: open Task Tree from your desktop or Start menu.', tone: 'success' })
                  })
                }}
                title="Install Task Tree as an app: its own window and desktop icon, works offline"
                className={toggleSmall(true)}
              >
                Install app
              </button>
            )}
            <button
              onClick={() => {
                const next = !sound
                setSound(next)
                writeSoundFlag(next)
                // Preview chime doubles as the gesture that unlocks audio.
                if (next) play(completionNotes(5), true)
              }}
              aria-pressed={sound}
              aria-label="Sound effects"
              title={sound ? 'Sound on: chimes for completions and unlocks' : 'Sound off'}
              className={toggleSmall(sound)}
            >
              <span aria-hidden="true">{sound ? '🔊' : '🔇'}</span> Sound
            </button>
            <button
              onClick={handleExportBackup}
              aria-label="Export progress backup as JSON"
              title={`Download everything as a JSON file. ${lastBackupLabel(Date.now(), lastBackup)}.`}
              className={buttonSmall}
            >
              Backup
            </button>
            <button
              onClick={() => setChoosingRestore(true)}
              aria-label="Restore progress from a backup file or snapshot"
              className={buttonSmall}
            >
              Restore
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              aria-label="Choose backup file"
              onChange={(e) => {
                handleImportFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <ImportTasks onError={setImportError} onStatus={showStatus} />
            <ExportTasks onStatus={showStatus} />
            <button
              onClick={() => setShowReset(true)}
              aria-label="Reset all progress"
              className="text-xs px-3 py-1.5 rounded bg-red-900/40 hover:bg-red-800/50 text-red-400 border border-red-800/40 transition-colors"
            >
              Reset
            </button>
          </div>
        </div>
      </header>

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
            setImportError(m)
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
          onConfirm={handleConfirmRestore}
          onCancel={() => setPendingRestore(null)}
        >
          <p className="text-sm text-stone-400">Now on this device: {describeBackup({ exportedAt: null, summary: summarizeStores(collectStores()) })}</p>
        </ConfirmDialog>
      )}

      {showReset && (
        <ConfirmDialog
          title="Reset all progress?"
          summary="This deletes tasks, fruits and the tree on this device. It cannot be undone. Export a backup first if you might want it back."
          confirmLabel="Delete everything"
          tone="danger"
          onConfirm={handleReset}
          onCancel={() => { setShowReset(false); setResetBackedUp(false) }}
        >
          <button
            type="button"
            onClick={() => { handleExportBackup(); setResetBackedUp(true) }}
            className="w-full px-4 py-2.5 rounded font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-600 transition-colors"
          >
            {resetBackedUp ? 'Backed up ✓ — restore it later with Restore' : 'Download a backup first'}
          </button>
        </ConfirmDialog>
      )}

      <div className="flex border-b border-stone-800 px-6 overflow-x-auto" role="tablist" aria-label="Main sections">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            id={`tab-${id}`}
            onClick={() => setTab(id)}
            onKeyDown={(e) => {
              const idx = tabs.findIndex((t) => t.id === id)
              const focusTab = (nextId: Tab) => {
                setTab(nextId)
                document.getElementById(`tab-${nextId}`)?.focus()
              }
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault()
                const dir = e.key === 'ArrowRight' ? 1 : -1
                focusTab(tabs[(idx + dir + tabs.length) % tabs.length].id)
              } else if (e.key === 'Home') {
                e.preventDefault()
                focusTab(tabs[0].id)
              } else if (e.key === 'End') {
                e.preventDefault()
                focusTab(tabs[tabs.length - 1].id)
              }
            }}
            className={`relative px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              tab === id
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-stone-500 hover:text-stone-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'tree' ? (
        <main id="panel-tree" role="tabpanel" aria-labelledby="tab-tree" tabIndex={0} className="flex-1 overflow-y-auto px-6 py-4">
          <ChunkErrorBoundary what="the tree view">
            <Suspense fallback={<p className="py-8 text-center text-sm text-stone-500">Loading tree…</p>}>
              <TreeDisplay />
            </Suspense>
          </ChunkErrorBoundary>
        </main>
      ) : (
        <main className="flex-1 overflow-y-auto w-full min-w-0 max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {tab === 'tasks' && (
            <div id="panel-tasks" role="tabpanel" aria-labelledby="tab-tasks" tabIndex={0}><TaskList /></div>
          )}
          {tab === 'stats' && (
            <div id="panel-stats" role="tabpanel" aria-labelledby="tab-stats" tabIndex={0}><StatsPanel /></div>
          )}
          {tab === 'dev' && showDev && (
            <div id="panel-dev" role="tabpanel" aria-labelledby="tab-dev" tabIndex={0}><DevPanel /></div>
          )}
        </main>
      )}
      <UnlockWatcher />
      <TaskScheduler />
      <Toaster />
    </div>
  )
}

export default App
