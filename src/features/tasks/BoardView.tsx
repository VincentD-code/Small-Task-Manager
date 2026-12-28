import { useMemo, useState } from 'react'
import { boardColumns, type BoardMode } from '../../domain/board'
import { categoryColors } from '../../domain/categories'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import type { Task } from '../../domain/types'
import { safeStorage } from '../../platform/storage'
import { moveOnBoard, toggleTaskCompletion } from '../../state/actions'
import { toggleSmall } from '../../ui/styles'
import { withTransition } from '../../ui/transition'
import { TaskRow } from './TaskRow'

const MODE_KEY = 'task-tree-board'
const MODES: readonly { id: BoardMode; label: string }[] = [
  { id: 'progress', label: 'By progress' },
  { id: 'category', label: 'By category' },
]

/**
 * Kanban board. Drag a card to another column, or use "Move to …" in its
 * ⋯ menu (the keyboard path). Harvest completes the task.
 */
export function BoardView({ tasks, allTasks, glide }: { tasks: readonly Task[]; allTasks: readonly Task[]; glide: boolean }) {
  const [mode, setMode] = useState<BoardMode>(() => (safeStorage.get(MODE_KEY) === 'category' ? 'category' : 'progress'))
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const columns = useMemo(() => boardColumns(tasks, allTasks, mode), [tasks, allTasks, mode])

  const move = (id: string, column: string, title: string) => withTransition(() => moveOnBoard(id, mode, column, title))

  return (
    <section aria-label="Board" className="space-y-3 lg:w-[min(68rem,86vw)]">
      <div role="group" aria-label="Board columns" className="flex gap-1.5">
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
      <div className="flex snap-x items-start gap-3 -mb-64 overflow-x-auto pb-72">
        {columns.map((c) => (
          // Drop target only; the ⋯ menu is the keyboard path.
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
          <div
            key={c.id}
            role="group"
            aria-label={`${c.title} column`}
            onDragOver={(e) => {
              if (!dragging) return
              e.preventDefault()
              setOver(c.id)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragging && !c.tasks.some((t) => t.id === dragging)) move(dragging, c.id, c.title)
              setDragging(null)
              setOver(null)
            }}
            className={`glass min-h-40 min-w-64 flex-1 snap-start rounded-2xl p-2 transition-shadow ${over === c.id ? 'ring-2 ring-emerald-500' : ''}`}
          >
            <h3 className="flex items-baseline gap-2 px-2 pb-2 pt-1 text-sm font-semibold text-stone-100">
              {mode === 'category' && c.id !== '' && (
                <span aria-hidden="true" className="h-2.5 w-2.5 self-center rounded-full" style={{ background: categoryColors(c.title).text }} />
              )}
              {c.title}
              {c.hint && <span className="font-normal text-stone-400">{c.hint}</span>}
              <span className="ml-auto text-xs font-normal tabular-nums text-stone-400">{c.tasks.length}</span>
            </h3>
            <ul aria-label={`${c.title} tasks`} className="space-y-1.5">
              {c.tasks.map((t) =>
                t.isCompleted ? (
                  // The bud button is the keyboard path.
                  // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                  <li
                    key={t.id}
                    draggable
                    onDragStart={() => setDragging(t.id)}
                    onDragEnd={() => setDragging(null)}
                    className="task-row flex cursor-grab items-center gap-2.5 rounded-xl bg-stone-800/40 px-3 py-2.5 text-sm text-stone-400"
                    style={glide ? { viewTransitionName: `task-${t.id}` } : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => withTransition(() => toggleTaskCompletion(t.id))}
                      aria-label={`Un-complete task: ${t.name}`}
                      title="Un-complete (removes its fruit)"
                      className="h-5 w-5 shrink-0 rounded-full transition hover:scale-110"
                      style={{ background: spectrumFor(t.difficulty).css }}
                    />
                    <span className="line-through">{t.name}</span>
                  </li>
                ) : (
                  <TaskRow
                    key={t.id}
                    task={t}
                    card
                    glide={glide}
                    onToggle={toggleTaskCompletion}
                    moves={columns.filter((to) => to.id !== c.id).map((to) => ({ label: `Move to ${to.title}`, run: () => move(t.id, to.id, to.title) }))}
                    onDragStartTask={() => setDragging(t.id)}
                    onDragEndTask={() => {
                      setDragging(null)
                      setOver(null)
                    }}
                  />
                ),
              )}
            </ul>
            {c.tasks.length === 0 && <p className="px-2 py-6 text-center text-xs text-stone-400">{c.id === 'done' ? 'Drop a task here to finish it.' : 'Drop a task here.'}</p>}
          </div>
        ))}
      </div>
    </section>
  )
}
