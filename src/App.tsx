import { useState, useEffect } from 'react'
import { useCultivationStore } from './store/cultivationStore'
import { TaskList } from './components/tasks/TaskList'
import { Dashboard } from './components/dashboard/Dashboard'
import { TreeDisplay } from './components/tree/TreeDisplay'
import { QiReleasePanel } from './components/qi/QiReleasePanel'
import { CollectionsPanel } from './components/collections/CollectionsPanel'

type Tab = 'tasks' | 'dashboard' | 'tree' | 'collections'

function App() {
  const { progress, addQi } = useCultivationStore()
  const [tab, setTab] = useState<Tab>('tasks')

  useEffect(() => {
    const id = setInterval(() => {
      if (progress.dantianQi < progress.dantianCapacity) {
        addQi(20)
      }
    }, 1000)
    return () => clearInterval(id)
  }, [addQi, progress.dantianQi, progress.dantianCapacity])

  const handleReset = () => {
    if (!confirm('Reset all progress? This cannot be undone.')) return
    localStorage.clear()
    location.reload()
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'tree', label: 'Tree' },
    { id: 'collections', label: 'Collections' },
  ]

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      <header className="border-b border-stone-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">Spirit Bonsai</h1>
            <p className="text-sm text-stone-500">Complete tasks. Cultivate your tree.</p>
          </div>
          <button
            onClick={handleReset}
            className="text-xs px-3 py-1.5 rounded bg-red-900/40 hover:bg-red-800/50 text-red-400 border border-red-800/40 transition-colors"
          >
            Reset
          </button>
        </div>
      </header>

      <nav className="flex border-b border-stone-800 px-6">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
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

      <main className="max-w-3xl mx-auto px-6 py-8">
        <div className={tab === 'tree' ? '' : 'hidden'}>
          <div className="space-y-6">
            <TreeDisplay />
            <QiReleasePanel />
          </div>
        </div>

        {tab === 'tasks' && <TaskList />}
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'collections' && <CollectionsPanel />}
      </main>
    </div>
  )
}

export default App
