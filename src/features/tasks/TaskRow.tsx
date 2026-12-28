import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Task } from '../../domain/types'
import { deleteTask, setTaskPaused, toggleStep } from '../../state/actions'
import { growthOfStep, growthPerStep } from '../../domain/growth'
import { categoryColors } from '../../domain/categories'
import { durationLabel, elapsedSeconds, isOverEstimate, roundSeconds, trackedLabel } from '../../domain/time-tracking'

/**
 * Estimate chip plus a start/stop timer (one runs at a time). While running
 * it re-renders every 15 s so the time moves.
 */
function TaskTimer({ task, compact }: { task: Task; compact: boolean }) {
  const startTimer = useTaskStore((s) => s.startTimer)
  const stopTimer = useTaskStore((s) => s.stopTimer)
  const running = task.timerStartedAt !== null
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [running])
  const seconds = roundSeconds(task, now)
  const est = estimateLabel(task.estimatedTime)
  const tracked = running || seconds > 0
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      {tracked ? (
        <span
          className={isOverEstimate(seconds, task.estimatedTime) ? 'text-amber-300' : running ? 'text-emerald-300' : 'text-stone-400'}
          title={`Time tracked with the timer, against the estimate${task.earlierSeconds > 0 ? `. All rounds together: ${durationLabel(elapsedSeconds(task, now))}` : ''}`}
        >
          <span aria-hidden="true">⏱{"\uFE0E"} </span>
          <span className="sr-only">Tracked: </span>
          {trackedLabel(seconds, task.estimatedTime)}
        </span>
      ) : (
        est && (
          <span className="text-stone-400" title="Estimated time">
            <span aria-hidden="true">⏱{"\uFE0E"} </span>
            <span className="sr-only">Estimate: </span>
            {est}
          </span>
        )
      )}
      {(!compact || running) && <button
        type="button"
        onClick={() => (running ? stopTimer(task.id) : startTimer(task.id))}
        aria-pressed={running}
        aria-label={`${running ? 'Stop' : 'Start'} timer for ${task.name}`}
        title={running ? 'Stop the timer' : 'Start a timer (stops any other)'}
        data-on={running}
        className={`quiet min-w-6 min-h-6 px-1 rounded-full ${running ? 'text-emerald-300 bg-emerald-900/40' : 'text-stone-400 hover:text-stone-200'}`}
      >
        {running ? '■\uFE0E' : '▶\uFE0E'}
      </button>}
    </span>
  )
}
import { useTaskStore } from '../../state/taskStore'
import { growthStage, taskProgress } from '../../domain/board'
import { PixelIcon } from '../../ui/PixelIcon'
import { dueLabel, estimateLabel, isOverdue } from '../../domain/task-dates'
import { repeatLabel } from '../../domain/recurrence'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { StudyLinksDialog } from './StudyLinksDialog'
import { TaskFields } from './TaskFields'
import { AddStep } from './AddStep'
import { StepDetails } from './StepDetails'
import { finishFields, readNameField, renameChanges } from '../../domain/typed-details'
import { firstStepDay, nextDueDay } from '../../domain/steps'
import { useNameContext } from '../../state/hooks'
import { fieldsToUpdateInput, parseDueDate, taskToFields, type TaskFieldsValue } from '../../domain/task-fields'
import { menuItem } from '../../ui/styles'
import { withTransition } from '../../ui/transition'
import { useMenuKeys } from '../../ui/menu-keys'
import { streakTier, streakTitle } from '../../domain/streak-tiers'
import { toggleTodayFocus, useFocus } from '../../state/focus'
import { readFocusMinutes, startFocusSession } from '../../state/focus-session'
import { focusMinutesFor } from '../../domain/focus-session'
import { focusIds, MAX_FOCUS } from '../../domain/focus'
import { dayKeyOf, localDayKey } from '../../domain/dates'
import { toast } from '../../ui/toast-store'

/** Ring around the checkbox per streak tier (Fresh has none). Fixed 500 shades read in both themes. */
const TIER_RING: Record<string, string> = {
  'Warming up': 'ring-2 ring-offset-1 ring-offset-stone-900 ring-amber-500',
  Committed: 'ring-2 ring-offset-1 ring-offset-stone-900 ring-orange-500',
  Rooted: 'ring-2 ring-offset-1 ring-offset-stone-900 ring-emerald-500',
  Legendary: 'ring-2 ring-offset-1 ring-offset-stone-900 ring-fuchsia-500',
}

/** The steps; on a board card they fold away, so a full column stays short. */
function Steps({ closed, label, children }: { closed: boolean; label: string; children: ReactNode }) {
  if (!closed) {
    return (
      <div className="mt-2 space-y-1">
        {children}
        <p className="text-xs text-stone-400">{label}</p>
      </div>
    )
  }
  return (
    <details className="mt-1.5 text-xs text-stone-400">
      <summary className="cursor-pointer rounded hover:text-stone-200">{label}</summary>
      <div className="mt-1.5 space-y-1">{children}</div>
    </details>
  )
}

interface TaskRowProps {
  task: Task
  onToggle: (id: string) => void
  /** A board card: the whole row drags, and `moves` join the menu. */
  card?: boolean
  moves?: readonly { label: string; run: () => void }[]
  /** Glide to its new place when the list changes. */
  glide?: boolean
  /** Manual-sort affordances. Absent when due-date sort is active. */
  reorderable?: boolean
  isDropTarget?: boolean
  canMoveUp?: boolean
  canMoveDown?: boolean
  onMoveUp?: () => void
  onMoveDown?: () => void
  onDragStartTask?: (e: React.DragEvent) => void
  onDragEndTask?: () => void
  onDragOverTask?: (e: React.DragEvent) => void
  onDropTask?: (e: React.DragEvent) => void
}

/**
 * One active task row: checkbox, click-to-edit title, badges, subtasks,
 * chevron expander (full details via the shared TaskFields block), and an
 * always-visible ⋯ menu. The old hover-only ✕ is gone — touch and keyboard
 * users get the same actions. In manual sort mode a drag grip + Move up/down
 * menu items expose reordering (drag for pointer, menu/arrows for keyboard).
 */
export function TaskRow({ task, onToggle, glide = false, card = false, moves, reorderable, isDropTarget, canMoveUp, canMoveDown, onMoveUp, onMoveDown, onDragStartTask, onDragEndTask, onDragOverTask, onDropTask }: TaskRowProps) {
  const updateTask = useTaskStore((s) => s.updateTask)

  const context = useNameContext()
  const [addingStep, setAddingStep] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(task.name)
  const [expanded, setExpanded] = useState(false)
  const [fields, setFields] = useState<TaskFieldsValue | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editingLinks, setEditingLinks] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menu = useMenuKeys(menuOpen, setMenuOpen)
  const todayFocus = focusIds(useFocus(), localDayKey(Date.now()))
  const inFocus = todayFocus.includes(task.id)

  const spec = spectrumFor(task.difficulty)
  const perStep = growthPerStep(task)
  const stepDay = firstStepDay(task)
  /** The next step, when it is what puts the task on this day. */
  const stepDue = stepDay !== null && stepDay === nextDueDay(task) && stepDay !== dayKeyOf(task.dueDate) ? { dueDate: parseDueDate(stepDay), isCompleted: false } : null
  const progress = card ? taskProgress(task) : 0

  // Close the ⋯ menu on outside click (keys: useMenuKeys).
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [menuOpen])

  const startTitleEdit = () => {
    setTitleDraft(task.name)
    setEditingTitle(true)
  }

  const commitTitle = () => {
    setEditingTitle(false)
    const changes = renameChanges(task.name, titleDraft, context())
    if (Object.keys(changes).length > 0) updateTask(task.id, changes)
  }

  const openDetails = () => {
    setFields(taskToFields(task))
    setExpanded(true)
    setMenuOpen(false)
  }

  const saveDetails = () => {
    if (!fields) {
      setExpanded(false)
      return
    }
    // Never save an empty name: fall back to the existing title.
    const patch = fieldsToUpdateInput(finishFields(fields, task.name, context()))
    if (typeof patch.name === 'string' && !patch.name.trim()) delete patch.name
    if (patch.name === task.name) delete patch.name
    updateTask(task.id, patch)
    setExpanded(false)
    setFields(null)
  }

  return (
    // The row is a drop target for drag reordering; the keyboard path is the
    // grip button and the ⋯ menu's Move up/down.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      draggable={card && !expanded && !editingTitle ? true : undefined}
      onDragStart={card ? onDragStartTask : undefined}
      onDragEnd={card ? onDragEndTask : undefined}
      onDragOver={reorderable || card ? onDragOverTask : undefined}
      onDrop={reorderable ? onDropTask : undefined}
      className={`task-row quiet-host flex items-start gap-2.5 px-3 py-3 transition-colors hover:bg-stone-700/20 ${
        isDropTarget ? 'rounded-xl ring-2 ring-emerald-500' : ''
      } ${card ? 'relative cursor-grab rounded-xl bg-stone-800/50' : ''}`}
      style={glide ? { viewTransitionName: `task-${task.id}`, viewTransitionClass: 'task-row' } : undefined}
    >
      {reorderable && (
        <span
          role="button"
          tabIndex={0}
          draggable
          aria-label={`Reorder ${task.name}`}
          title="Drag to reorder (↑/↓ keys move too)"
          onDragStart={onDragStartTask}
          onDragEnd={onDragEndTask}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              onMoveUp?.()
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              onMoveDown?.()
            }
          }}
          className="quiet mt-0.5 -mx-1 cursor-grab active:cursor-grabbing text-stone-400 hover:text-stone-200 select-none focus-visible:outline-2 focus-visible:outline-emerald-500 rounded"
        >
          <span aria-hidden="true">⠿</span>
        </span>
      )}
      <button
        // A keyboard press (detail 0) stays instant: X moves on to the next row.
        onClick={(e) => (e.detail === 0 ? onToggle(task.id) : withTransition(() => onToggle(task.id)))}
        aria-label={`Complete task: ${task.name}`}
        data-row-toggle={task.id}
        className={`mt-0.5 fruit-check w-6 h-6 sm:w-5 sm:h-5 border-2 rounded-full flex-shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 ${TIER_RING[streakTier(task.streakCount)?.name ?? ''] ?? ''}`}
        style={{ borderColor: spec.css, color: spec.css }}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          {editingTitle ? (
            <input
              // The user just clicked the title to rename it: focus belongs here.
              // oxlint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                else if (e.key === 'Escape') {
                  setTitleDraft(task.name)
                  setEditingTitle(false)
                }
              }}
              aria-label="Edit task title"
              className="font-medium text-stone-100 bg-stone-900 border border-emerald-600 rounded px-1.5 py-0.5 min-w-0 flex-1"
            />
          ) : (
            <button
              type="button"
              onClick={startTitleEdit}
              title="Click to rename"
              aria-label={`Rename task: ${task.name}`}
              className="font-medium text-stone-100 hover:text-stone-50 text-left rounded focus-visible:outline-2 focus-visible:outline-emerald-500"
            >
              {task.name}
            </button>
          )}
          {inFocus && (
            <span className="text-xs text-amber-300" title="In today's focus">
              <span aria-hidden="true">☀</span>
              <span className="sr-only">In today's focus</span>
            </span>
          )}
          <span
            className={`${card ? 'sr-only' : 'quiet'} order-last text-xs px-1.5 rounded-full text-black font-medium`}
            style={{ background: spec.css }}
            title={`${spec.name} difficulty ${task.difficulty}`}
          >
            D{task.difficulty}
            <span className="sr-only"> · {spec.name}</span>
          </span>
          {task.category.trim() && (
            <span
              className="text-xs px-2 py-0.5 rounded-full border"
              style={{ color: categoryColors(task.category).text, background: categoryColors(task.category).background, borderColor: categoryColors(task.category).border }}
            >
              {task.category.trim()}
            </span>
          )}
          <TaskTimer task={task} compact={card} />
          {task.streakCount > 1 && (
            <span className="text-xs text-amber-300" title={streakTitle(task.streakCount)}>
              {task.streakCount}-day streak
            </span>
          )}
          {dueLabel(task) && (
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                isOverdue(task) ? 'bg-red-900/60 text-red-300 font-medium' : 'bg-stone-800 text-stone-300'
              }`}
            >
              {dueLabel(task)}
            </span>
          )}
          {stepDue && (
            <span className={`text-xs px-2 py-0.5 rounded-full ${isOverdue(stepDue) ? 'bg-red-900/60 text-red-300 font-medium' : 'bg-stone-800 text-stone-300'}`} title="Its next step is due before the task">
              Step: {dueLabel(stepDue)}
            </span>
          )}
        </div>

        {card && progress > 0 && !expanded && (
          <div className="mt-2 flex items-center gap-2 text-xs text-stone-400" title="Grows with its steps and tracked time">
            <PixelIcon name={growthStage(progress, task.doing)} color={spec.css} className="h-5 w-5" />
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-700">
              <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${progress * 100}%`, background: spec.css }} />
            </span>
            <span className="tabular-nums">{Math.round(progress * 100)}%</span>
          </div>
        )}

        {task.description && !expanded && <p className="text-sm text-stone-400 mt-1 break-words line-clamp-3">{task.description}</p>}

        {task.subtasks.length > 0 && !expanded && (
          <Steps closed={card} label={`${task.subtasks.filter((s) => s.isCompleted).length} of ${task.subtasks.length} steps${perStep ? ` · +${perStep} growth each` : ''}`}>
            {task.subtasks.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm text-stone-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.isCompleted}
                  onChange={() => toggleStep(task.id, s.id)}
                  className="accent-emerald-600"
                />
                <span className="flex flex-wrap items-center gap-x-1.5">
                  <span className={s.isCompleted ? 'line-through' : ''}>{s.name}</span>
                  <StepDetails step={s} />
                  {perStep === null && growthOfStep(task, s) > 0 && <span className="text-xs">+{growthOfStep(task, s)}</span>}
                </span>
              </label>
            ))}
          </Steps>
        )}

        {addingStep && !expanded && <AddStep taskId={task.id} taskName={task.name} onClose={() => setAddingStep(false)} />}

        {repeatLabel(task) && !expanded && (
          <span className="text-xs text-stone-400 mt-1 block">{repeatLabel(task)}</span>
        )}

        {expanded && fields && (
          <div className="panel-in mt-3 rounded-xl bg-stone-900/60 p-3">
            <TaskFields value={fields} onChange={setFields} idPrefix={`edit-${task.id}`} onNameDone={() => setFields(readNameField(fields, task.name, context()))} />
            <div className="flex gap-2 justify-end mt-3">
              <button
                type="button"
                onClick={() => {
                  setExpanded(false)
                  setFields(null)
                }}
                className="px-3 py-1.5 text-sm text-stone-400 hover:text-stone-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveDetails}
                className="px-4 py-1.5 text-sm bg-emerald-700 rounded-full hover:bg-emerald-600 text-white"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          onClick={() => (expanded ? (setExpanded(false), setFields(null)) : openDetails())}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Hide' : 'Show'} details for ${task.name}`}
          title={expanded ? 'Hide details' : 'Show details'}
          className="quiet w-7 h-7 flex items-center justify-center rounded-full text-stone-400 hover:text-stone-200 hover:bg-stone-700/60 focus-visible:outline-2 focus-visible:outline-emerald-500"
        >
          <span aria-hidden="true" className={`inline-block transition-transform ${expanded ? 'rotate-180' : ''}`}>
            ▾
          </span>
        </button>
        <div ref={menuRef} className="relative">
          <button
            type="button"
            ref={menu.buttonRef}
            onClick={() => setMenuOpen(!menuOpen)}
            onKeyDown={menu.onButtonKeyDown}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`More actions for ${task.name}`}
            title="More actions"
            className="w-7 h-7 flex items-center justify-center rounded-full text-stone-300 hover:text-stone-50 hover:bg-stone-700/60 focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <span aria-hidden="true">⋯</span>
          </button>
          {menuOpen && (
            <div
              ref={menu.menuRef}
              tabIndex={-1}
              role="menu"
              aria-label={`Actions for ${task.name}`}
              onKeyDown={menu.onMenuKeyDown}
              className="pop-in absolute right-0 mt-1 w-52 overflow-hidden py-1.5 bg-stone-900 border border-stone-700 rounded-2xl shadow-2xl z-10"
            >
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  menu.closeToButton()
                  startFocusSession(task.id)
                }}
                className={menuItem}
              >
                Focus for {estimateLabel(focusMinutesFor(task, readFocusMinutes(), Date.now()))}
              </button>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  menu.closeToButton()
                  setEditingLinks(true)
                }}
                className={menuItem}
              >
                Study with…
              </button>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  setMenuOpen(false)
                  setAddingStep(true)
                }}
                className={menuItem}
              >
                Add a step
              </button>
              {moves?.map((m) => (
                <button
                  key={m.label}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => {
                    setMenuOpen(false)
                    m.run()
                  }}
                  className={menuItem}
                >
                  {m.label}
                </button>
              ))}
              {onMoveUp && (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={!canMoveUp}
                  onClick={() => {
                    menu.closeToButton()
                    onMoveUp()
                  }}
                  className={menuItem}
                >
                  Move up
                </button>
              )}
              {onMoveDown && (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={!canMoveDown}
                  onClick={() => {
                    menu.closeToButton()
                    onMoveDown()
                  }}
                  className={menuItem}
                >
                  Move down
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  menu.closeToButton()
                  if (!toggleTodayFocus(task.id)) toast({ text: `Today's focus already has ${MAX_FOCUS} tasks. Remove one first.`, tone: 'info' })
                }}
                className={menuItem}
              >
                {inFocus ? "Remove from today's focus" : "Add to today's focus"}
              </button>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  setMenuOpen(false)
                  updateTask(task.id, { repeatType: task.repeatType === 'none' ? 'weekly' : 'none' })
                }}
                className={menuItem}
              >
                {task.repeatType === 'none' ? 'Repeat every week' : 'Stop repeating'}
              </button>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  setMenuOpen(false)
                  withTransition(() => setTaskPaused(task.id, true))
                }}
                className={menuItem}
              >
                Make inactive
              </button>
              <button
                type="button"
                role="menuitem"
                  tabIndex={-1}
                onClick={openDetails}
                className="w-full text-left px-3 py-1.5 text-sm text-stone-300 hover:bg-stone-800 hover:text-stone-50"
              >
                Edit details
              </button>
              <button
                type="button"
                role="menuitem"
                  tabIndex={-1}
                onClick={() => {
                  setMenuOpen(false)
                  deleteTask(task.id)
                }}
                className="w-full text-left px-3 py-1.5 text-sm text-red-400 hover:bg-stone-800 hover:text-red-300"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
      {editingLinks && <StudyLinksDialog task={task} onClose={() => setEditingLinks(false)} />}
    </li>
  )
}
