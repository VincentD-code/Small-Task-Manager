import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { TaskList } from './components/tasks/TaskList'
import { ImportTasks } from './components/tasks/ImportTasks'
import { MAX_JSON_FILE_BYTES, STORE_SCHEMA_VERSION } from './store/persist'
import { isDevMode } from './lib/devmode'
import { DevPanel } from './components/dev/DevPanel'
import { StatsPanel } from './components/stats/StatsPanel'
import { UnlockWatcher } from './components/UnlockWatcher'
import { TaskScheduler } from './components/TaskScheduler'
import { ChunkErrorBoundary } from './components/ChunkErrorBoundary'
import { completionNotes, play, readSoundFlag, SOUND_KEY, writeSoundFlag } from './lib/sound'

const STORE_KEYS = [
  'task-store',
  'tree-growth-store',
  'fruit-store',
  'achievement-store',
]

function exportBackup(): void {
  const data: Record<string, string | null> = {}
  for (const k of STORE_KEYS) {
    try {
      data[k] = localStorage.getItem(k)
    } catch {
      data[k] = null
    }
  }
  const blob = new Blob([JSON.stringify({ app: 'task-tree', version: 1, exportedAt: new Date().toISOString(), stores: data }, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  // Timestamped filename avoids same-day collisions.
  a.download = `task-tree-backup-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const MAX_BACKUP_BYTES = MAX_JSON_FILE_BYTES

function importBackup(file: File): Promise<void> {
  if (file.size > MAX_BACKUP_BYTES) return Promise.reject(new Error('Backup file too large (>20MB)'))
  return file.text().then((text) => {
    if (text.length > MAX_BACKUP_BYTES) throw new Error('Backup file too large (>20MB)')
    const parsed = JSON.parse(text) as { app?: string; version?: number; stores?: Record<string, string | null> }
    if (!parsed || typeof parsed.stores !== 'object' || !parsed.stores) throw new Error('Invalid backup file')
    if (parsed.app !== undefined && parsed.app !== 'task-tree' && parsed.app !== 'spirit-bonsai') throw new Error('Not a Task Tree backup')
    if (parsed.version !== undefined && parsed.version !== 1) throw new Error(`Unsupported backup version: ${parsed.version}`)
    const stores = parsed.stores
    // Pre-validate per-store schema versions BEFORE writing anything: a newer
    // backup into this older app must abort atomically, never half-restore.
    // Single source of truth: the shared persist schema version.
    const tooNew: string[] = []
    for (const k of STORE_KEYS) {
      const v = stores[k]
      if (typeof v !== 'string') continue
      try {
        const inner = JSON.parse(v) as { version?: unknown }
        if (typeof inner.version === 'number' && Number.isFinite(inner.version) && inner.version > STORE_SCHEMA_VERSION) {
          tooNew.push(k)
        }
      } catch {
        // Unparseable entries fail below with a named error.
      }
    }
    if (tooNew.length > 0) {
      throw new Error(`Backup is from a newer app version (stores: ${tooNew.join(', ')}). Reload to fetch the newest version, then restore — nothing was changed.`)
    }
    // Snapshot for rollback: quota failures mid-write roll back to the exact
    // prior state instead of leaving a half-restored mix.
    const snapshot: Record<string, string | null> = {}
    for (const k of STORE_KEYS) {
      try {
        snapshot[k] = localStorage.getItem(k)
      } catch {
        snapshot[k] = null
      }
    }
    const failures: string[] = []
    // Keys the backup actually carries. Absent keys are cleared (not kept):
    // e.g. a pre-fruit backup has tasks+tree but no fruit-store — keeping the
    // current fruits would desync completions from the tree.
    const present = STORE_KEYS.filter((k) => typeof stores[k] === 'string')
    if (present.length === 0) throw new Error('Backup contained no usable store data.')
    for (const k of STORE_KEYS) {
      const v = stores[k]
      if (v === undefined || v === null) {
        try {
          localStorage.removeItem(k)
        } catch {
          failures.push(k)
        }
        continue
      }
      if (typeof v !== 'string') {
        failures.push(k)
        continue
      }
      try {
        localStorage.setItem(k, v)
      } catch {
        failures.push(k)
      }
    }
    if (failures.length > 0) {
      for (const k of STORE_KEYS) {
        try {
          if (snapshot[k] === null) localStorage.removeItem(k)
          else localStorage.setItem(k, snapshot[k] as string)
        } catch {
          // rollback best-effort
        }
      }
      throw new Error(`Restore failed for: ${failures.join(', ')} (storage quota?) — rolled back, nothing was changed.`)
    }
  })
}

function wipeAllProgress(): void {
  const LEGACY_KEYS = [
    'cultivation-store', 'qi-store', 'rebirth-store', 'enlightenment-store',
    'event-store', 'collection-store',
  ]
  // UI prefs (current + pre-rebrand) so Reset truly starts clean.
  const PREF_KEYS = [
    TAB_KEY, LEGACY_TAB_KEY, 'task-tree-taskwood', 'task-tree-dev', SOUND_KEY,
    'task-tree-wind', 'task-tree-particles', 'task-tree-branch-mesh',
    'spirit-bonsai-dev', 'spirit-bonsai-wind',
    'spirit-bonsai-particles', 'spirit-bonsai-branch-mesh',
  ]
  for (const k of [...STORE_KEYS, ...LEGACY_KEYS, ...PREF_KEYS]) {
    try {
      localStorage.removeItem(k)
    } catch {
      // ignore
    }
  }
}

const TreeDisplay = lazy(() =>
  import('./components/tree/TreeDisplay').then((m) => ({ default: m.TreeDisplay })),
)

type Tab = 'tasks' | 'tree' | 'stats' | 'dev'

const TAB_KEY = 'task-tree-tab'
/** Pre-rebrand tab pref; read once as fallback, then dropped. */
const LEGACY_TAB_KEY = 'spirit-bonsai-tab'

function initialTab(): Tab {
  try {
    const v = localStorage.getItem(TAB_KEY) ?? localStorage.getItem(LEGACY_TAB_KEY)
    if (v === 'tasks' || v === 'tree' || v === 'stats') return v
    // A persisted dev tab in a non-dev session falls back to tasks.
    if (v === 'dev' && isDevMode()) return v
  } catch {
    // ignore
  }
  return 'tasks'
}

function App() {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [showReset, setShowReset] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [backupMsg, setBackupMsg] = useState<string | null>(null)
  const [resetBackedUp, setResetBackedUp] = useState(false)
  const [sound, setSound] = useState(readSoundFlag)
  const fileRef = useRef<HTMLInputElement>(null)
  const resetCancelRef = useRef<HTMLButtonElement>(null)

  // Persist the active tab so restore/reset reloads land back here.
  useEffect(() => {
    try {
      localStorage.setItem(TAB_KEY, tab)
    } catch {
      // ignore
    }
  }, [tab])

  useEffect(() => {
    if (!showReset) return
    // Focus the safe default (Cancel), never Delete.
    resetCancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowReset(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showReset])

  const handleReset = () => {
    wipeAllProgress()
    location.reload()
  }

  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showStatus = (message: string) => {
    setBackupMsg(message)
    if (statusTimer.current) clearTimeout(statusTimer.current)
    statusTimer.current = setTimeout(() => setBackupMsg(null), 4000)
  }

  const handleExportBackup = () => {
    try {
      exportBackup()
      showStatus('Backup downloaded.')
    } catch {
      setImportError('Backup failed (storage unreadable?)')
    }
  }

  const handleImportFile = (file: File | undefined) => {
    if (!file) return
    setImportError(null)
    importBackup(file)
      .then(() => location.reload())
      .catch((err) => setImportError(err instanceof Error ? err.message : 'Import failed'))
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
            <p className="text-sm text-stone-500">Complete tasks. Grow your tree.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              className={`text-xs px-3 py-1.5 rounded border transition-colors ${
                sound ? 'bg-emerald-800 text-emerald-100 border-emerald-700' : 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
              }`}
            >
              <span aria-hidden="true">{sound ? '🔊' : '🔇'}</span> Sound
            </button>
            <button
              onClick={handleExportBackup}
              aria-label="Export progress backup as JSON"
              className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors"
            >
              Backup
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              aria-label="Import progress backup from JSON"
              className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors"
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
            <button
              onClick={() => setShowReset(true)}
              aria-label="Reset all progress"
              className="text-xs px-3 py-1.5 rounded bg-red-900/40 hover:bg-red-800/50 text-red-400 border border-red-800/40 transition-colors"
            >
              Reset
            </button>
          </div>
        </div>
        {importError && (
          <p role="alert" className="mt-2 text-xs text-red-400">{importError}</p>
        )}
        {backupMsg && (
          <p role="status" className="mt-2 text-xs text-emerald-400">{backupMsg}</p>
        )}
      </header>

      {showReset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowReset(false)
          }}
        >
          <div className="bg-stone-900 border border-stone-700 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 id="reset-title" className="text-lg font-semibold text-stone-100">Reset all progress?</h2>
            <p className="text-sm text-stone-400">
              This deletes tasks, fruits and the tree on this device. It cannot be undone. Export a backup first if you might want it back.
            </p>
            {resetBackedUp && (
              <p role="status" className="text-xs text-emerald-400">Backup downloaded just now — you can restore it later with Restore.</p>
            )}
            <div className="flex gap-3">
              <button
                ref={resetCancelRef}
                onClick={() => { setShowReset(false); setResetBackedUp(false) }}
                className="flex-1 px-4 py-2.5 rounded font-medium bg-stone-700 hover:bg-stone-600 text-stone-300 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => { handleExportBackup(); setResetBackedUp(true) }}
                className="flex-1 px-4 py-2.5 rounded font-medium bg-stone-700 hover:bg-stone-600 text-stone-300 transition-colors"
              >
                {resetBackedUp ? 'Backed up ✓' : 'Backup first'}
              </button>
              <button
                onClick={handleReset}
                className="flex-1 px-4 py-2.5 rounded font-semibold bg-red-800 hover:bg-red-700 text-white transition-colors"
              >
                Delete everything
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="flex border-b border-stone-800 px-6 overflow-x-auto" role="tablist" aria-label="Main sections">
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
      </nav>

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
    </div>
  )
}

export default App
