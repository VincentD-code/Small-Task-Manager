import { Suspense, lazy, useEffect, useState, useSyncExternalStore } from 'react'
import { TaskList } from '../features/tasks/TaskList'
import { isDevMode } from '../platform/devmode'
import { DevPanel } from '../features/dev/DevPanel'
import { FocusPanel } from '../features/focus/FocusPanel'
import { StatsPanel } from '../features/stats/StatsPanel'
import { SettingsPanel } from '../features/settings/SettingsPanel'
import { UnlockWatcher } from './UnlockWatcher'
import { TaskScheduler } from './TaskScheduler'
import { FocusSessionBar } from './FocusSessionBar'
import { NewerDataNotice } from './NewerDataNotice'
import { BackupReminder } from './BackupReminder'
import { ChunkErrorBoundary } from './ChunkErrorBoundary'
import { Toaster } from '../ui/Toaster'
import { NotificationHistory } from '../ui/NotificationHistory'
import { toast } from '../ui/toast-store'
import { safeStorage } from '../platform/storage'
import { toggleSmall } from '../ui/styles'
import { canInstall, promptInstall, subscribeInstall } from '../platform/pwa/install'
import { hasLaunchFiles, subscribeLaunch, takeLaunchTab } from '../platform/pwa/launch'
import { on } from '../platform/events'

const TreeDisplay = lazy(() =>
  import('../features/tree/TreeDisplay').then((m) => ({ default: m.TreeDisplay })),
)

type Tab = 'tasks' | 'focus' | 'tree' | 'stats' | 'settings' | 'dev'

const TAB_KEY = 'task-tree-tab'
/** Pre-rebrand tab pref; read once as fallback, then dropped. */
const LEGACY_TAB_KEY = 'spirit-bonsai-tab'

function initialTab(): Tab {
  const v = safeStorage.get(TAB_KEY) ?? safeStorage.get(LEGACY_TAB_KEY)
  if (v === 'tasks' || v === 'focus' || v === 'tree' || v === 'stats' || v === 'settings') return v
  // A persisted dev tab in a non-dev session falls back to tasks.
  if (v === 'dev' && isDevMode()) return v
  return 'tasks'
}

function App() {
  const [tab, setTab] = useState<Tab>(initialTab)
  const installable = useSyncExternalStore(subscribeInstall, canInstall, () => false)

  // App shortcuts ("Tree", "Focus", "New task") pick the tab; an opened .json file
  // goes to Settings, where Import tasks takes it.
  useEffect(() => {
    const followLaunch = () => {
      const t = takeLaunchTab()
      if (t) setTab(t)
      if (hasLaunchFiles()) setTab('settings')
    }
    followLaunch()
    return subscribeLaunch(followLaunch)
  }, [])

  // Toast buttons can switch tabs (e.g. "Plant next season").
  useEffect(() => on('show-tab', ({ tab: t }) => setTab(t)), [])

  // Persist the active tab so restore/reset reloads land back here.
  useEffect(() => {
    safeStorage.set(TAB_KEY, tab)
  }, [tab])

  const showDev = isDevMode()
  const tabs: { id: Tab; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'focus', label: 'Focus' },
    { id: 'tree', label: 'Tree' },
    { id: 'stats', label: 'Stats' },
    { id: 'settings', label: 'Settings' },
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
                <span className="ml-2 align-middle text-xs font-bold px-1.5 py-0.5 rounded bg-red-800 text-red-200" title="Developer mode: cheats enabled, state tainted for testing">
                  DEV
                </span>
              )}
            </h1>
            <p className="text-sm text-stone-400">
              Complete tasks. Grow your tree.{' '}
              <span className="text-stone-400" title="App version (see CHANGELOG.md)">v{__APP_VERSION__}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <NotificationHistory />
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
          </div>
        </div>
      </header>
      <NewerDataNotice />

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
                : 'border-transparent text-stone-400 hover:text-stone-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* The Focus tab shows the session itself, larger. */}
      {tab !== 'focus' && <FocusSessionBar />}

      {tab === 'tree' ? (
        <main id="panel-tree" role="tabpanel" aria-labelledby="tab-tree" tabIndex={0} className="relative flex-1 overflow-y-auto px-6 py-4">
          <ChunkErrorBoundary what="the tree view">
            <Suspense fallback={<p className="py-8 text-center text-sm text-stone-400">Loading tree…</p>}>
              <TreeDisplay />
            </Suspense>
          </ChunkErrorBoundary>
        </main>
      ) : (
        // `relative` keeps absolutely placed children (screen-reader text) inside
        // this scroller; otherwise they stretch the page and add a second bar.
        <main className="relative flex-1 overflow-y-auto min-w-0 w-full">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {tab === 'tasks' && (
            <div id="panel-tasks" role="tabpanel" aria-labelledby="tab-tasks" tabIndex={0}><TaskList /></div>
          )}
          {tab === 'focus' && (
            <div id="panel-focus" role="tabpanel" aria-labelledby="tab-focus" tabIndex={0}><FocusPanel /></div>
          )}
          {tab === 'stats' && (
            <div id="panel-stats" role="tabpanel" aria-labelledby="tab-stats" tabIndex={0}><StatsPanel /></div>
          )}
          {tab === 'settings' && (
            <div id="panel-settings" role="tabpanel" aria-labelledby="tab-settings" tabIndex={0}><SettingsPanel /></div>
          )}
          {tab === 'dev' && showDev && (
            <div id="panel-dev" role="tabpanel" aria-labelledby="tab-dev" tabIndex={0}><DevPanel /></div>
          )}
          </div>
        </main>
      )}
      <UnlockWatcher />
      <TaskScheduler />
      <BackupReminder />
      <Toaster />
    </div>
  )
}

export default App
