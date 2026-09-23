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
  a.download = `spirit-bonsai-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function importBackup(file: File): Promise<void> {
  return file.text().then((text) => {
    const parsed = JSON.parse(text) as { stores?: Record<string, string | null> }
    if (!parsed || typeof parsed.stores !== 'object' || !parsed.stores) throw new Error('Invalid backup file')
    for (const k of STORE_KEYS) {
      const v = parsed.stores[k]
      if (typeof v === 'string') {
        try {
          localStorage.setItem(k, v)
        } catch {
          // ignore quota errors per key
        }
      }
    }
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

type Tab = 'tasks' | 'dashboard' | 'tree' | 'collections'

const PASSIVE_QI_PER_TICK = 0.1

function App() {
  const [tab, setTab] = useState<Tab>('tasks')
  const [showReset, setShowReset] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [autostartOn, setAutostartOn] = useState<boolean | null>(null)
  const [updateVersion, setUpdateVersion] = useState<string | null>(null)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const resetConfirmRef = useRef<HTMLButtonElement>(null)
  const wasFullRef = useRef<boolean | null>(null)
  const dantianQi = useCultivationStore((s) => s.progress.dantianQi)
  const dantianCapacity = useCultivationStore((s) => s.progress.dantianCapacity)

  useEffect(() => {
    const id = setInterval(() => {
      const { progress, addQi } = useCultivationStore.getState()
      if (progress.dantianQi < progress.dantianCapacity) {
        addQi(PASSIVE_QI_PER_TICK * getQiGainMultiplier())
      }
    }, 1000)
    return () => clearInterval(id)
  }, [])

  // Native breakthrough-ready notification on the transition to full.
  useEffect(() => {
    const full = dantianCapacity > 0 && dantianQi >= dantianCapacity
    if (wasFullRef.current === null) {
      wasFullRef.current = full
      return
    }
    if (full && !wasFullRef.current) {
      void notifyDesktop('Breakthrough ready', 'Your dantian is full. Break through to the next realm.')
    }
    wasFullRef.current = full
  }, [dantianQi, dantianCapacity])

  // One update check per launch (desktop only).
  useEffect(() => {
    if (!isDesktop()) return
    let cancelled = false
    void checkForAppUpdate().then((status) => {
      if (!cancelled && status.available && status.version) {
        setUpdateVersion(status.version)
      }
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
    resetConfirmRef.current?.focus()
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

  const handleImportFile = (file: File | undefined) => {
    if (!file) return
    importBackup(file)
      .then(() => location.reload())
      .catch((err) => setImportError(err instanceof Error ? err.message : 'Import failed'))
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

  const tabs: { id: Tab; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'tree', label: 'Tree' },
    { id: 'collections', label: 'Collections' },
  ]

  return (
    <div className="h-dvh bg-stone-950 text-stone-100 flex flex-col">
      <header className="border-b border-stone-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">Spirit Bonsai</h1>
            <p className="text-sm text-stone-500">Complete tasks. Cultivate your tree.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Open settings"
              className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors"
            >
              Settings
            </button>
            <button
              onClick={exportBackup}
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
              onClick={() => setUpdateVersion(null)}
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
          aria-label="Settings"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowSettings(false)
          }}
        >
          <div className="bg-stone-900 border border-stone-700 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-semibold text-stone-100">Settings</h2>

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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4" role="dialog" aria-modal="true" aria-label="Reset all progress">
          <div className="bg-stone-900 border border-stone-700 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-semibold text-stone-100">Reset all progress?</h2>
            <p className="text-sm text-stone-400">
              This deletes tasks, cultivation, Qi, rebirths and the tree on this device. It cannot be undone. Export a backup first if you might want it back.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowReset(false)}
                className="flex-1 px-4 py-2.5 rounded font-medium bg-stone-700 hover:bg-stone-600 text-stone-300 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={exportBackup}
                className="flex-1 px-4 py-2.5 rounded font-medium bg-stone-700 hover:bg-stone-600 text-stone-300 transition-colors"
              >
                Backup first
              </button>
              <button
                ref={resetConfirmRef}
                onClick={handleReset}
                className="flex-1 px-4 py-2.5 rounded font-semibold bg-red-800 hover:bg-red-700 text-white transition-colors"
              >
                Delete everything
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="flex border-b border-stone-800 px-6" role="tablist" aria-label="Main sections">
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
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault()
                const dir = e.key === 'ArrowRight' ? 1 : -1
                const next = tabs[(idx + dir + tabs.length) % tabs.length]
                setTab(next.id)
                document.getElementById(`tab-${next.id}`)?.focus()
              }
            }}
            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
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
        <main id="panel-tree" role="tabpanel" aria-labelledby="tab-tree" className="flex-1 px-6 overflow-hidden">
          <Suspense fallback={<p className="py-8 text-center text-sm text-stone-500">Loading tree…</p>}>
            <TreeDisplay />
          </Suspense>
        </main>
      ) : (
        <main className="flex-1 overflow-y-auto max-w-3xl mx-auto px-6 py-8">
          {tab === 'tasks' && (
            <div id="panel-tasks" role="tabpanel" aria-labelledby="tab-tasks"><TaskList /></div>
          )}
          {tab === 'dashboard' && (
            <div id="panel-dashboard" role="tabpanel" aria-labelledby="tab-dashboard"><Dashboard /></div>
          )}
          {tab === 'collections' && (
            <div id="panel-collections" role="tabpanel" aria-labelledby="tab-collections"><CollectionsPanel /></div>
          )}
        </main>
      )}
    </div>
  )
}

export default App
