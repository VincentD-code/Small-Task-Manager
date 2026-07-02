import { useState } from 'react'
import { TaskList } from './components/tasks/TaskList'
import { Dashboard } from './components/dashboard/Dashboard'
import { TreeDisplay } from './components/tree/TreeDisplay'

type Tab = 'tasks' | 'dashboard' | 'tree'

function App() {
  const [tab, setTab] = useState<Tab>('tasks')

  const tabs: { id: Tab; label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'tree', label: 'Tree' },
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
        {tab === 'tree' && <TreeDisplay />}
      </main>
    </div>
  )
}

export default App
