import { useState, useEffect } from 'react'
import { useCultivationStore } from './store/cultivationStore'
import { TaskList } from './components/tasks/TaskList'
import { Dashboard } from './components/dashboard/Dashboard'
import { TreeDisplay } from './components/tree/TreeDisplay'
import { QiReleasePanel } from './components/qi/QiReleasePanel'
import { CollectionsPanel } from './components/collections/CollectionsPanel'

type Tab = 'tasks' | 'dashboard' | 'tree' | 'collections'

function App() {
  const { addQi } = useCultivationStore()
  const [tab, setTab] = useState<Tab>('tasks')

  useEffect(() => {
    const id = setInterval(() => addQi(10), 1000)
    return () => clearInterval(id)
  }, [addQi])

  const tabs: { id: Tab; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'tree', label: 'Tree' },
    { id: 'collections', label: 'Collections' },
  ]

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      <header className="border-b border-stone-800 px-6 py-4">
        <h1 className="text-2xl font-bold text-emerald-400">Spirit Bonsai</h1>
        <p className="text-sm text-stone-500">Complete tasks. Cultivate your tree.</p>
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
        {tab === 'tasks' && <TaskList />}
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'tree' && (
          <div className="space-y-6">
            <TreeDisplay />
            <QiReleasePanel />
          </div>
        )}
        {tab === 'collections' && <CollectionsPanel />}
      </main>
    </div>
  )
}

export default App
