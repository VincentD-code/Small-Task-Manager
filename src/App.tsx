import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useCultivationStore } from './store/cultivationStore'
import { TaskList } from './components/tasks/TaskList'
import { Dashboard } from './components/dashboard/Dashboard'
import { CollectionsPanel } from './components/collections/CollectionsPanel'
import {
  checkForAppUpdate,
  installAppUpdate,
  isAutostartEnabled,
  isDesktop,
  notifyDesktop,
  setAutostartEnabled,
} from './lib/desktop'
import { getQiGainMultiplier } from './store/enlightenmentStore'
import { useEventStore } from './store/eventStore'
import { isDevMode } from './lib/devmode'
import { DevPanel } from './components/dev/DevPanel'

const STORE_KEYS = [
  'task-store',
  'cultivation-store',
  'qi-store',
  'rebirth-store',
  'enlightenment-store',
  'event-store',
  'collection-store',
  'tree-growth-store',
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
  const blob = new Blob([JSON.stringify({ app: 'spirit-bonsai', version: 1, exportedAt: new Date().toISOString(), stores: data }, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  // Timestamped filename avoids same-day collisions.
  a.download = `spirit-bonsai-backup-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const MAX_BACKUP_BYTES = 20 * 1024 * 1024

function importBackup(file: File): Promise<void> {
  if (file.size > MAX_BACKUP_BYTES) return Promise.reject(new Error('Backup file too large (>20MB)'))
  return file.text().then((text) => {
    if (text.length > MAX_BACKUP_BYTES) throw new Error('Backup file too large (>20MB)')
    const parsed = JSON.parse(text) as { app?: string; version?: number; stores?: Record<string, string | null> }
    if (!parsed || typeof parsed.stores !== 'object' || !parsed.stores) throw new Error('Invalid backup file')
    if (parsed.app !== undefined && parsed.app !== 'spirit-bonsai') throw new Error('Not a Spirit Bonsai backup')
    if (parsed.version !== undefined && parsed.version !== 1) throw new Error(`Unsupported backup version: ${parsed.version}`)
    // Pre-validate per-store schema versions BEFORE writing anything: a newer
    // backup into this older app must abort atomically, never half-restore.
    const BACKUP_SCHEMA_VERSION = 3
    const tooNew: string[] = []
    for (const k of STORE_KEYS) {
      const v = parsed.stores[k]
      if (typeof v !== 'string') continue
      try {
        const inner = JSON.parse(v) as { version?: unknown }
        if (typeof inner.version === 'number' && Number.isFinite(inner.version) && inner.version > BACKUP_SCHEMA_VERSION) {
          tooNew.push(k)
        }
      } catch {
        // Unparseable entries fail below with a named error.
      }
    }
    if (tooNew.length > 0) {
      throw new Error(`Backup is from a newer app version (stores: ${tooNew.join(', ')}). Update the app first — restore aborted, nothing was changed.`)
    }
    // Snapshot for rollback: quota failures mid-write roll back to the exact
    // prior state instead of leaving a half-restored mix of lives.
    const snapshot: Record<string, string | null> = {}
    for (const k of STORE_KEYS) {
      try {
        snapshot[k] = localStorage.getItem(k)
      } catch {
        snapshot[k] = null
      }
    }
    const failures: string[] = []
    let restored = 0
    for (const k of STORE_KEYS) {
      const v = parsed.stores[k]
      if (v === undefined || v === null) continue
      if (typeof v !== 'string') {
        failures.push(k)
        continue
      }
      try {
        localStorage.setItem(k, v)
        restored++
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
    if (restored === 0) throw new Error('Backup contained no usable store data.')
  })
}

function wipeAllProgress(): void {
  for (const k of STORE_KEYS) {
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

type Tab = 'tasks' | 'dashboard' | 'tree' | 'collections' | 'dev'

const PASSIVE_QI_PER_TICK = 0.1

const TAB_KEY = 'spirit-bonsai-tab'
const UPDATE_DISMISS_KEY = 'spirit-bonsai-update-dismissed'

function initialTab(): Tab {
  try {
    const v = localStorage.getItem(TAB_KEY)
    if (v === 'tasks' || v === 'dashboard' || v === 'tree' || v === 'collections') return v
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
  const [showSettings, setShowSettings] = useState(false)
  const [autostartOn, setAutostartOn] = useState<boolean | null>(null)
  const [updateVersion, setUpdateVersion] = useState<string | null>(null)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [backupMsg, setBackupMsg] = useState<string | null>(null)
  const [resetBackedUp, setResetBackedUp] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const resetCancelRef = useRef<HTMLButtonElement>(null)
  const wasFullRef = useRef<boolean | null>(null)
  const dantianQi = useCultivationStore((s) => s.progress.dantianQi)
  const dantianCapacity = useCultivationStore((s) => s.progress.dantianCapacity)

  useEffect(() => {
    const id = setInterval(() => {
      const { progress, addQi, addCycleQi } = useCultivationStore.getState()
      const gain = PASSIVE_QI_PER_TICK * getQiGainMultiplier()
      if (progress.dantianQi < progress.dantianCapacity) {
        addQi(gain)
      } else {
        // Dantian full: keep tree/cycle progress moving instead of stalling.
        addCycleQi(gain)
      }
    }, 1000)
    return () => clearInterval(id)
  }, [])

  // Daily events rotate even for Tasks-only users (the panel also checks).
  const checkDailyEvent = useEventStore((s) => s.checkDailyEvent)
  const hasUnclaimedEvent = useEventStore((s) => s.currentEvent !== null && !s.currentEvent.resolved)
  useEffect(() => {
    checkDailyEvent()
  }, [checkDailyEvent])

  // Breakthrough-ready signal: native notification on desktop, in-app badge
  // on web (notifyDesktop no-ops in browsers), including load-while-full.
  const [breakthroughNudge, setBreakthroughNudge] = useState(false)
  useEffect(() => {
    const full = dantianCapacity > 0 && dantianQi >= dantianCapacity
    if (wasFullRef.current === null) {
      wasFullRef.current = full
      if (full) setBreakthroughNudge(true)
      return
    }
    if (full && !wasFullRef.current) {
      void notifyDesktop('Breakthrough ready', 'Your dantian is full. Break through to the next realm.')
      setBreakthroughNudge(true)
    } else if (!full) {
      setBreakthroughNudge(false)
    }
    wasFullRef.current = full
  }, [dantianQi, dantianCapacity])

  // Persist the active tab so restore/reset reloads land back here.
  useEffect(() => {
    try {
      localStorage.setItem(TAB_KEY, tab)
    } catch {
      // ignore
    }
  }, [tab])

  // One update check per launch (desktop only); "Later" persists per version.
  useEffect(() => {
    if (!isDesktop()) return
    let cancelled = false
    void checkForAppUpdate().then((status) => {
      if (cancelled || !status.available || !status.version) return
      try {
        if (localStorage.getItem(UPDATE_DISMISS_KEY) === status.version) return
      } catch {
        // ignore
      }
      setUpdateVersion(status.version)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Load the startup toggle when the settings dialog opens.
  useEffect(() => {
    if (!showSettings || !isDesktop()) return
    let cancelled = false
    setAutostartOn(null)
    void isAutostartEnabled().then((on) => {
      if (!cancelled) setAutostartOn(on)
    })
    return () => {
      cancelled = true
    }
  }, [showSettings])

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

  const handleExportBackup = () => {
    try {
      exportBackup()
      setBackupMsg('Backup downloaded.')
      setTimeout(() => setBackupMsg(null), 3000)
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

  const handleDismissUpdate = () => {
    try {
      if (updateVersion) localStorage.setItem(UPDATE_DISMISS_KEY, updateVersion)
    } catch {
      // ignore
    }
    setUpdateVersion(null)
  }

  const handleAutostartToggle = (on: boolean) => {
    setAutostartOn(on)
    void setAutostartEnabled(on).catch(() => setAutostartOn(!on))
  }

  const handleInstallUpdate = () => {
    setUpdateError(null)
    void installAppUpdate().catch((err) =>
      setUpdateError(err instanceof Error ? err.message : 'Update failed'),
    )
  }

  const showDev = isDevMode()
  const tabs: { id: Tab; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'tree', label: 'Tree' },
    { id: 'collections', label: 'Collections' },
    ...(showDev ? [{ id: 'dev' as Tab, label: 'Dev' }] : []),
  ]

  return (
    <div className="h-dvh bg-stone-950 text-stone-100 flex flex-col">
      <header className="border-b border-stone-800 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">
              Spirit Bonsai
              {showDev && (
                <span className="ml-2 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-800 text-red-200" title="Developer mode: cheats enabled, state tainted for testing">
                  DEV
                </span>
              )}
            </h1>
            <p className="text-sm text-stone-500">Complete tasks. Cultivate your tree.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Open settings"
              className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors"
            >
              Settings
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
        {updateVersion && (
          <div className="mt-2 flex items-center gap-3 rounded border border-emerald-700/50 bg-emerald-900/30 px-3 py-2 text-xs text-emerald-200">
            <span>Update v{updateVersion} available.</span>
            <button
              onClick={handleInstallUpdate}
              className="rounded bg-emerald-700 px-2.5 py-1 font-medium text-white hover:bg-emerald-600 transition-colors"
            >
              Install & relaunch
            </button>
            <button
              onClick={handleDismissUpdate}
              aria-label="Dismiss update"
              className="text-emerald-400 hover:text-emerald-200"
            >
              Later
            </button>
          </div>
        )}
        {updateError && (
          <p role="alert" className="mt-2 text-xs text-red-400">{updateError}</p>
        )}
      </header>

      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowSettings(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowSettings(false)
          }}
        >
          <div className="bg-stone-900 border border-stone-700 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 id="settings-title" className="text-lg font-semibold text-stone-100">Settings</h2>

            <div className="flex items-center justify-between gap-4 rounded border border-stone-700 bg-stone-800/40 px-3 py-2.5">
              <div>
                <p className="text-sm text-stone-200">Launch on startup</p>
                <p className="text-xs text-stone-500">
                  {isDesktop()
                    ? 'Start Spirit Bonsai when Windows starts.'
                    : 'Available in the installed desktop app.'}
                </p>
              </div>
              <button
                role="switch"
                aria-checked={autostartOn === true}
                aria-label="Launch on startup"
                disabled={!isDesktop() || autostartOn === null}
                onClick={() => handleAutostartToggle(!(autostartOn === true))}
                className={`relative h-6 w-11 flex-shrink-0 rounded-full transition-colors disabled:opacity-40 ${
                  autostartOn ? 'bg-emerald-600' : 'bg-stone-600'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                    autostartOn ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {isDesktop() && (
              <p className="text-xs text-stone-500">
                Closing the window minimizes to the system tray so reminders and
                passive Qi keep running. Quit from the tray menu.
              </p>
            )}

            <div className="flex justify-end">
              <button
                onClick={() => setShowSettings(false)}
                className="px-4 py-2.5 rounded font-medium bg-stone-700 hover:bg-stone-600 text-stone-300 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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
              This deletes tasks, cultivation, Qi, rebirths and the tree on this device. It cannot be undone. Export a backup first if you might want it back.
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
            {id === 'dashboard' && hasUnclaimedEvent && (
              <span aria-label="Unclaimed daily event" className="absolute top-2 right-1 h-2 w-2 rounded-full bg-amber-400" />
            )}
            {id === 'tasks' && breakthroughNudge && (
              <span aria-label="Breakthrough ready" className="absolute top-2 right-1 h-2 w-2 rounded-full bg-emerald-400" />
            )}
          </button>
        ))}
      </nav>

      {tab === 'tree' ? (
        <main id="panel-tree" role="tabpanel" aria-labelledby="tab-tree" tabIndex={0} className="flex-1 px-6 overflow-hidden">
          <Suspense fallback={<p className="py-8 text-center text-sm text-stone-500">Loading tree…</p>}>
            <TreeDisplay />
          </Suspense>
        </main>
      ) : (
        <main className="flex-1 overflow-y-auto max-w-3xl mx-auto px-6 py-8">
          {tab === 'tasks' && (
            <div id="panel-tasks" role="tabpanel" aria-labelledby="tab-tasks" tabIndex={0}><TaskList /></div>
          )}
          {tab === 'dashboard' && (
            <div id="panel-dashboard" role="tabpanel" aria-labelledby="tab-dashboard" tabIndex={0}><Dashboard /></div>
          )}
          {tab === 'collections' && (
            <div id="panel-collections" role="tabpanel" aria-labelledby="tab-collections" tabIndex={0}><CollectionsPanel /></div>
          )}
          {tab === 'dev' && showDev && (
            <div id="panel-dev" role="tabpanel" aria-labelledby="tab-dev" tabIndex={0}><DevPanel /></div>
          )}
        </main>
      )}
    </div>
  )
}

export default App
