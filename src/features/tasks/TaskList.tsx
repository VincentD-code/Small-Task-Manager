import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTaskStore } from '../../state/taskStore'
import type { Task } from '../../domain/types'
import { DATE_GROUPS, dateGroup, sortByDue, sortByManual } from '../../domain/task-dates'
import type { DateGroup } from '../../domain/task-dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { clearCompletedTasks, toggleTaskCompletion } from '../../state/actions'
import { TaskForm } from './TaskForm'
import { QuickAdd } from './QuickAdd'
import { PlanStrip } from './PlanStrip'
import { FocusStrip } from './FocusStrip'
import { Welcome } from './Welcome'
import { GoogleSyncButton } from './GoogleSync'
import { useFruitStore } from '../../state/fruitStore'
import { CalendarView } from './CalendarView'
import { TaskRow } from './TaskRow'
import { safeStorage } from '../../platform/storage'
import { buttonPrimary } from '../../ui/styles'
import { TaskFilterBar } from './TaskFilterBar'
import { TASK_SHORTCUTS, useTaskShortcuts } from './use-task-shortcuts'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { EMPTY_FILTER, filterTasks, isFilterActive } from '../../domain/task-filter'
import { categoriesOf, categoryColors, categoryKey } from '../../domain/categories'

const SORT_KEY = 'task-tree-sort'

type SortMode = 'manual' | 'due' | 'category' | 'calendar'

function initialSort(): SortMode {
  const v = safeStorage.get(SORT_KEY)
  return v === 'due' || v === 'category' || v === 'calendar' ? v : 'manual'
}

export function TaskList() {
  const tasks = useTaskStore((s) => s.tasks)
  const fruitCount = useFruitStore((s) => s.fruits.length)
  const addTask = useTaskStore((s) => s.addTask)
  const moveTask = useTaskStore((s) => s.moveTask)
  const [showForm, setShowForm] = useState(false)
  const [sortMode, setSortMode] = useState<SortMode>(initialSort)
  const [filter, setFilter] = useState(EMPTY_FILTER)
  const searchRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [showKeys, setShowKeys] = useState(false)
  useTaskShortcuts(rootRef, useCallback(() => setShowKeys(true), []))
  const filtering = isFilterActive(filter)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  // Persisted UI pref (keys under task-tree-*); Manual is the default.
  useEffect(() => {
    safeStorage.set(SORT_KEY, sortMode)
  }, [sortMode])

  const handleToggle = toggleTaskCompletion

  const activeUnsorted = useMemo(() => tasks.filter((t) => !t.isCompleted), [tasks])
  const activeTasks = useMemo(
    () => (sortMode === 'due' ? sortByDue(activeUnsorted) : sortByManual(activeUnsorted)),
    [activeUnsorted, sortMode],
  )
  const categories = useMemo(() => categoriesOf(tasks), [tasks])
  const visibleTasks = useMemo(() => filterTasks(activeTasks, filter), [activeTasks, filter])
  // Reordering works on the whole list, so it pauses while filtering.
  const canReorder = sortMode === 'manual' && !filtering
  const completedTasks = useMemo(() => tasks.filter((t) => t.isCompleted), [tasks])

  /**
   * Due-date view groups the already-sorted flat list (stable partition, so
   * DOM order always matches the sort). Manual mode stays a flat list — your
   * custom order is never regrouped.
   */
  const groupedActive = useMemo(() => {
    if (sortMode !== 'due') return null
    const groups: Record<DateGroup, Task[]> = { overdue: [], today: [], upcoming: [], nodate: [] }
    for (const t of visibleTasks) groups[dateGroup(t)].push(t)
    return groups
  }, [visibleTasks, sortMode])

  /** Category view: one section per category in use (most active first), then none. */
  const categoryGroups = useMemo(() => {
    if (sortMode !== 'category') return null
    const order = [...categories.map((c) => categoryKey(c.name)), '']
    const byKey = new Map<string, Task[]>(order.map((k) => [k, []]))
    for (const t of visibleTasks) byKey.get(categoryKey(t.category))?.push(t)
    return order
      .map((key) => ({ key, name: categories.find((c) => categoryKey(c.name) === key)?.name ?? '', rows: byKey.get(key) ?? [] }))
      .filter((g) => g.rows.length > 0)
  }, [categories, visibleTasks, sortMode])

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
      reorderable={canReorder}
      isDropTarget={canReorder && dropIndex === i && dragId !== task.id}
      canMoveUp={i > 0}
      canMoveDown={i < activeTasks.length - 1}
      onMoveUp={canReorder ? () => moveActive(task.id, i - 1) : undefined}
      onMoveDown={canReorder ? () => moveActive(task.id, i + 1) : undefined}
      onDragStartTask={(e) => handleDragStart(e, task.id)}
      onDragEndTask={handleDragEnd}
      onDragOverTask={(e) => handleDragOverRow(e, i)}
      onDropTask={(e) => handleDropRow(e, i)}
    />
  )

  return (
    <div ref={rootRef} className="space-y-6">
      {showKeys && (
        <ConfirmDialog
          title="Keyboard shortcuts"
          summary="On the Tasks tab, when you are not typing in a field."
          confirmLabel="Close"
          cancelLabel="Close"
          hideConfirm
          onConfirm={() => setShowKeys(false)}
          onCancel={() => setShowKeys(false)}
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {TASK_SHORTCUTS.map((s) => (
              <div key={s.keys} className="contents">
                <dt>
                  <kbd className="px-1.5 py-0.5 rounded bg-stone-800 border border-stone-600 text-stone-200">{s.keys}</kbd>
                </dt>
                <dd className="text-stone-300">{s.does}</dd>
              </div>
            ))}
          </dl>
        </ConfirmDialog>
      )}
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold text-stone-100">
          Tasks
          <button
            type="button"
            onClick={() => setShowKeys(true)}
            className="ml-2 align-middle text-xs font-normal px-1.5 py-0.5 rounded border border-stone-700 text-stone-400 hover:text-stone-200"
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
          >
            ⌨
          </button>
        </h2>
        <div className="flex items-center gap-2">
          <GoogleSyncButton />
          <button
            onClick={() => setShowForm(!showForm)}
            className={buttonPrimary}
          >
            {showForm ? 'Cancel' : '+ New Task'}
          </button>
        </div>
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

      <PlanStrip />
      <FocusStrip />

      <div className="flex items-center justify-between">
        <div role="group" aria-label="Task view" className="flex items-center gap-1 text-sm">
          <span className="text-stone-400 mr-1">View:</span>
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
          <button
            type="button"
            aria-pressed={sortMode === 'category'}
            onClick={() => setSortMode('category')}
            title="Grouped by category (course), your order inside each"
            className={`px-3 py-1 rounded-full border transition-colors ${
              sortMode === 'category'
                ? 'border-emerald-600 bg-emerald-800/40 text-emerald-200'
                : 'border-stone-700 text-stone-400 hover:border-stone-500'
            }`}
          >
            Category
          </button>
          <button
            type="button"
            aria-pressed={sortMode === 'calendar'}
            onClick={() => setSortMode('calendar')}
            title="Month calendar of due dates"
            className={`px-3 py-1 rounded-full border transition-colors ${
              sortMode === 'calendar'
                ? 'border-emerald-600 bg-emerald-800/40 text-emerald-200'
                : 'border-stone-700 text-stone-400 hover:border-stone-500'
            }`}
          >
            Calendar
          </button>
        </div>
        {sortMode === 'manual' && filtering && <span className="text-xs text-stone-400">Clear filters to reorder</span>}
      </div>

      {activeTasks.length > 0 && (
        <TaskFilterBar ref={searchRef} filter={filter} onChange={setFilter} categories={categories} shown={visibleTasks.length} total={activeTasks.length} />
      )}

      {filtering && activeTasks.length > 0 && visibleTasks.length === 0 && (
        <p className="text-center text-stone-400 py-6">No tasks match these filters.</p>
      )}

      {sortMode === 'manual' && visibleTasks.length > 0 && (
        <ul aria-label="Tasks" className="space-y-2">
          {visibleTasks.map((task) => renderRow(task, rowIndex.get(task.id) ?? 0))}
        </ul>
      )}

      {sortMode === 'calendar' && activeTasks.length > 0 && <CalendarView tasks={visibleTasks} allTasks={tasks} />}

      {sortMode === 'category' && categoryGroups && (
        <div className="space-y-5">
          {categoryGroups.map(({ key, name, rows }) => (
            <section key={key || 'none'} aria-labelledby={`cat-${key || 'none'}`}>
              <h3 id={`cat-${key || 'none'}`} className="text-sm font-semibold flex items-center gap-2 mb-2 text-stone-300">
                {name ? (
                  <span className="px-2 py-0.5 rounded-full border" style={{ color: categoryColors(name).text, background: categoryColors(name).background, borderColor: categoryColors(name).border }}>
                    {name}
                  </span>
                ) : (
                  'No category'
                )}
                <span className="text-xs font-normal px-1.5 py-0.5 rounded-full bg-stone-800 text-stone-400">{rows.length}</span>
              </h3>
              <ul aria-label={`${name || 'No category'} tasks`} className="space-y-2">
                {rows.map((task) => renderRow(task, rowIndex.get(task.id) ?? 0))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {sortMode === 'due' && groupedActive && visibleTasks.length > 0 && (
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
                  <p className="text-xs text-stone-400 py-1">{empty}</p>
                )}
              </section>
            )
          })}
        </div>
      )}

      {tasks.length === 0 && fruitCount === 0 && <Welcome />}

      {activeTasks.length === 0 && (tasks.length > 0 || fruitCount > 0) && (
        <p className="text-center text-stone-400 py-8">
          {completedTasks.length > 0
            ? 'All done. Your tree is growing: add the next task above, or have a look on the Tree tab.'
            : 'No tasks right now. Type one above and press Enter.'}
        </p>
      )}

      {completedTasks.length > 0 && (
        <details className="text-stone-400">
          <summary className="cursor-pointer text-sm hover:text-stone-300">
            Completed ({completedTasks.length})
          </summary>
          <div className="mt-2 space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearCompletedTasks}
                title="Remove completed tasks — their fruits stay on the tree"
                className="text-xs px-3 py-1.5 rounded border border-stone-700 text-stone-400 hover:text-stone-200 hover:border-stone-500 transition-colors"
              >
                Clear completed
              </button>
            </div>
            <ul aria-label="Completed tasks" className="space-y-1">
              {completedTasks.map((task) => (
                <li key={task.id} className="flex items-center gap-2 p-2 text-sm text-stone-400">
                  <button
                    onClick={() => handleToggle(task.id)}
                    aria-label={`Un-complete task: ${task.name}`}
                    className="inline-flex items-center justify-center min-w-6 min-h-6 flex-shrink-0 text-emerald-600 hover:text-emerald-400"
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
