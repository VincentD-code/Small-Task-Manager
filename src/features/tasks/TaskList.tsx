import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTaskStore } from '../../state/taskStore'
import type { NewTaskInput, Task } from '../../domain/types'
import { isWaiting } from '../../domain/recurrence'
import { DATE_GROUPS, dateGroup, isActive, sortByDue, sortByManual } from '../../domain/task-dates'
import type { DateGroup } from '../../domain/task-dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { clearCompletedTasks, deleteWithGrowth, startAgain, toggleTaskCompletion } from '../../state/actions'
import { TaskForm } from './TaskForm'
import { QuickAdd } from './QuickAdd'
import { PlanStrip } from './PlanStrip'
import { FocusStrip } from './FocusStrip'
import { InactiveTasks } from './InactiveTasks'
import { Welcome } from './Welcome'
import { GoogleSyncButton } from './GoogleSync'
import { useCategories, useSeasonPoints } from '../../state/hooks'
import { CategoryDialog } from './CategoryDialog'
import { useFruitStore } from '../../state/fruitStore'
import { useGoogleSync } from '../../state/google-sync'
import { BoardTabs } from './BoardTabs'
import { BoardView } from './BoardView'
import { TaskBank } from './TaskBank'
import { TaskRow } from './TaskRow'
import { readOpenBoard, writeOpenBoard } from '../../platform/flags'
import { safeStorage } from '../../platform/storage'
import { buttonSmall, iconButton, panel } from '../../ui/styles'
import { Icon } from '../../ui/icons'
import { TimeRings } from '../../ui/TimeRings'
import { useMinute } from '../../ui/use-minute'
import { withTransition } from '../../ui/transition'
import { greeting } from '../../domain/time-rings'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { TaskFilterBar } from './TaskFilterBar'
import { TASK_SHORTCUTS, useTaskShortcuts } from './use-task-shortcuts'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { EMPTY_FILTER, filterTasks, isFilterActive, NO_CATEGORY } from '../../domain/task-filter'
import { categoryColors, categoryKey } from '../../domain/categories'

// Its own file: most visits never open the calendar.
const CalendarView = lazy(() => import('./CalendarView').then((m) => ({ default: m.CalendarView })))

const SORT_KEY = 'task-tree-sort'

type SortMode = 'manual' | 'due' | 'category' | 'board' | 'calendar'

const VIEWS: readonly { id: SortMode; label: string; title: string }[] = [
  { id: 'manual', label: 'Manual', title: 'Your order (drag or Move up/down)' },
  { id: 'due', label: 'Due date', title: 'Soonest due date first' },
  { id: 'category', label: 'Category', title: 'Grouped by category (course), your order inside each' },
  { id: 'board', label: 'Board', title: 'Kanban board: drag tasks between columns' },
  { id: 'calendar', label: 'Calendar', title: 'Month calendar of due dates' },
]
/** Longer lists change at once: animating every row would stutter. */
const MAX_GLIDING = 60

function initialSort(): SortMode {
  const v = safeStorage.get(SORT_KEY)
  return v === 'due' || v === 'category' || v === 'board' || v === 'calendar' ? v : 'manual'
}

export function TaskList() {
  const tasks = useTaskStore((s) => s.tasks)
  const fruitCount = useFruitStore((s) => s.fruits.length)
  const addTask = useTaskStore((s) => s.addTask)
  const moveTask = useTaskStore((s) => s.moveTask)
  const [showForm, setShowForm] = useState(false)
  /** What quick add held when the full form was opened. */
  const [typed, setTyped] = useState<NewTaskInput | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const now = useMinute()
  const calendarOn = useGoogleSync((s) => s.calendar)
  const grown = useTreeGrowthStore((s) => s.tree?.grownPoints ?? 0)
  const season = Math.max(grown, useSeasonPoints().points)
  const [sortMode, setSortMode] = useState<SortMode>(initialSort)
  const boards = useTaskStore((s) => s.boards)
  const [boardPref, setBoardPref] = useState(readOpenBoard)
  // A deleted board falls back to every task.
  const boardId = boards.some((b) => b.id === boardPref) ? boardPref : ''
  /** The board on screen ('' = every task): lists show only its tasks, and new ones go to it. The calendar shows all. */
  const addTo = sortMode === 'calendar' ? '' : boardId
  const openBoard = (id: string) => {
    writeOpenBoard(id)
    setBoardPref(id)
  }
  const updateTask = useTaskStore((s) => s.updateTask)
  const categories = useCategories()
  const [editedCategory, setEditedCategory] = useState<string | null>(null)
  const [chosenFilter, setFilter] = useState(EMPTY_FILTER)
  // A renamed or deleted category must not leave an empty list behind.
  const filter = useMemo(
    () => (chosenFilter.category === '' || chosenFilter.category === NO_CATEGORY || categories.some((c) => categoryKey(c.name) === categoryKey(chosenFilter.category)) ? chosenFilter : { ...chosenFilter, category: '' }),
    [chosenFilter, categories],
  )
  const searchRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [showKeys, setShowKeys] = useState(false)
  const [showBank, setShowBank] = useState(false)
  useTaskShortcuts(rootRef, useCallback(() => setShowKeys(true), []))
  const filtering = isFilterActive(filter)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  // Persisted UI pref (keys under task-tree-*); Manual is the default.
  useEffect(() => {
    safeStorage.set(SORT_KEY, sortMode)
  }, [sortMode])

  const handleToggle = toggleTaskCompletion

  const activeUnsorted = useMemo(() => tasks.filter(isActive), [tasks])
  const activeTasks = useMemo(
    () => (sortMode === 'due' ? sortByDue(activeUnsorted) : sortByManual(activeUnsorted)),
    [activeUnsorted, sortMode],
  )
  const shownActive = useMemo(() => (addTo === '' ? activeTasks : activeTasks.filter((t) => t.boardId === addTo)), [activeTasks, addTo])
  const visibleTasks = useMemo(() => filterTasks(shownActive, filter), [shownActive, filter])
  // Reordering works on the whole list, so it pauses while filtering.
  const canReorder = sortMode === 'manual' && !filtering
  const completedTasks = useMemo(() => tasks.filter((t) => t.isCompleted && !isWaiting(t) && (addTo === '' || t.boardId === addTo)), [tasks, addTo])
  const inactiveTasks = useMemo(() => tasks.filter((t) => (t.paused || isWaiting(t)) && (addTo === '' || t.boardId === addTo)), [tasks, addTo])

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
  const renderRow = (task: Task, i: number) => {
    // Step over tasks of other boards, which are not on screen.
    const at = visibleTasks.indexOf(task)
    const above = visibleTasks[at - 1] as Task | undefined
    const below = visibleTasks[at + 1] as Task | undefined
    const stepTo = (other: Task | undefined) => () => other && moveActive(task.id, rowIndex.get(other.id) ?? i)
    return (
    <TaskRow
      key={task.id}
      task={task}
      onToggle={handleToggle}
      glide={visibleTasks.length <= MAX_GLIDING}
      reorderable={canReorder}
      isDropTarget={canReorder && dropIndex === i && dragId !== task.id}
      canMoveUp={above !== undefined}
      canMoveDown={below !== undefined}
      onMoveUp={canReorder ? stepTo(above) : undefined}
      onMoveDown={canReorder ? stepTo(below) : undefined}
      onDragStartTask={(e) => handleDragStart(e, task.id)}
      onDragEndTask={handleDragEnd}
      onDragOverTask={(e) => handleDragOverRow(e, i)}
      onDropTask={(e) => handleDropRow(e, i)}
    />
    )
  }

  return (
    <div ref={rootRef} className="space-y-4">
      {showBank && <TaskBank boardId={addTo} onClose={() => setShowBank(false)} />}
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
      <div className="flex items-center gap-4">
        <TimeRings season={season / 100} />
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-semibold tracking-tight text-stone-50 on-scene">{greeting(now)}</h2>
          <PlanStrip />
        </div>
      </div>

      <QuickAdd
        onMore={(input) => {
          setTyped(input)
          setShowForm(!showForm)
        }}
        moreOpen={showForm} boardId={addTo} />

      {showForm && (
        <TaskForm
          onSubmit={(task) => {
            addTask(task)
            setShowForm(false)
          }}
          onCancel={() => setShowForm(false)}
          boardId={addTo}
          initial={typed}
        />
      )}
      <FocusStrip />

      <div className="drawer-tools flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Task view" className="glass flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full p-1 text-sm [scrollbar-width:none]">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={sortMode === v.id}
              onClick={() => withTransition(() => setSortMode(v.id))}
              title={v.title}
              className={`relative shrink-0 whitespace-nowrap rounded-full px-2 py-1 sm:px-3 transition-colors ${sortMode === v.id ? 'text-stone-50' : 'text-stone-300 hover:text-stone-50'}`}
            >
              {sortMode === v.id && <span aria-hidden="true" className="absolute inset-0 rounded-full bg-stone-700 [view-transition-name:view-pill]" />}
              <span className="relative">{v.label}</span>
            </button>
          ))}
        </div>
        <div className="glass flex items-center rounded-full p-0.5">
          {sortMode === 'manual' && filtering && <span className="pl-3 text-xs text-stone-300">Clear filters to reorder</span>}
          {shownActive.length > 0 && (
            <button
              type="button"
              className={iconButton}
              aria-label="Search and filter"
              aria-expanded={filtering || showFilters}
              title="Search and filter ( / )"
              onClick={() => {
                if (!showFilters) searchRef.current?.focus()
                setShowFilters(!showFilters)
              }}
            >
              <Icon name="search" />
            </button>
          )}
          <button type="button" onClick={() => setShowBank(true)} className={iconButton} aria-label="Task bank" title="Task bank: add something you have done before">
            <Icon name="bank" />
          </button>
          <button type="button" onClick={() => setShowKeys(true)} className={iconButton} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
            <span aria-hidden="true" className="text-sm font-semibold">?</span>
          </button>
          <GoogleSyncButton />
        </div>
      </div>

      {(sortMode === 'manual' || sortMode === 'due' || sortMode === 'category') && (tasks.length > 0 || boards.length > 0) && (
        <BoardTabs
          current={boardId}
          onOpen={(id) => withTransition(() => openBoard(id))}
          dragging={dragId !== null}
          onDropOn={(id) => {
            if (dragId) updateTask(dragId, { boardId: id })
            handleDragEnd()
          }}
        />
      )}

      {shownActive.length > 0 && (
        <div className="drawer" data-open={filtering || showFilters}>
          <div>
            <TaskFilterBar ref={searchRef} filter={filter} onChange={setFilter} categories={categories} shown={visibleTasks.length} total={shownActive.length} />
          </div>
        </div>
      )}

      {filtering && shownActive.length > 0 && visibleTasks.length === 0 && (
        <p className="text-center text-stone-400 py-6">No tasks match these filters.</p>
      )}

      {sortMode === 'manual' && visibleTasks.length > 0 && (
        <ul aria-label="Tasks" className={`${panel} divide-y divide-stone-700/50`}>
          {visibleTasks.map((task) => renderRow(task, rowIndex.get(task.id) ?? 0))}
        </ul>
      )}

      {sortMode === 'board' && (
        <BoardView
          key={boardId}
          tasks={visibleTasks}
          allTasks={tasks}
          glide={visibleTasks.length <= MAX_GLIDING}
          boardId={boardId}
          onOpenBoard={openBoard}
        />
      )}

      {sortMode === 'calendar' && (tasks.length > 0 || calendarOn) && <div className={`${panel} p-3 lg:w-[min(68rem,86vw)]`}><Suspense fallback={<p className="py-10 text-center text-sm text-stone-400">Opening the calendar…</p>}><CalendarView tasks={visibleTasks} allTasks={tasks} /></Suspense></div>}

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
                {name && (
                  <button type="button" className="inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-300 hover:bg-stone-700/60 hover:text-stone-50" aria-label={`Edit category ${name}`} title="Rename or delete this category" onClick={() => setEditedCategory(name)}>
                    <Icon name="settings" className="h-4 w-4" />
                  </button>
                )}
              </h3>
              <ul aria-label={`${name || 'No category'} tasks`} className={`${panel} divide-y divide-stone-700/50`}>
                {rows.map((task) => renderRow(task, rowIndex.get(task.id) ?? 0))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {editedCategory !== null && <CategoryDialog name={editedCategory} onClose={() => setEditedCategory(null)} />}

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
                  <ul aria-label={`${title} tasks`} className={`${panel} divide-y divide-stone-700/50`}>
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

      {shownActive.length === 0 && (sortMode === 'manual' || sortMode === 'due' || sortMode === 'category') && (tasks.length > 0 || fruitCount > 0) && (
        <p className={`${panel} px-6 py-8 text-center text-stone-300`}>
          {addTo !== ''
            ? 'Nothing to do on this board. Add a task above, or open All to see the rest.'
            : completedTasks.length > 0
            ? 'All done. Your tree is growing: add the next task above, or have a look on the Tree tab.'
            : 'No tasks right now. Type one above and press Enter.'}
        </p>
      )}

      <InactiveTasks tasks={inactiveTasks} />

      {completedTasks.length > 0 && sortMode !== 'board' && (
        <details className="glass rounded-2xl px-4 py-2.5 text-stone-300">
          <summary className="cursor-pointer text-sm hover:text-stone-300">
            Completed ({completedTasks.length})
          </summary>
          <div className="mt-2 space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => clearCompletedTasks(addTo || undefined)}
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
                  <button type="button" className={`${buttonSmall} ml-auto shrink-0`} aria-label={`Do ${task.name} again`} title="Back on your list, with fresh steps; its fruit stays" onClick={() => withTransition(() => startAgain(task.id))}>
                    Do it again
                  </button>
                  <button type="button" className={`${buttonSmall} shrink-0`} aria-label={`Delete ${task.name} with its fruit`} title="Deletes the task, its fruit and the growth it gave" onClick={() => withTransition(() => deleteWithGrowth(task.id))}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </div>
  )
}
