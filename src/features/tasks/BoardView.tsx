import { useMemo, useState } from 'react'
import { boardColumns, columnCategories, type BoardMode } from '../../domain/board'
import { categoryColors, categoryKey } from '../../domain/categories'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import type { Task } from '../../domain/types'
import { safeStorage } from '../../platform/storage'
import { addToColumn, clearCompletedTasks, moveOnBoard, placeBefore, toggleTaskCompletion } from '../../state/actions'
import { useTaskStore } from '../../state/taskStore'
import { Icon } from '../../ui/icons'
import { PixelIcon, type PixelName } from '../../ui/PixelIcon'
import { buttonSmall, toggleSmall } from '../../ui/styles'
import { withTransition } from '../../ui/transition'
import { AddCard } from './AddCard'
import { BoardTabs } from './BoardTabs'
import { CategoryDialog } from './CategoryDialog'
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
 * are the keyboard path. Harvest completes the task.
 */
export function BoardView({ tasks, allTasks, glide, boardId, onOpenBoard }: Props) {
  const [mode, setMode] = useState<BoardMode>(() => (safeStorage.get(MODE_KEY) === 'category' ? 'category' : 'progress'))
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [before, setBefore] = useState<string | null>(null)
  const [shown, setShown] = useState<Readonly<Record<string, number>>>({})
  const kept = useTaskStore((s) => s.categories)
  const moveCategory = useTaskStore((s) => s.moveCategory)
  /** Categories added on this board; they may have tasks on other boards only. */
  const [pinned, setPinned] = useState<readonly string[]>([])
  /** The category being edited; null = a new one. */
  const [editing, setEditing] = useState<{ name: string | null } | null>(null)
  const columns = useMemo(() => {
    const here = (list: readonly Task[]) => (boardId === '' ? list : list.filter((t) => t.boardId === boardId))
    const all = boardColumns(here(tasks), here(allTasks), mode, columnCategories(here(allTasks), allTasks, kept, pinned))
    // An empty "No category" beside real ones is only noise.
    return mode === 'category' && all.length > 1 ? all.filter((c) => c.id !== '' || c.tasks.length > 0 || dragging) : all
  }, [tasks, allTasks, mode, boardId, dragging, kept, pinned])
  const named = columns.filter((c) => c.id !== '')
  const editedAt = editing?.name ? named.findIndex((c) => c.id === categoryKey(editing.name!)) : -1

  const move = (id: string, column: string, title: string) => withTransition(() => moveOnBoard(id, mode, column, title))
  const endDrag = () => {
    setDragging(null)
    setOver(null)
    setBefore(null)
  }

  return (
    <section aria-label="Board" className={`space-y-3 ${FULL_WIDTH}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BoardTabs current={boardId} onOpen={(id) => withTransition(() => onOpenBoard(id))} dragging={dragging} onDropped={endDrag} />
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
        {columns.map((c) => {
          const limit = shown[c.id] ?? (mode === 'progress' && c.id === 'done' ? DONE_AT_FIRST : CARDS_AT_ONCE)
          return (
            // Drop target only; the ⋯ menu is the keyboard path.
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <div
              key={c.id}
              role="group"
              aria-label={`${c.title} column`}
              // Entering answers too: a quick flick drops before the first dragover.
              onDragEnter={(e) => dragging && e.preventDefault()}
              onDragOver={(e) => {
                if (!dragging) return
                e.preventDefault()
                setOver(c.id)
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
                setOver(null)
                setBefore(null)
              }}
              onDrop={(e) => {
                e.preventDefault()
                const id = dragging
                const target = before
                endDrag()
                if (!id) return
                withTransition(() => {
                  if (!c.tasks.some((t) => t.id === id)) moveOnBoard(id, mode, c.id, c.title)
                  if (target) placeBefore(id, target)
                })
              }}
              className={`glass board-bed min-h-48 min-w-64 ${mode === 'category' ? 'max-w-xl' : ''} flex-1 snap-start rounded-2xl p-2 pb-5 transition-shadow ${over === c.id ? 'ring-2 ring-emerald-500' : ''}`}
            >
              <h3 className="flex items-center gap-2 px-2 pb-2 pt-1 text-sm font-semibold text-stone-100">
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
                {mode === 'progress' && c.id === 'done' && c.tasks.length > 0 && (
                  <button type="button" className={buttonSmall} title="Remove these finished tasks; their fruits stay on the tree" onClick={() => clearCompletedTasks(boardId || undefined)}>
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
                      className="task-row flex cursor-grab items-center gap-2.5 rounded-xl bg-stone-800/40 px-3 py-2 text-sm text-stone-300"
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
                      <span className="min-w-0 break-words">{t.name}</span>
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
        })}
      </div>
      {editing && (
        <CategoryDialog
          name={editing.name}
          onClose={() => setEditing(null)}
          onSaved={(name) => setPinned([...pinned, name])}
          onMove={(by) => moveCategory(editing.name!, by < 0 ? 'before' : 'after', named[editedAt + by].title)}
          canMoveLeft={editedAt > 0}
          canMoveRight={editedAt !== -1 && editedAt < named.length - 1}
        />
      )}
    </section>
  )
}
