import { useEffect, useMemo, useRef, useState } from 'react'
import { useTaskStore } from '../../store/taskStore'
import { dueLabel, isOverdue, pendingReminders, REMINDER_POLL_MS, sortByDue } from '../../lib/task-dates'
import { useFruitStore } from '../../store/fruitStore'
import { useTreeGrowthStore } from '../../store/treeGrowthStore'
import { GROVE_SPECIES, SCA_STEPS_PER_GROWTH } from '../../engine/tree-growth'
import { targetStageForFruits } from '../../engine/task-ornaments'
import type { TaskFruit } from '../../engine/task-ornaments'
import { hueToHex, spectrumFor } from '../../lib/difficulty-spectrum'
import { dispatchCompletionBurst } from '../../engine/tree-particles'
import { TaskForm } from './TaskForm'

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

export function TaskList() {
  const tasks = useTaskStore((s) => s.tasks)
  const addTask = useTaskStore((s) => s.addTask)
  const toggleTask = useTaskStore((s) => s.toggleTask)
  const removeTask = useTaskStore((s) => s.removeTask)
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask)
  const checkRepeatingTasks = useTaskStore((s) => s.checkRepeatingTasks)
  const [showForm, setShowForm] = useState(false)
  const [lastFruit, setLastFruit] = useState<{ name: string; difficulty: number } | null>(null)
  const [reminder, setReminder] = useState<string | null>(null)
  const firedRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    checkRepeatingTasks()
  }, [checkRepeatingTasks])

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

  const activeTasks = useMemo(() => sortByDue(tasks.filter((t) => !t.isCompleted)), [tasks])
  const completedTasks = useMemo(() => tasks.filter((t) => t.isCompleted), [tasks])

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

      <div className="space-y-2">
        {activeTasks.map((task) => {
          const spec = spectrumFor(task.difficulty)
          return (
            <div
              key={task.id}
              className="flex items-start gap-3 p-3 bg-stone-800/30 border border-stone-700 rounded-lg group"
            >
              <button
                onClick={() => handleToggle(task.id)}
                aria-label={`Complete task: ${task.name}`}
                className="mt-0.5 w-5 h-5 border-2 border-stone-500 rounded flex-shrink-0 hover:border-emerald-500 focus-visible:border-emerald-500 focus-visible:outline-2 focus-visible:outline-emerald-500 transition-colors"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-stone-200">{task.name}</span>
                  <span
                    className="text-xs px-2 py-0.5 rounded-full text-stone-950 font-medium"
                    style={{ background: spec.css }}
                    title={`${spec.name} difficulty ${task.difficulty}`}
                  >
                    D{task.difficulty} · {spec.name}
                  </span>
                  {task.category && (
                    <span className="text-xs text-stone-500">{task.category}</span>
                  )}
                  {task.streakCount > 1 && (
                    <span className="text-xs px-2 py-0.5 rounded bg-amber-900/40 text-amber-300" title="Consecutive-day streak">
                      {task.streakCount} day streak
                    </span>
                  )}
                  {dueLabel(task) && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        isOverdue(task) ? 'bg-red-900/60 text-red-300 font-medium' : 'bg-stone-700 text-stone-400'
                      }`}
                    >
                      {dueLabel(task)}
                    </span>
                  )}
                </div>
                {task.description && (
                  <p className="text-sm text-stone-400 mt-1">{task.description}</p>
                )}
                {task.subtasks.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {task.subtasks.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 text-sm text-stone-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={s.isCompleted}
                          onChange={() => toggleSubtask(task.id, s.id)}
                          className="accent-emerald-600"
                        />
                        {s.name}
                      </label>
                    ))}
                  </div>
                )}
                {task.repeatType !== 'none' && (
                  <span className="text-xs text-stone-500 mt-1 block">
                    Repeats: {task.repeatType} · each cycle roots a new fruit
                  </span>
                )}
              </div>
              <button
                onClick={() => removeTask(task.id)}
                aria-label={`Remove task: ${task.name}`}
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-red-500 hover:text-red-400 transition-all text-sm"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          )
        })}

        {activeTasks.length === 0 && (
          <p className="text-center text-stone-500 py-8">No tasks yet. Create one to start growing your tree.</p>
        )}
      </div>

      {completedTasks.length > 0 && (
        <details className="text-stone-500">
          <summary className="cursor-pointer text-sm hover:text-stone-300">
            Completed ({completedTasks.length})
          </summary>
          <div className="mt-2 space-y-1">
            {completedTasks.map((task) => (
              <div key={task.id} className="flex items-center gap-2 p-2 text-sm text-stone-500">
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
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
