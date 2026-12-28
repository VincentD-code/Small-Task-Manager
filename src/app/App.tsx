import { Suspense, lazy, useEffect, useState, useSyncExternalStore } from 'react'
import { TaskList } from '../features/tasks/TaskList'
import { isDevMode } from '../platform/devmode'
import { FocusPanel } from '../features/focus/FocusPanel'
import { Guide } from '../features/guide/Guide'
import { StatsPanel } from '../features/stats/StatsPanel'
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
import { Icon, type IconName } from '../ui/icons'
import { withTransition } from '../ui/transition'
import { useBackdrop } from '../state/backdrop'
import { useFocusSession } from '../state/focus-session'
import { canInstall, promptInstall, subscribeInstall } from '../platform/pwa/install'
import { hasLaunchFiles, subscribeLaunch, takeLaunchTab } from '../platform/pwa/launch'
import { on } from '../platform/events'

const TreeDisplay = lazy(() =>
  import('../features/tree/TreeDisplay').then((m) => ({ default: m.TreeDisplay })),
)

// Opened now and then, so not part of the first load.
const SettingsPanel = lazy(() => import('../features/settings/SettingsPanel').then((m) => ({ default: m.SettingsPanel })))
const DevPanel = lazy(() => import('../features/dev/DevPanel').then((m) => ({ default: m.DevPanel })))
const Backdrop = lazy(() => import('../features/tree/Backdrop'))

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

  const backdrop = useBackdrop()
  const inSession = useFocusSession() !== null
  const showDev = isDevMode()
  const tabs: { id: Tab & IconName; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'focus', label: 'Focus' },
    { id: 'tree', label: 'Tree' },
    { id: 'stats', label: 'Stats' },
    { id: 'settings', label: 'Settings' },
    ...(showDev ? [{ id: 'dev' as const, label: 'Dev' }] : []),
  ]

  // The Focus tab shows the session itself, larger.
  const sessionBar = inSession && tab !== 'focus'

  return (
    <div className="relative h-dvh overflow-hidden bg-stone-950 text-stone-100">
      {tab !== 'tree' && backdrop.on && (
        <Suspense fallback={null}>
          <Backdrop key={backdrop.version} />
        </Suspense>
      )}

      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-4 pt-4 pointer-events-none *:pointer-events-auto">
        <h1 className="glass flex h-11 items-center gap-2 rounded-full py-1 pl-1.5 pr-1.5 sm:pr-4 text-base font-semibold text-stone-100">
          <img src="./icon-192.png" alt="" width={32} height={32} className="rounded-full [image-rendering:pixelated]" />
          <span className="sr-only sm:not-sr-only">Hourwood</span>
          {showDev && (
            <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-red-800 text-red-200" title="Developer mode: cheats enabled, state tainted for testing">
              DEV
            </span>
          )}
        </h1>
        <div className="flex items-center gap-2">
          {installable && (
            <button
              onClick={() => {
                void promptInstall().then((ok) => {
                  if (ok) toast({ text: 'Installed: open Hourwood from your desktop or Start menu.', tone: 'success' })
                })
              }}
              title="Install Hourwood as an app: its own window and desktop icon, works offline"
              className={toggleSmall(true)}
            >
              Install app
            </button>
          )}
          <Guide />
          <NotificationHistory />
        </div>
      </header>

      <div className="dock glass fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 gap-1 rounded-full p-1 sm:bottom-auto sm:top-4" role="tablist" aria-label="Main sections">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            aria-label={label}
            title={label}
            id={`tab-${id}`}
            onClick={() => withTransition(() => setTab(id))}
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
            className={`relative flex h-9 items-center rounded-full px-2.5 text-sm font-medium transition-colors ${
              tab === id ? 'text-white' : 'text-stone-300 hover:text-stone-50'
            }`}
          >
            {tab === id && <span aria-hidden="true" className="dock-pill absolute inset-0 rounded-full bg-emerald-700" />}
            <span aria-hidden="true" className="relative flex items-center">
              <Icon name={id} />
              <span className={`dock-label ${tab === id ? 'is-on' : ''}`}>{label}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="absolute inset-x-0 top-18 z-10">
        <NewerDataNotice />
        {sessionBar && <FocusSessionBar />}
      </div>

      {tab === 'tree' ? (
        <main id="panel-tree" role="tabpanel" aria-labelledby="tab-tree" tabIndex={0} className="relative h-full overflow-y-auto">
          <ChunkErrorBoundary what="the tree view">
            <Suspense fallback={<p className="pt-32 text-center text-sm text-stone-400">Loading tree…</p>}>
              <TreeDisplay />
            </Suspense>
          </ChunkErrorBoundary>
        </main>
      ) : (
        // `relative` keeps absolutely placed children (screen-reader text) inside
        // this scroller; otherwise they stretch the page and add a second bar.
        <main className="relative h-full overflow-y-auto min-w-0 w-full">
          <div key={tab} className={`panel-in mx-auto max-w-2xl px-4 pb-28 lg:ml-[max(1.5rem,7vw)] ${sessionBar ? 'pt-48 sm:pt-40' : 'pt-24'}`}>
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
            <div id="panel-settings" role="tabpanel" aria-labelledby="tab-settings" tabIndex={0}><Suspense fallback={null}><SettingsPanel /></Suspense></div>
          )}
          {tab === 'dev' && showDev && (
            <div id="panel-dev" role="tabpanel" aria-labelledby="tab-dev" tabIndex={0}><Suspense fallback={null}><DevPanel /></Suspense></div>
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
