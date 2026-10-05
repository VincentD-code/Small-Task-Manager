import { useEffect, useMemo, useRef, useState } from 'react'
import { useTaskStore } from '../../store/taskStore'
import type { Task } from '../../types'
import { DATE_GROUPS, dateGroup, pendingReminders, REMINDER_POLL_MS, sortByDue, sortByManual } from '../../lib/task-dates'
import type { DateGroup } from '../../lib/task-dates'
import { useFruitStore } from '../../store/fruitStore'
import { useTreeGrowthStore } from '../../store/treeGrowthStore'
import { GROVE_SPECIES, SCA_STEPS_PER_GROWTH } from '../../engine/tree-growth'
import { targetStageForFruits } from '../../engine/task-ornaments'
import type { TaskFruit } from '../../engine/task-ornaments'
import { hueToHex, spectrumFor } from '../../lib/difficulty-spectrum'
import { dispatchCompletionBurst } from '../../engine/tree-particles'
import { TaskForm } from './TaskForm'
import { QuickAdd } from './QuickAdd'
import { TaskRow } from './TaskRow'

function growTreeForFruits(fruits: Pick<TaskFruit, 'difficulty'>[]): void {
  try {
    const stage = targetStageForFruits(fruits)
    if (stage <= 0) return
    const trees = useTreeGrowthStore.getState()
    if (trees.tree && trees.tree.species === GROVE_SPECIES && trees.tree.growthStage >= stage) return
    trees.advance(GROVE_SPECIES, stage, SCA_STEPS_PER_GROWTH)
  } catch {
    // never break task completion on growth issues
  }
}

const SORT_KEY = 'task-tree-sort'

function initialSort(): 'manual' | 'due' {
  try {
    if (localStorage.getItem(SORT_KEY) === 'due') return 'due'
  } catch {
    // ignore
  }
  return 'manual'
}

export function TaskList() {
  const tasks = useTaskStore((s) => s.tasks)
  const addTask = useTaskStore((s) => s.addTask)
  const toggleTask = useTaskStore((s) => s.toggleTask)
  const moveTask = useTaskStore((s) => s.moveTask)
  const clearCompleted = useTaskStore((s) => s.clearCompleted)
  const checkRepeatingTasks = useTaskStore((s) => s.checkRepeatingTasks)
  const [showForm, setShowForm] = useState(false)
  const [lastFruit, setLastFruit] = useState<{ name: string; difficulty: number } | null>(null)
  const [reminder, setReminder] = useState<string | null>(null)
  const [sortMode, setSortMode] = useState<'manual' | 'due'>(initialSort)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const firedRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    checkRepeatingTasks()
  }, [checkRepeatingTasks])

  // Persisted UI pref (keys under task-tree-*); Manual is the default.
  useEffect(() => {
    try {
      localStorage.setItem(SORT_KEY, sortMode)
    } catch {
      // ignore
    }
  }, [sortMode])

  // Foreground reminder poller: web timers die with the tab, so reminders
  // fire only while open. Stale (>24h) reminders never fire; each fires once
  // per session (in-memory set — no schema change).
  useEffect(() => {
    const check = () => {
      const due = pendingReminders(useTaskStore.getState().tasks, Date.now(), firedRef.current)
      if (due.length === 0) return
      for (const t of due) firedRef.current.add(t.id)
      setReminder(due.length === 1 ? due[0].name : `${due.length} tasks need you`)
      setTimeout(() => setReminder(null), 5000)
    }
    check()
    const id = setInterval(check, REMINDER_POLL_MS)
    return () => clearInterval(id)
  }, [])

  const handleToggle = (id: string) => {
    // Fresh read (not the render closure): rapid double-clicks before
    // re-render must see the first toggle's result, or the second call
    // takes the wrong branch and strands a ghost fruit.
    const task = useTaskStore.getState().tasks.find((t) => t.id === id)
    if (!task) return

    if (task.isCompleted) {
      // Honest un-complete: drop the latest fruit for this task. The tree
      // keeps its branches (growth is monotonic); only the fruit goes.
      toggleTask(id)
      try {
        useFruitStore.getState().removeLatestForTask(id)
      } catch {
        // never break un-completion on fruit issues
      }
      return
    }

    toggleTask(id)
    const completed = useTaskStore.getState().tasks.find((t) => t.id === id)
    const completedAt = completed?.completedAt ?? new Date().toISOString()
    let rooted = false
    try {
      const before = useFruitStore.getState().fruits.length
      useFruitStore.getState().addFruit({
        taskId: task.id,
        taskName: task.name,
        difficulty: task.difficulty,
        completedAt,
      })
      rooted = useFruitStore.getState().fruits.length > before
      growTreeForFruits(useFruitStore.getState().fruits)
    } catch {
      // never break completion on fruit/growth issues
    }

    // Celebrate only what actually rooted: the toast must never claim a
    // fruit that a duplicate delivery or growth failure swallowed.
    if (!rooted) return
    const spec = spectrumFor(task.difficulty)
    setLastFruit({ name: task.name, difficulty: task.difficulty })
    // Hard tasks burst in their own spectrum color; a finished World Tree
    // always celebrates.
    if (spec.glow) dispatchCompletionBurst([hueToHex(spec.hue), 0xffffff])
    else if (targetStageForFruits(useFruitStore.getState().fruits) >= 10) dispatchCompletionBurst()
    setTimeout(() => setLastFruit(null), 3000)
  }

  const activeUnsorted = useMemo(() => tasks.filter((t) => !t.isCompleted), [tasks])
  const activeTasks = useMemo(
    () => (sortMode === 'manual' ? sortByManual(activeUnsorted) : sortByDue(activeUnsorted)),
    [activeUnsorted, sortMode],
  )
  const completedTasks = useMemo(() => tasks.filter((t) => t.isCompleted), [tasks])

  /**
   * Due-date view groups the already-sorted flat list (stable partition, so
   * DOM order always matches the sort). Manual mode stays a flat list — your
   * custom order is never regrouped.
   */
  const groupedActive = useMemo(() => {
    if (sortMode !== 'due') return null
    const groups: Record<DateGroup, Task[]> = { overdue: [], today: [], upcoming: [], nodate: [] }
    for (const t of activeTasks) groups[dateGroup(t)].push(t)
    return groups
  }, [activeTasks, sortMode])

  /** Flat-list index per task id (reorder math is always global-active). */
  const rowIndex = useMemo(() => new Map(activeTasks.map((t, i) => [t.id, i] as const)), [activeTasks])

  /** Move within the manual-ordered active list (indices, clamped). */
  const moveActive = (id: string, toActiveIndex: number) => {
    moveTask(id, Math.max(0, Math.min(toActiveIndex, activeUnsorted.length - 1)))
  }

  const handleDragStart = (e: React.DragEvent, id: string) => {
    try {
      e.dataTransfer.setData('text/plain', id)
      e.dataTransfer.effectAllowed = 'move'
    } catch {
      // jsdom / locked-down browsers may lack dataTransfer
    }
    setDragId(id)
  }

  const handleDragOverRow = (e: React.DragEvent, index: number) => {
    // Must preventDefault or drop never fires (HTML5 DnD contract).
    e.preventDefault()
    try {
      e.dataTransfer.dropEffect = 'move'
    } catch {
      // ignore
    }
    setDropIndex(index)
  }

  const handleDropRow = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    let id: string | null = dragId
    try {
      id = e.dataTransfer.getData('text/plain') || dragId
    } catch {
      // ignore
    }
    setDragId(null)
    setDropIndex(null)
    if (id) moveActive(id, index)
  }

  const handleDragEnd = () => {
    setDragId(null)
    setDropIndex(null)
  }

  /** One row at its flat-list index (Manual and Due share the math). */
  const renderRow = (task: Task, i: number) => (
    <TaskRow
      key={task.id}
      task={task}
      onToggle={handleToggle}
      reorderable={sortMode === 'manual'}
      isDropTarget={sortMode === 'manual' && dropIndex === i && dragId !== task.id}
      canMoveUp={i > 0}
      canMoveDown={i < activeTasks.length - 1}
      onMoveUp={sortMode === 'manual' ? () => moveActive(task.id, i - 1) : undefined}
      onMoveDown={sortMode === 'manual' ? () => moveActive(task.id, i + 1) : undefined}
      onDragStartTask={(e) => handleDragStart(e, task.id)}
      onDragEndTask={handleDragEnd}
      onDragOverTask={(e) => handleDragOverRow(e, i)}
      onDropTask={(e) => handleDropRow(e, i)}
    />
  )

  return (
    <div className="space-y-6">
      {lastFruit && (
        <div role="status" className="fixed top-4 right-4 bg-emerald-800 text-emerald-100 px-4 py-3 rounded-lg shadow-lg z-50">
          <span
            aria-hidden="true"
            className="inline-block w-3 h-3 rounded-full mr-2 align-middle"
            style={{ background: spectrumFor(lastFruit.difficulty).css }}
          />
          {lastFruit.name} rooted on the tree
        </div>
      )}

      {reminder && (
        <div role="alert" className="rounded-lg border border-amber-700/60 bg-amber-900/30 px-4 py-3 text-amber-200">
          Reminder: {reminder}
          <span className="block text-xs text-amber-400/70">Reminders fire while this tab is open.</span>
        </div>
      )}

      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold text-stone-100">Tasks</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white"
        >
          {showForm ? 'Cancel' : '+ New Task'}
        </button>
      </div>

      {showForm && (
        <TaskForm
          onSubmit={(task) => {
            addTask(task)
            setShowForm(false)
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <QuickAdd />

      <div className="flex items-center justify-between">
        <div role="group" aria-label="Sort tasks" className="flex items-center gap-1 text-sm">
          <span className="text-stone-500 mr-1">Sort:</span>
          <button
            type="button"
            aria-pressed={sortMode === 'manual'}
            onClick={() => setSortMode('manual')}
            title="Your order (drag or Move up/down)"
            className={`px-3 py-1 rounded-full border transition-colors ${
              sortMode === 'manual'
                ? 'border-emerald-600 bg-emerald-800/40 text-emerald-200'
                : 'border-stone-700 text-stone-400 hover:border-stone-500'
            }`}
          >
            Manual
          </button>
          <button
            type="button"
            aria-pressed={sortMode === 'due'}
            onClick={() => setSortMode('due')}
            title="Soonest due date first"
            className={`px-3 py-1 rounded-full border transition-colors ${
              sortMode === 'due'
                ? 'border-emerald-600 bg-emerald-800/40 text-emerald-200'
                : 'border-stone-700 text-stone-400 hover:border-stone-500'
            }`}
          >
            Due date
          </button>
        </div>
      </div>

      {sortMode === 'manual' && activeTasks.length > 0 && (
        <ul aria-label="Tasks" className="space-y-2">
          {activeTasks.map((task) => renderRow(task, rowIndex.get(task.id) ?? 0))}
        </ul>
      )}

      {sortMode === 'due' && groupedActive && activeTasks.length > 0 && (
        <div className="space-y-5">
          {DATE_GROUPS.map(({ key, title, empty }) => {
            const rows = groupedActive[key]
            return (
              <section key={key} aria-labelledby={`group-${key}`}>
                <h3
                  id={`group-${key}`}
                  className={`text-sm font-semibold flex items-center gap-2 mb-2 ${
                    key === 'overdue' && rows.length > 0 ? 'text-red-300' : 'text-stone-300'
                  }`}
                >
                  {title}
                  <span className="text-xs font-normal px-1.5 py-0.5 rounded-full bg-stone-800 text-stone-400">
                    {rows.length}
                  </span>
                </h3>
                {rows.length > 0 ? (
                  <ul aria-label={`${title} tasks`} className="space-y-2">
                    {rows.map((task) => renderRow(task, rowIndex.get(task.id) ?? 0))}
                  </ul>
                ) : (
                  <p className="text-xs text-stone-600 py-1">{empty}</p>
                )}
              </section>
            )
          })}
        </div>
      )}

      {activeTasks.length === 0 && (
        <p className="text-center text-stone-500 py-8">No tasks yet. Create one to start growing your tree.</p>
      )}

      {completedTasks.length > 0 && (
        <details className="text-stone-500">
          <summary className="cursor-pointer text-sm hover:text-stone-300">
            Completed ({completedTasks.length})
          </summary>
          <div className="mt-2 space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearCompleted}
                title="Remove completed tasks — their fruits stay on the tree"
                className="text-xs px-3 py-1.5 rounded border border-stone-700 text-stone-400 hover:text-stone-200 hover:border-stone-500 transition-colors"
              >
                Clear completed
              </button>
            </div>
            <ul aria-label="Completed tasks" className="space-y-1">
              {completedTasks.map((task) => (
                <li key={task.id} className="flex items-center gap-2 p-2 text-sm text-stone-500">
                  <button
                    onClick={() => handleToggle(task.id)}
                    aria-label={`Un-complete task: ${task.name}`}
                    className="text-emerald-600 hover:text-emerald-400"
                    title="Un-complete (removes its fruit)"
                  >
                    ✓
                  </button>
                  <span
                    aria-hidden="true"
                    className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ background: spectrumFor(task.difficulty).css }}
                  />
                  <span className="line-through">{task.name}</span>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </div>
  )
}
