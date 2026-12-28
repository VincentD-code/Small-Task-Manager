/**
 * Cross-store game actions. Components (and the Dev tab) call these instead
 * of wiring stores together themselves, so every path follows the same
 * rules: complete → fruit → growth → effects.
 */
import type { NewTaskInput, Task } from '../domain/types'
import type { BoardMode } from '../domain/board'
import { categoryKey } from '../domain/categories'
import { isActive, sortByManual } from '../domain/task-dates'
import { isWaiting, returnLabel } from '../domain/recurrence'
import { bankEntryOf, bankKey, bankTaskInput, type BankEntry, type BankItem } from '../domain/task-bank'
import { rescheduleOverdue } from '../domain/plan'
import { growthPointsFor, stageForPoints } from '../engine/fruits'
import { fruitGrowth, growthOfSteps, stepGrowth, workMinutes } from '../domain/growth'
import { fruitIdForBud } from '../engine/pixel/fruits'
import { GROVE_SPECIES, pixelRecipeFor } from '../engine/pixel/recipes'
import { generateSkeleton } from '../engine/pixel/skeleton'
import { emit } from '../platform/events'
import { clearFocusSession, readFocusSession, startFocusSession } from './focus-session'
import { useFruitStore } from './fruitStore'
import { useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

/** What the season's fruits are worth, plus any carried head start. */
function fruitPoints(): number {
  return growthPointsFor(useFruitStore.getState().fruits, useTreeGrowthStore.getState().carryPoints)
}

/** Current season's growth points: fruits, plus the finished steps of open tasks. */
const seasonPoints = () => fruitPoints() + growthOfSteps(useTaskStore.getState().tasks)

/** Grow the season's tree to what the fruits earn (never shrinks). */
function growForFruits(): void {
  try {
    useTreeGrowthStore.getState().grow(seasonPoints())
  } catch {
    // Growth problems must never break completing a task.
  }
}

/** The id that roots a finished bud's fruit where the bud hung. */
function rootedBudId(budId: string, growth: number): string {
  const { tree } = useTreeGrowthStore.getState()
  if (!tree) return budId
  const earned = fruitPoints()
  return fruitIdForBud(generateSkeleton(pixelRecipeFor(tree.species), tree.seed), budId, growth, earned, Math.max(earned, tree.grownPoints))
}

/**
 * Complete an active task: mark it done, root one fruit, grow the tree.
 * Returns true when a fruit actually rooted (and emits `fruit-rooted`).
 * Reads fresh state, so a rapid double call can't strand a ghost fruit.
 */
export function completeTask(id: string): boolean {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task || task.isCompleted) return false
  // A focus session's bud becomes this fruit, where it already hangs.
  const session = readFocusSession()
  const bud = session?.taskId === id ? session : null
  const stageBefore = stageForPoints(seasonPoints())
  // Finishing stops the clock.
  useTaskStore.getState().stopTimer(id)
  useTaskStore.getState().toggleTask(id)
  const done = useTaskStore.getState().tasks.find((t) => t.id === id)
  const minutes = workMinutes(done ?? task)
  const growth = fruitGrowth({ difficulty: task.difficulty, minutes, grownEarlier: task.grownEarlier })
  const fromSteps = Math.min(growth, stepGrowth(done ? { ...done, isCompleted: false } : task))
  let rooted = false
  let fruitId: string | null = null
  try {
    const before = useFruitStore.getState().fruits.length
    const known = new Set(useFruitStore.getState().fruits.map((f) => f.id))
    useFruitStore.getState().addFruit({
      ...(bud ? { id: rootedBudId(bud.budId, growth) } : {}),
      taskId: task.id,
      taskName: task.name,
      difficulty: task.difficulty,
      completedAt: done?.completedAt ?? new Date().toISOString(),
      minutes,
      grownEarlier: task.grownEarlier,
    })
    rooted = useFruitStore.getState().fruits.length > before
    fruitId = useFruitStore.getState().fruits.find((f) => !known.has(f.id))?.id ?? null
  } catch {
    // never break completion on fruit issues
  }
  if (done) useTaskStore.getState().bankTask(bankEntryOf(done))
  if (bud) clearFocusSession()
  growForFruits()
  if (rooted) {
    const stageAfter = stageForPoints(seasonPoints())
    emit('fruit-rooted', {
      taskId: task.id,
      taskName: task.name,
      difficulty: task.difficulty,
      growth,
      fromSteps,
      worldTree: stageAfter >= 10,
      reachedWorldTree: stageBefore < 10 && stageAfter >= 10,
      returns: done ? returnLabel(done) : '',
      undo: () => undoCompletion(task, fruitId),
    })
  }
  return rooted
}

/** A completion was taken back: without any fruit left, the bank has nothing to remember. */
function unbankIfNeverDone(name: string): void {
  const { archive, pastSeasons } = useTreeGrowthStore.getState()
  const key = bankKey(name)
  const done = [useFruitStore.getState().fruits, ...[...archive, ...pastSeasons].map((s) => s.fruits)].some((list) => list.some((f) => bankKey(f.taskName) === key))
  if (!done) useTaskStore.getState().unbankTask(name)
}

/** Add a task from the bank, to `boardId` or else the board it was on. The toast offers Undo. */
export function addFromBank(entry: BankEntry, boardId = ''): void {
  useTaskStore.getState().addTask(bankTaskInput(entry, boardId))
  const added = useTaskStore.getState().tasks.at(-1)
  if (added) emit('tasks-undoable', { text: `Added "${added.name}"`, undo: () => useTaskStore.getState().removeTask(added.id) })
}

/** Take a task out of the bank; doing it again brings it back. Fruits stay. */
export function removeFromBank({ times: _times, ...entry }: BankItem): void {
  const before = useTaskStore.getState().bank.find((e) => bankKey(e.name) === bankKey(entry.name))
  useTaskStore.getState().bankTask({ ...entry, hidden: true })
  emit('tasks-undoable', { text: `Removed "${entry.name}" from the task bank`, undo: () => (before ? useTaskStore.getState().bankTask(before) : useTaskStore.getState().unbankTask(entry.name)) })
}

/**
 * Honest un-complete: the task becomes active again and its latest fruit is
 * removed. The tree keeps its branches (growth never shrinks).
 */
export function uncompleteTask(id: string): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task || !task.isCompleted) return
  useTaskStore.getState().toggleTask(id)
  try {
    useFruitStore.getState().removeLatestForTask(id)
  } catch {
    // never break un-completion on fruit issues
  }
  unbankIfNeverDone(task.name)
}

/**
 * Undo a completion exactly: the task gets back its fields from before
 * (streak, due date, reminder) and that one fruit goes. Branches stay,
 * like any un-complete (growth never shrinks).
 */
export function undoCompletion(before: Task, fruitId: string | null): void {
  useTaskStore.getState().restoreTasks([before])
  if (fruitId) useFruitStore.getState().removeFruit(fruitId)
  unbankIfNeverDone(before.name)
}

/** Delete a task; the toast offers Undo. Its fruits stay on the tree. */
export function deleteTask(id: string): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task) return
  useTaskStore.getState().removeTask(id)
  emit('tasks-undoable', { text: `Deleted "${task.name}"`, undo: () => useTaskStore.getState().restoreTasks([task]) })
}

/**
 * Delete a finished task with everything it gave this season: all its fruits
 * and their growth. Past seasons keep theirs. The toast offers Undo.
 */
export function deleteWithGrowth(id: string): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task?.isCompleted) return
  const { tree, generation } = useTreeGrowthStore.getState()
  const fruits = useFruitStore.getState().fruits.filter((f) => f.taskId === id)
  const before = seasonPoints()
  useTaskStore.getState().removeTask(id)
  for (const f of fruits) useFruitStore.getState().removeFruit(f.id)
  unbankIfNeverDone(task.name)
  const after = seasonPoints()
  // Points past World Tree were never part of the tree's size.
  useTreeGrowthStore.getState().shrinkBy(Math.min(100, before) - Math.min(100, after))
  const what = fruits.length === 0 ? '' : ` with ${fruits.length === 1 ? 'its fruit' : `its ${fruits.length} fruits`} (−${before - after} growth)`
  emit('tasks-undoable', {
    text: `Deleted "${task.name}"${what}`,
    undo: () => {
      useTaskStore.getState().restoreTasks([task])
      useTaskStore.getState().bankTask(bankEntryOf(task))
      // The fruits belong to that season's tree; a new one has begun.
      if (useTreeGrowthStore.getState().generation !== generation) return
      for (const f of fruits) useFruitStore.getState().addFruit(f)
      if (tree) useTreeGrowthStore.getState().grow(tree.grownPoints)
    },
  })
}

/** Set a task aside (inactive), or make it active again; the toast offers Undo. */
export function setTaskPaused(id: string, paused: boolean): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task || task.isCompleted || paused === (task.paused === true)) return
  if (readFocusSession()?.taskId === id) clearFocusSession()
  useTaskStore.getState().setPaused(id, paused)
  // Undo doesn't bring a stopped timer back.
  emit('tasks-undoable', { text: paused ? `"${task.name}" is inactive` : `"${task.name}" is active again`, undo: () => useTaskStore.getState().restoreTasks([{ ...task, timerStartedAt: null }]) })
}

/** Do a finished task again, fresh, without waiting or remaking it. Its fruit stays. */
export function startAgain(id: string): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task?.isCompleted) return
  useTaskStore.getState().startRound(id)
  emit('tasks-undoable', { text: `"${task.name}" is on your list again`, undo: () => useTaskStore.getState().restoreTasks([task]) })
}

/** Clear completed tasks (of one board, if given), but not repeating ones, which come back; the toast offers Undo. Their fruits stay. */
export function clearCompletedTasks(boardId?: string): void {
  const done = useTaskStore.getState().tasks.filter((t) => t.isCompleted && !isWaiting(t) && (boardId === undefined || t.boardId === boardId))
  if (done.length === 0) return
  useTaskStore.getState().clearCompleted(boardId)
  emit('tasks-undoable', {
    text: `Cleared ${done.length} completed task${done.length === 1 ? '' : 's'}`,
    undo: () => useTaskStore.getState().restoreTasks(done),
  })
}

/** Move every overdue task to `day` (a local day key); the toast offers Undo. */
export function moveOverdueTo(day: string, label: string, nowMs = Date.now()): number {
  const tasks = useTaskStore.getState().tasks
  const changes = rescheduleOverdue(tasks, day, nowMs)
  if (changes.length === 0) return 0
  const ids = new Set(changes.map((c) => c.id))
  const before = tasks.filter((t) => ids.has(t.id))
  for (const c of changes) {
    const { id, ...change } = c
    useTaskStore.getState().updateTask(id, change)
  }
  emit('tasks-undoable', {
    text: `Moved ${changes.length} overdue task${changes.length === 1 ? '' : 's'} to ${label}`,
    undo: () => useTaskStore.getState().restoreTasks(before),
  })
  return changes.length
}

/** The checkbox: complete an active task or un-complete a finished one. */
export function toggleTaskCompletion(id: string): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task) return
  if (task.isCompleted) uncompleteTask(id)
  else completeTask(id)
}

/** Tick or un-tick a step. A finished one grows the tree by its share of the task. */
export function toggleStep(taskId: string, stepId: string): void {
  const stageBefore = stageForPoints(seasonPoints())
  useTaskStore.getState().toggleSubtask(taskId, stepId)
  growForFruits()
  if (stageBefore < 10 && stageForPoints(seasonPoints()) >= 10) emit('world-tree-reached', {})
}

/** A card was moved to another board column (`title` names a category's). */
export function moveOnBoard(id: string, mode: BoardMode, column: string, title = ''): void {
  if (mode === 'category') {
    useTaskStore.getState().updateTask(id, { category: column === '' ? '' : title })
    return
  }
  if (column === 'done') {
    completeTask(id)
    return
  }
  uncompleteTask(id)
  useTaskStore.getState().setDoing(id, column === 'doing')
}

/** Put an active task right before another one in the manual order. */
export function placeBefore(id: string, beforeId: string): void {
  if (id === beforeId) return
  const others = sortByManual(useTaskStore.getState().tasks.filter((t) => isActive(t) && t.id !== id))
  const at = others.findIndex((t) => t.id === beforeId)
  if (at !== -1) useTaskStore.getState().moveTask(id, at)
}

/** A new board, optionally filled with a category's tasks. Returns its id, or null. */
export function createBoard(name: string, fromCategory = ''): string | null {
  const id = useTaskStore.getState().addBoard(name)
  if (!id || !fromCategory) return id
  const key = categoryKey(fromCategory)
  // The category moves in too, so its next tasks land here.
  useTaskStore.getState().addCategory(fromCategory, id)
  for (const t of useTaskStore.getState().tasks) if (t.boardId === '' && categoryKey(t.category) === key) useTaskStore.getState().updateTask(t.id, { boardId: id })
  return id
}

/** Delete a board; its tasks stay. The toast offers Undo. */
export function deleteBoard(id: string): void {
  const { boards, tasks, categories, removeBoard, restoreBoard } = useTaskStore.getState()
  const index = boards.findIndex((b) => b.id === id)
  if (index === -1) return
  const board = boards[index]
  const on = tasks.filter((t) => t.boardId === id).map((t) => t.id)
  const its = categories.filter((c) => c.boardId === id).map((c) => c.name)
  removeBoard(id)
  emit('tasks-undoable', { text: `Deleted the board "${board.name}". Its tasks are still here.`, undo: () => restoreBoard(board, index, on, its) })
}

/** Rename a category everywhere (an existing name joins the two). The toast offers Undo. Returns the new name. */
export function renameCategory(from: string, to: string): string | null {
  const undo = categoryUndo(from)
  const name = useTaskStore.getState().renameCategory(from, to)
  if (name && name !== from) emit('tasks-undoable', { text: `"${from}" is now "${name}"`, undo })
  return name
}

/** Delete a category; its tasks stay, without one. The toast offers Undo. */
export function deleteCategory(name: string): void {
  const undo = categoryUndo(name)
  useTaskStore.getState().removeCategory(name)
  emit('tasks-undoable', { text: `Deleted the category "${name}". Its tasks are still here.`, undo })
}

/** Move a category with its tasks (those of board `from`, or all for '') to a board ('' = none). The toast offers Undo. */
export function moveCategoryToBoard(name: string, from: string, to: string): void {
  if (from === to) return
  const undo = categoryUndo(name)
  useTaskStore.getState().sendCategory(name, from, to)
  const board = useTaskStore.getState().boards.find((b) => b.id === to)
  emit('tasks-undoable', { text: board ? `Moved "${name}" to the board "${board.name}"` : `Took "${name}" off its board`, undo })
}

/** Remembers the categories as they are; call the result to put them back. */
function categoryUndo(name: string): () => void {
  const { categories, categoryLinks, bank, tasks, restoreCategories } = useTaskStore.getState()
  const mine = new Map(tasks.filter((t) => categoryKey(t.category) === categoryKey(name)).map((t) => [t.id, { category: t.category, boardId: t.boardId }] as const))
  return () => restoreCategories({ categories, categoryLinks, bank }, mine)
}

/** Tasks typed or pasted into a board column. */
export function addToColumn(inputs: readonly NewTaskInput[], mode: BoardMode, column: string, title = ''): void {
  const ids = addTasks(inputs.map((input) => (mode === 'category' && !input.category && column !== '' ? { ...input, category: title } : input)))
  if (mode === 'progress' && column === 'doing') for (const id of ids) useTaskStore.getState().setDoing(id, true)
}

/** Add tasks; for several at once (a pasted list) the toast offers Undo. Returns their ids. */
export function addTasks(inputs: readonly NewTaskInput[]): string[] {
  const before = new Set(useTaskStore.getState().tasks.map((t) => t.id))
  for (const input of inputs) useTaskStore.getState().addTask(input)
  const added = useTaskStore.getState().tasks.filter((t) => !before.has(t.id)).map((t) => t.id)
  if (added.length > 1) emit('tasks-undoable', { text: `Added ${added.length} tasks`, undo: () => added.forEach((id) => useTaskStore.getState().removeTask(id)) })
  return added
}

/** Add a task and complete it at once (Dev tab simulation). Returns its id. */
export function addAndCompleteTask(input: NewTaskInput): string | null {
  useTaskStore.getState().addTask(input)
  const list = useTaskStore.getState().tasks
  const task = list[list.length - 1]
  if (!task) return null
  completeTask(task.id)
  return task.id
}

/** Add a task and start a focus session on it (Focus tab). */
export function addAndFocusTask(input: NewTaskInput, minutes: number): boolean {
  useTaskStore.getState().addTask(input)
  const task = useTaskStore.getState().tasks.at(-1)
  return !!task && startFocusSession(task.id, Date.now(), minutes)
}

/**
 * Archive the season (tree + fruits) to the Grove and plant `nextSpecies`
 * (a locked species falls back to grove). Tasks are not touched.
 * Returns the species actually planted. `names`: for the season that ends
 * (left as it is when not given) and the one that begins.
 */
export function startSeason(nextSpecies: string, names: { ending?: string; next?: string } = {}): string {
  const { seasonGoal, setSeasonGoal } = useTreeGrowthStore.getState()
  if (names.ending !== undefined) setSeasonGoal({ name: names.ending, endDay: seasonGoal?.endDay ?? null })
  useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits, nextSpecies, seasonPoints())
  useTaskStore.getState().settleSteps()
  useFruitStore.getState().clear()
  // A carried head start grows the new seed straight away.
  growForFruits()
  if (names.next?.trim()) setSeasonGoal({ name: names.next, endDay: null })
  const planted = useTreeGrowthStore.getState().tree?.species ?? GROVE_SPECIES
  emit('season-started', { season: useTreeGrowthStore.getState().generation + 1, species: planted })
  return planted
}
