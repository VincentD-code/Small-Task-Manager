/**
 * Reads details typed into a name ("Essay friday 2h d6") wherever a name can
 * be typed: new tasks, renames, the full form, and steps. One set of rules
 * (quick-parse), so the same words mean the same everywhere. Pure.
 */
import type { Subtask, TaskUpdate } from './types'
import type { Board } from './board'
import { parseQuickAdd, parseStep, quickTaskDetails } from './quick-parse'
import { estimateForSteps, type StepDetails } from './steps'
import { newFieldSubtaskId, toDateInputValue, type TaskFieldSubtask, type TaskFieldsValue } from './task-fields'

export interface NameContext {
  now: Date
  categories: readonly string[]
  boards: readonly Board[]
}

/** Its name holds words that read as details ("Friday review"), so they belong to the name. */
const isPlainName = (name: string, now: Date) => parseQuickAdd(name, now).name === name.trim()

/** What a task's new name changes. Details count only when the old name had none that were meant as words. */
export function renameChanges(before: string, text: string, { now, boards }: NameContext): TaskUpdate {
  const typed = text.trim()
  if (!typed || typed === before) return {}
  if (before && !isPlainName(before, now)) return { name: typed }
  // Without the known categories: renaming to "Uni …" must not file it there; #uni does.
  const p = parseQuickAdd(typed, now, [], boards)
  return { ...(p.name ? { name: p.name } : {}), ...quickTaskDetails(p) }
}

/** The form with the details typed in its name moved into their fields. `before` is the saved name ('' = new). */
export function readNameField(v: TaskFieldsValue, before: string, context: NameContext): TaskFieldsValue {
  const u = renameChanges(before, v.name, context)
  const guessed = before === '' && v.category === '' ? parseQuickAdd(v.name, context.now, context.categories, context.boards).category : null
  return {
    ...v,
    name: u.name ?? v.name,
    category: u.category ?? guessed ?? v.category,
    boardId: u.boardId ?? v.boardId,
    difficulty: u.difficulty ?? v.difficulty,
    estimatedTime: u.estimatedTime ?? v.estimatedTime,
    dueDate: u.dueDate ? toDateInputValue(u.dueDate) : v.dueDate,
    ...(u.repeatType ? { repeatType: u.repeatType, repeatInterval: u.repeatInterval || 1, repeatDays: u.repeatDays ?? [] } : {}),
  }
}

/** A typed step, or null when there is no name in it. */
export function stepFromText(text: string, now: Date): (StepDetails & { name: string }) | null {
  const { name, details } = parseStep(text, now)
  return name ? { name, ...details } : null
}

/** A step under a new name, with the details typed in it. */
export function renamedStep<T extends Pick<Subtask, 'name'> & StepDetails>(step: T, before: string, text: string, now: Date): T {
  const typed = text.trim()
  if (typed === before.trim() || !typed) return { ...step, name: typed }
  if (before && parseStep(before, now).name !== before.trim()) return { ...step, name: typed }
  const { name, details } = parseStep(typed, now)
  return { ...step, ...details, name: name || before }
}

/** Several lines, a step each (list marks left out). */
export function stepsFromText(text: string, now: Date): TaskFieldSubtask[] {
  return linesOf(text).flatMap((line) => {
    const step = stepFromText(line, now)
    return step ? [{ ...step, id: newFieldSubtaskId(), isCompleted: false }] : []
  })
}

/** A pasted list longer than this is cut (it is most likely not a list of things to do). */
const MAX_LINES = 100

/** The lines of a pasted list; list marks and tick boxes are not part of a name. */
export function linesOf(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•–]\s+|\d+[.)]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim())
    .filter(Boolean)
    .slice(0, MAX_LINES)
}

/** The form with other steps; its time covers at least theirs. */
export const withSteps = (v: TaskFieldsValue, subtasks: TaskFieldSubtask[]): TaskFieldsValue => ({ ...v, subtasks, estimatedTime: estimateForSteps(v.estimatedTime, subtasks) })

/** Before saving: details in the name, steps still being renamed, and a step typed but not added yet all count. */
export function finishFields(v: TaskFieldsValue, before: string, context: NameContext): TaskFieldsValue {
  const read = readNameField(v, before, context)
  const steps = read.subtasks.map(({ was, ...s }) => (was === undefined ? s : renamedStep(s, was, s.name, context.now)))
  const next = [...steps, ...stepsFromText(read.stepDraft, context.now)]
  return withSteps({ ...read, stepDraft: '' }, next)
}
