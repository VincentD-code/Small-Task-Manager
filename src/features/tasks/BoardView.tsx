import { useMemo, useState } from 'react'
import { boardColumns, boardStacks, type BoardColumn, type BoardMode } from '../../domain/board'
import { categoryColors, categoryKey, type CategorySide } from '../../domain/categories'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { isWaiting, returnLabel } from '../../domain/recurrence'
import type { Task } from '../../domain/types'
import { safeStorage } from '../../platform/storage'
import { addToColumn, clearCompletedTasks, deleteWithGrowth, moveCategoryToBoard, moveOnBoard, placeBefore, startAgain, toggleTaskCompletion } from '../../state/actions'
import { useTaskStore } from '../../state/taskStore'
import { Icon } from '../../ui/icons'
import { PixelIcon, type PixelName } from '../../ui/PixelIcon'
import { buttonSmall, toggleSmall } from '../../ui/styles'
import { withTransition } from '../../ui/transition'
import { AddCard } from './AddCard'
import { BoardTabs } from './BoardTabs'
import { CategoryDialog } from './CategoryDialog'
import type { MoveChoice } from './MoveButtons'
import { TaskRow } from './TaskRow'

const MODE_KEY = 'task-tree-board'
const MODES: readonly { id: BoardMode; label: string }[] = [
  { id: 'progress', label: 'By progress' },
  { id: 'category', label: 'By category' },
]
const COLUMN_ICON: Readonly<Record<string, PixelName>> = { todo: 'seed', doing: 'sapling', done: 'basket' }
/** Cards drawn per column before "Show more": long columns would stutter. */
const CARDS_AT_ONCE = 25
/** Finished ones matter less. */
const DONE_AT_FIRST = 10

/**
 * The board takes the window's width, 1.5rem from its edges, and steps out of
 * the page's narrow column to do so: centred there up to `lg`, then with the
 * left margin set in App. 4rem = both margins and the scrollbar.
 */
const FULL_WIDTH = 'md:ml-[calc(50%-50vw+2rem)] md:w-[calc(100vw-4rem)] max-w-[140rem] lg:ml-[calc(0.5rem-max(1.5rem,7vw))]'

/** Which side of a column the pointer is on: its outer quarters mean beside it, the rest above or below. */
function sideAt(e: React.DragEvent): CategorySide {
  const r = e.currentTarget.getBoundingClientRect()
  const x = (e.clientX - r.left) / (r.width || 1)
  if (x < 0.25) return 'before'
  if (x > 0.75) return 'after'
  return e.clientY < r.top + r.height / 2 ? 'above' : 'below'
}
/** The line that shows where a dragged category will land. */
const LANDING: Readonly<Record<CategorySide, string>> = {
  before: 'inset-y-2 left-0 w-1.5',
  after: 'inset-y-2 right-0 w-1.5',
  above: 'inset-x-2 top-0 h-1.5',
  below: 'inset-x-2 bottom-0 h-1.5',
}

interface Props {
  /** Unfinished tasks after filtering. */
  tasks: readonly Task[]
  allTasks: readonly Task[]
  glide: boolean
  /** The open board; '' = every task. */
  boardId: string
  onOpenBoard: (id: string) => void
}

/**
 * Kanban board. Drag a card to another column, onto a card (goes before it)
 * or onto a board's tab; "Move to …" in its ⋯ menu and Board in its details
 * are the keyboard path. Harvest completes the task. A category's column is
 * dragged by its heading: beside, above or below another one, or onto a
 * board's tab with its tasks; its settings button is the keyboard path.
 */
export function BoardView({ tasks, allTasks, glide, boardId, onOpenBoard }: Props) {
  const [mode, setMode] = useState<BoardMode>(() => (safeStorage.get(MODE_KEY) === 'category' ? 'category' : 'progress'))
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [before, setBefore] = useState<string | null>(null)
  const [shown, setShown] = useState<Readonly<Record<string, number>>>({})
  const kept = useTaskStore((s) => s.categories)
  const updateTask = useTaskStore((s) => s.updateTask)
  const moveCategory = useTaskStore((s) => s.moveCategory)
  /** Title of the category being dragged, and where it would land. */
  const [moving, setMoving] = useState<string | null>(null)
  const [landing, setLanding] = useState<{ id: string; side: CategorySide } | null>(null)
  /** The category being edited; null = a new one. */
  const [editing, setEditing] = useState<{ name: string | null } | null>(null)
  /** Side by side, each a stack of columns; only categories are ever stacked. */
  const stacks = useMemo((): BoardColumn[][] => {
    const here = (list: readonly Task[]) => (boardId === '' ? list : list.filter((t) => t.boardId === boardId))
    const places = mode === 'category' ? boardStacks(allTasks, kept, boardId) : []
    const all = boardColumns(here(tasks), here(allTasks), mode, places.flat())
    if (mode === 'progress') return all.map((c) => [c])
    const none = all[all.length - 1]
    let next = 0
    const named = places.map((stack) => stack.map(() => all[next++]))
    // An empty "No category" beside real ones is only noise.
    return named.length > 0 && none.tasks.length === 0 && !dragging ? named : [...named, [none]]
  }, [tasks, allTasks, mode, boardId, dragging, kept])
  const columns = stacks.flat()

  /** Step by step, for keyboard and touch. */
  const movesOf = (title: string): MoveChoice[] => {
    const named = stacks.filter((stack) => stack[0].id !== '')
    const at = named.findIndex((stack) => stack.some((c) => c.id === categoryKey(title)))
    if (at === -1) return []
    const stack = named[at]
    const row = stack.findIndex((c) => c.id === categoryKey(title))
    const put = (side: CategorySide, other: BoardColumn | undefined) => (other ? () => withTransition(() => moveCategory(title, side, other.title)) : null)
    // Out of a stack first, then past the next one.
    const beside = stack.find((c) => c.id !== categoryKey(title))
    const left = named[at - 1]
    return [
      { label: '← Move left', run: put('before', beside ?? left?.[0]) },
      { label: 'Move right →', run: put('after', beside ?? named[at + 1]?.[0]) },
      ...(beside
        ? [
            { label: '↑ Move up', run: put('above', stack[row - 1]) },
            { label: '↓ Move down', run: put('below', stack[row + 1]) },
          ]
        : [{ label: left ? `Put under ${left[left.length - 1].title}` : 'Put under the column to the left', run: put('below', left?.[left.length - 1]) }]),
    ]
  }

  const move = (id: string, column: string, title: string) => withTransition(() => moveOnBoard(id, mode, column, title))
  const endDrag = () => {
    setDragging(null)
    setOver(null)
    setBefore(null)
    setMoving(null)
    setLanding(null)
  }
  const dropOnBoard = (to: string) => {
    endDrag()
    withTransition(() => {
      if (moving) moveCategoryToBoard(moving, boardId, to)
      else if (dragging) updateTask(dragging, { boardId: to })
    })
  }

  const renderColumn = (c: BoardColumn) => {
    const limit = shown[c.id] ?? (mode === 'progress' && c.id === 'done' ? DONE_AT_FIRST : CARDS_AT_ONCE)
    return (
      // Drop target only; the ⋯ menu is the keyboard path.
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
      <div
        key={c.id}
        role="group"
        aria-label={`${c.title} column`}
        // Entering answers too: a quick flick drops before the first dragover.
        onDragEnter={(e) => (dragging || moving) && e.preventDefault()}
        onDragOver={(e) => {
          if (moving && c.id !== '') {
            e.preventDefault()
            const side = sideAt(e)
            if (landing?.id !== c.id || landing.side !== side) setLanding({ id: c.id, side })
          }
          if (!dragging) return
          e.preventDefault()
          setOver(c.id)
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
          setOver(null)
          setBefore(null)
          setLanding(null)
        }}
        onDrop={(e) => {
          e.preventDefault()
          if (moving) {
            const side = sideAt(e)
            endDrag()
            if (c.id !== '') withTransition(() => moveCategory(moving, side, c.title))
            return
          }
          const id = dragging
          const target = before
          endDrag()
          if (!id) return
          withTransition(() => {
            if (!c.tasks.some((t) => t.id === id)) moveOnBoard(id, mode, c.id, c.title)
            if (target) placeBefore(id, target)
          })
        }}
        className={`glass board-bed relative rounded-2xl p-2 pb-5 transition ${mode === 'progress' ? 'min-h-48' : 'min-h-32'} ${over === c.id ? 'ring-2 ring-emerald-500' : ''} ${moving === c.title && mode === 'category' ? 'opacity-50' : ''}`}
      >
        {landing?.id === c.id && moving !== c.title && <span aria-hidden="true" data-landing={landing.side} className={`pointer-events-none absolute z-10 rounded-full bg-emerald-400 ${LANDING[landing.side]}`} />}
        {/* The settings button is the keyboard path. */}
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <h3
          draggable={mode === 'category' && c.id !== ''}
          onDragStart={(e) => {
            // Firefox only drags what carries data.
            e.dataTransfer?.setData('text/plain', c.title)
            setMoving(c.title)
          }}
          onDragEnd={endDrag}
          title={mode === 'category' && c.id !== '' ? 'Drag to move: beside, above or below another category, or onto a board' : undefined}
          className={`flex items-center gap-2 px-2 pb-2 pt-1 text-sm font-semibold text-stone-100 ${mode === 'category' && c.id !== '' ? 'cursor-grab active:cursor-grabbing' : ''}`}
        >
          {mode === 'progress' ? (
            <PixelIcon name={COLUMN_ICON[c.id]} color="#ef6a6a" className="h-5 w-5" />
          ) : (
            <PixelIcon name="leaf" className="h-4 w-4" />
          )}
          <span className="min-w-0 truncate" style={mode === 'category' && c.id !== '' ? { color: categoryColors(c.title).text } : undefined}>
            {c.title}
          </span>
          {c.hint && <span className="font-normal text-stone-400">{c.hint}</span>}
          <span className="ml-auto text-xs font-normal tabular-nums text-stone-400">{c.tasks.length}</span>
          {mode === 'progress' && c.id === 'done' && c.tasks.some((t) => !isWaiting(t)) && (
            <button type="button" className={buttonSmall} title="Remove these finished tasks (repeating ones stay); their fruits stay on the tree" onClick={() => clearCompletedTasks(boardId || undefined)}>
              Clear
            </button>
          )}
          {mode === 'category' && c.id !== '' && (
            <button type="button" className="-my-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-300 hover:bg-stone-700/60 hover:text-stone-50" aria-label={`Edit category ${c.title}`} title="Rename, move or delete this category" onClick={() => setEditing({ name: c.title })}>
              <Icon name="settings" className="h-4 w-4" />
            </button>
          )}
        </h3>
        <ul aria-label={`${c.title} tasks`} className="space-y-1.5">
          {c.tasks.slice(0, limit).map((t) =>
            t.isCompleted ? (
              // The fruit button is the keyboard path.
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
              <li
                key={t.id}
                draggable
                onDragStart={() => setDragging(t.id)}
                onDragEnd={endDrag}
                className="task-row quiet-host flex cursor-grab items-center gap-2.5 rounded-xl bg-stone-800/40 px-3 py-2 text-sm text-stone-300"
                style={glide ? { viewTransitionName: `task-${t.id}` } : undefined}
              >
                <button
                  type="button"
                  onClick={() => withTransition(() => toggleTaskCompletion(t.id))}
                  aria-label={`Un-complete task: ${t.name}`}
                  title="Un-complete (removes its fruit)"
                  className="shrink-0 rounded-full transition hover:scale-110"
                >
                  <PixelIcon name="fruit" color={spectrumFor(t.difficulty).css} className="h-6 w-6" />
                </button>
                <span className="min-w-0 flex-1 break-words">
                  {t.name}
                  {isWaiting(t) && <span className="block text-xs text-stone-400">{returnLabel(t)}</span>}
                </span>
                <button type="button" className={`${buttonSmall} quiet shrink-0`} aria-label={`Do ${t.name} again`} title="Back on your list now, with fresh steps; its fruit stays" onClick={() => withTransition(() => startAgain(t.id))}>
                  Again
                </button>
                {!isWaiting(t) && (
                  <button type="button" className={`${buttonSmall} quiet shrink-0`} aria-label={`Delete ${t.name} with its fruit`} title="Deletes the task, its fruit and the growth it gave" onClick={() => withTransition(() => deleteWithGrowth(t.id))}>
                    Delete
                  </button>
                )}
              </li>
            ) : (
              <TaskRow
                key={t.id}
                task={t}
                card
                glide={glide}
                isDropTarget={before === t.id && dragging !== t.id}
                onToggle={toggleTaskCompletion}
                moves={columns.filter((to) => to.id !== c.id).map((to) => ({ label: `Move to ${to.title}`, run: () => move(t.id, to.id, to.title) }))}
                onDragStartTask={() => setDragging(t.id)}
                onDragEndTask={endDrag}
                onDragOverTask={() => dragging && setBefore(t.id)}
              />
            ),
          )}
        </ul>
        {!(mode === 'progress' && c.id === 'done') && (
          <AddCard column={c.title} onAdd={(input) => withTransition(() => addToColumn({ ...input, boardId: input.boardId ?? boardId }, mode, c.id, c.title))} />
        )}
        {c.tasks.length > limit && (
          <button type="button" className={`${buttonSmall} mt-2 w-full`} onClick={() => setShown({ ...shown, [c.id]: limit + CARDS_AT_ONCE })}>
            Show {Math.min(CARDS_AT_ONCE, c.tasks.length - limit)} more of {c.tasks.length - limit}
          </button>
        )}
        {c.tasks.length === 0 && <p className="px-2 py-8 text-center text-xs text-stone-400">{c.id === 'done' ? 'Drop a task here to pick its fruit.' : c.id === 'doing' ? 'Drop a task here when you start it.' : 'Drop a task here.'}</p>}
      </div>
    )
  }

  return (
    <section aria-label="Board" className={`space-y-3 ${FULL_WIDTH}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BoardTabs current={boardId} onOpen={(id) => withTransition(() => onOpenBoard(id))} dragging={dragging !== null || moving !== null} onDropOn={dropOnBoard} />
        <div role="group" aria-label="Board columns" className="flex flex-wrap gap-1.5">
          {mode === 'category' && (
            <button type="button" className={buttonSmall} onClick={() => setEditing({ name: null })}>
              + New category
            </button>
          )}
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              className={toggleSmall(mode === m.id)}
              onClick={() => {
                safeStorage.set(MODE_KEY, m.id)
                withTransition(() => setMode(m.id))
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex snap-x items-start gap-3 -mb-64 overflow-x-auto pb-72">
        {stacks.map((stack) => (
          <div key={stack[0].id} className={`flex min-w-64 ${mode === 'category' ? 'max-w-xl' : ''} flex-1 snap-start flex-col gap-3`}>
            {stack.map(renderColumn)}
          </div>
        ))}
      </div>
      {editing && (
        <CategoryDialog
          name={editing.name}
          onClose={() => setEditing(null)}
          boardId={boardId}
          moves={editing.name === null ? undefined : movesOf(editing.name)}
        />
      )}
    </section>
  )
}
