/**
 * Merge-only task import (`task-tree-tasks` v1). Pure: parsing and planning
 * have no side effects and mint no ids — the store applies the plan.
 * Format and merge rules: docs/product/tasks.md → "Import".
 */
import { boardByTag, cleanBoardName, type Board } from './board'
import { boardOfCategory, type CategoryEntry } from './categories'
import { cleanRepeatDays } from './recurrence'
import type { NewTaskInput, RepeatType, Task, TaskUpdate } from './types'
import { MAX_JSON_FILE_BYTES, asRecord, clampDifficulty, clampInt } from './sanitize'
import { cleanStepDetails, sameStepDetails, type StepDetails } from './steps'
import { parseDueDate, toDateInputValue } from './task-fields'

export const TASK_IMPORT_FORMAT = 'task-tree-tasks'
export const TASK_IMPORT_VERSION = 1
export const MAX_IMPORT_TASKS = 1000
const MAX_EXTERNAL_ID_LENGTH = 200

/** A subtask as the plan describes it: `id` present = keep that existing
 * subtask (and its tick); absent = new, the store mints the id. */
export interface PlannedSubtask extends StepDetails {
  id?: string
  name: string
  isCompleted: boolean
}

/** One valid item from the file, already converted to addTask input. */
export interface ImportItem {
  externalId: string
  input: Omit<NewTaskInput, 'subtasks'> & { externalId: string; subtasks: PlannedSubtask[] }
  /** The board's name, if the file gives one. */
  board: string | null
  /** The source said this task is done. Not applied in v1 (counted only). */
  markedDoneInSource: boolean
  /** Fields that were repaired, e.g. "difficulty clamped". Empty = clean. */
  repairs: string[]
}

export interface ImportSkip {
  /** 0-based position in the file's `tasks` array. */
  index: number
  externalId: string | null
  reason: string
}

export interface ParsedImport {
  ok: true
  source: string
  sourceId: string
  exportedAt: string | null
  items: ImportItem[]
  skipped: ImportSkip[]
}

export interface ImportError {
  ok: false
  error: string
}

export interface ImportUpdate {
  id: string
  externalId: string
  /** Only the plan-owned fields that differ from the existing task. */
  changes: Omit<TaskUpdate, 'subtasks'> & { subtasks?: PlannedSubtask[] }
}

/** Where tasks can go: the user's boards, and which board each category is on. */
export interface ImportPlaces {
  boards: readonly Board[]
  categories: readonly CategoryEntry[]
}

export interface ImportPlan {
  source: string
  sourceId: string
  /** New tasks, in file order. */
  toAdd: ImportItem['input'][]
  toUpdate: ImportUpdate[]
  /** Tasks that get a board: new ones, and old ones that had none. */
  placedOnBoards: number
  /** Board names in the file that no board here has, in file order. */
  unknownBoards: string[]
  /** Active matches whose plan-owned fields already equal the file. */
  unchanged: number
  /** Completed matches: left untouched whatever the file says. */
  unchangedCompleted: number
  skipped: ImportSkip[]
  /** Active tasks of this source that the file no longer lists. Never deleted. */
  missingFromFile: number
  /** New items the source marked done; imported as active (v1). */
  markedDoneInSource: number
}

const REPEAT_TYPES: readonly RepeatType[] = ['none', 'daily', 'weekly', 'monthly', 'every_x_days']
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Local "YYYY-MM-DD" → stored ISO (local midnight). Rejects impossible
 * dates such as 2027-02-30 that Date would roll over into March. */
function convertDueDate(raw: unknown): { value: string | null; ok: boolean } {
  if (raw === null || raw === undefined || raw === '') return { value: null, ok: true }
  if (typeof raw !== 'string' || !DAY_RE.test(raw)) return { value: null, ok: false }
  const iso = parseDueDate(raw)
  if (!iso || toDateInputValue(iso) !== raw) return { value: null, ok: false }
  return { value: iso, ok: true }
}

function convertReminder(raw: unknown): { value: string | null; ok: boolean } {
  if (raw === null || raw === undefined || raw === '') return { value: null, ok: true }
  if (typeof raw !== 'string') return { value: null, ok: false }
  const t = new Date(raw).getTime()
  return Number.isNaN(t) ? { value: null, ok: false } : { value: new Date(t).toISOString(), ok: true }
}

function parseItem(raw: unknown, sourceId: string): { item: ImportItem } | { reason: string; externalId: string | null } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { reason: 'not an object', externalId: null }
  const r = asRecord(raw)
  const externalId = typeof r.externalId === 'string' ? r.externalId.trim() : ''
  if (!externalId) return { reason: 'missing externalId', externalId: null }
  if (externalId.length > MAX_EXTERNAL_ID_LENGTH) return { reason: 'externalId too long', externalId: null }
  if (!externalId.startsWith(`${sourceId}:`)) return { reason: `externalId must start with "${sourceId}:"`, externalId }

  const repairs: string[] = []
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : 'Untitled'
  if (name === 'Untitled' && r.name !== 'Untitled') repairs.push('empty name')

  const difficulty = clampDifficulty(r.difficulty)
  if (r.difficulty !== difficulty) repairs.push('difficulty clamped')
  const estimatedTime = clampInt(r.estimatedTime, 0, 10080, 0)
  if (r.estimatedTime !== estimatedTime) repairs.push('estimatedTime clamped')

  let repeatType: RepeatType = 'none'
  if (REPEAT_TYPES.includes(r.repeatType as RepeatType)) repeatType = r.repeatType as RepeatType
  else if (r.repeatType !== undefined) repairs.push('unknown repeatType')
  let repeatInterval = clampInt(r.repeatInterval, 0, 3650, 0)
  if (r.repeatInterval !== undefined && r.repeatInterval !== repeatInterval) repairs.push('repeatInterval clamped')
  if (repeatType === 'every_x_days' && repeatInterval < 1) {
    repeatInterval = 1
    repairs.push('repeatInterval clamped')
  }

  const repeatDays = cleanRepeatDays(repeatType, r.repeatDays)

  const due = convertDueDate(r.dueDate)
  if (!due.ok) repairs.push('invalid dueDate')
  const reminder = convertReminder(r.reminder)
  if (!reminder.ok) repairs.push('invalid reminder')

  if (r.board !== undefined && r.board !== null && typeof r.board !== 'string') repairs.push('invalid board')

  const subtasksRaw = Array.isArray(r.subtasks) ? r.subtasks : []
  const subtasks: PlannedSubtask[] = []
  for (const s of subtasksRaw) {
    const sr = asRecord(s)
    const sName = typeof sr.name === 'string' ? sr.name.trim() : ''
    if (sName) subtasks.push({ name: sName, isCompleted: false, ...cleanStepDetails(sr) })
  }
  if (subtasks.length !== subtasksRaw.length) repairs.push('empty subtasks dropped')

  return {
    item: {
      externalId,
      board: cleanBoardName(r.board) || null,
      markedDoneInSource: r.isCompleted === true,
      repairs: [...new Set(repairs)],
      input: {
        externalId,
        name,
        description: typeof r.description === 'string' ? r.description : '',
        category: typeof r.category === 'string' ? r.category.trim() : '',
        difficulty,
        estimatedTime,
        dueDate: due.value,
        reminder: reminder.value,
        repeatType,
        repeatInterval,
        // Older files don't have it: then the task's own days stay.
        ...(repeatDays ? { repeatDays } : {}),
        subtasks,
      },
    },
  }
}

/** The JSON in a chat answer: without the words and the code fence around it. */
function jsonIn(text: string): string {
  const plain = text.trim()
  if (plain.startsWith('{') && plain.endsWith('}')) return plain
  const start = plain.indexOf('{')
  const end = plain.lastIndexOf('}')
  return start === -1 || end < start ? plain : plain.slice(start, end + 1)
}

/** Validate a `task-tree-tasks` v1 file. Bad items are repaired or skipped
 * with a reason; only file-level problems are errors. Never throws. */
export function parseTaskImport(text: string): ParsedImport | ImportError {
  if (text.length > MAX_JSON_FILE_BYTES) return { ok: false, error: 'File too large (>20MB).' }
  let data: unknown
  try {
    data = JSON.parse(jsonIn(text))
  } catch {
    return { ok: false, error: 'Not a valid JSON file.' }
  }
  const root = asRecord(data)
  if (root.format !== TASK_IMPORT_FORMAT) return { ok: false, error: `Not a task import file (expected format "${TASK_IMPORT_FORMAT}").` }
  if (root.version !== TASK_IMPORT_VERSION) return { ok: false, error: `Unsupported task import version: ${String(root.version)}.` }
  const sourceId = typeof root.sourceId === 'string' ? root.sourceId.trim() : ''
  if (!sourceId) return { ok: false, error: 'The file has no sourceId.' }
  if (!Array.isArray(root.tasks)) return { ok: false, error: 'The file has no tasks list.' }
  if (root.tasks.length > MAX_IMPORT_TASKS) return { ok: false, error: `Too many tasks (${root.tasks.length}; the limit is ${MAX_IMPORT_TASKS}).` }

  const items: ImportItem[] = []
  const skipped: ImportSkip[] = []
  const seen = new Set<string>()
  for (let i = 0; i < root.tasks.length; i++) {
    const res = parseItem(root.tasks[i], sourceId)
    if ('reason' in res) {
      skipped.push({ index: i, externalId: res.externalId, reason: res.reason })
      continue
    }
    if (seen.has(res.item.externalId)) {
      // Ambiguous: which one should a re-import update? Refuse the file.
      return { ok: false, error: `Duplicate externalId in file: ${res.item.externalId}` }
    }
    seen.add(res.item.externalId)
    items.push(res.item)
  }
  const source = typeof root.source === 'string' && root.source.trim() ? root.source.trim() : sourceId
  const exportedAt = typeof root.exportedAt === 'string' ? root.exportedAt : null
  return { ok: true, source, sourceId, exportedAt, items, skipped }
}

/** Merge subtasks by name: a name that still exists keeps its id and the
 * user's tick, and its details unless the file has others; new names start
 * unticked; names the file dropped go. */
export function mergeSubtasks(existing: Task['subtasks'], incoming: PlannedSubtask[]): PlannedSubtask[] {
  const pool = [...(existing ?? [])]
  return incoming.map((s) => {
    const i = pool.findIndex((e) => e.name.trim() === s.name)
    if (i === -1) return { ...s, isCompleted: false }
    const [match] = pool.splice(i, 1)
    return { ...cleanStepDetails(match), ...s, id: match.id, isCompleted: match.isCompleted }
  })
}

function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b
  return new Date(a).getTime() === new Date(b).getTime()
}

/** Due dates compare by LOCAL day, so a time-zone change between imports
 * doesn't turn into an update of every task. */
function sameDueDay(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b
  return toDateInputValue(a) === toDateInputValue(b)
}

/** The board an imported item belongs on: the one the file names, else its category's, else none. */
export function resolveImportBoard(item: ImportItem, places: ImportPlaces): { boardId: string; unknownBoard: string | null } {
  const named = item.board ? boardByTag(item.board, places.boards) : undefined
  if (named) return { boardId: named.id, unknownBoard: null }
  const byCategory = boardOfCategory(places.categories, item.input.category)
  return { boardId: places.boards.some((b) => b.id === byCategory) ? byCategory : '', unknownBoard: item.board }
}

function diffItem(t: Task, input: ImportItem['input'], boardId: string): ImportUpdate['changes'] {
  const changes: ImportUpdate['changes'] = {}
  // Fill only: a board the user chose is never changed.
  if (t.boardId === '' && boardId !== '') changes.boardId = boardId
  if (t.name !== input.name) changes.name = input.name
  if (t.description !== input.description) changes.description = input.description
  if (t.category !== input.category) changes.category = input.category
  if (t.difficulty !== input.difficulty) changes.difficulty = input.difficulty
  if (t.estimatedTime !== input.estimatedTime) changes.estimatedTime = input.estimatedTime
  if (!sameDueDay(t.dueDate, input.dueDate)) changes.dueDate = input.dueDate
  if (!sameInstant(t.reminder, input.reminder)) changes.reminder = input.reminder
  if (t.repeatType !== input.repeatType) changes.repeatType = input.repeatType
  if (t.repeatInterval !== input.repeatInterval) changes.repeatInterval = input.repeatInterval
  if (input.repeatDays && String(t.repeatDays ?? '') !== String(input.repeatDays)) changes.repeatDays = input.repeatDays
  const current = t.subtasks ?? []
  const next = mergeSubtasks(current, input.subtasks)
  if (current.length !== next.length || current.some((c, i) => c.id !== next[i].id || !sameStepDetails(c, next[i]))) changes.subtasks = next
  return changes
}

/** Decide what an import would do. No side effects; order and completion
 * are never part of an update. */
export function planTaskImport(existing: Task[], parsed: ParsedImport, places: ImportPlaces = { boards: [], categories: [] }): ImportPlan {
  const byExternalId = new Map<string, Task>()
  for (const t of existing) {
    if (t.externalId && !byExternalId.has(t.externalId)) byExternalId.set(t.externalId, t)
  }
  const plan: ImportPlan = {
    source: parsed.source,
    sourceId: parsed.sourceId,
    toAdd: [],
    toUpdate: [],
    placedOnBoards: 0,
    unknownBoards: [],
    unchanged: 0,
    unchangedCompleted: 0,
    skipped: parsed.skipped,
    missingFromFile: 0,
    markedDoneInSource: 0,
  }
  const inFile = new Set<string>()
  for (const item of parsed.items) {
    inFile.add(item.externalId)
    const match = byExternalId.get(item.externalId)
    if (match?.isCompleted) {
      plan.unchangedCompleted++
      continue
    }
    const { boardId, unknownBoard } = resolveImportBoard(item, places)
    if (unknownBoard && !plan.unknownBoards.includes(unknownBoard)) plan.unknownBoards.push(unknownBoard)
    if (!match) {
      plan.toAdd.push({ ...item.input, boardId })
      if (boardId !== '') plan.placedOnBoards++
      if (item.markedDoneInSource) plan.markedDoneInSource++
    } else {
      const changes = diffItem(match, item.input, boardId)
      if (changes.boardId) plan.placedOnBoards++
      if (Object.keys(changes).length === 0) plan.unchanged++
      else plan.toUpdate.push({ id: match.id, externalId: item.externalId, changes })
    }
  }
  const prefix = `${parsed.sourceId}:`
  for (const t of existing) {
    if (!t.isCompleted && t.externalId?.startsWith(prefix) && !inFile.has(t.externalId)) plan.missingFromFile++
  }
  return plan
}

/** One-line summary for the confirm step, e.g.
 * "Add 107 · Update 0 · Skip 0 — from Exam prep study plan". */
export function summarizeImportPlan(plan: ImportPlan): string {
  return `Add ${plan.toAdd.length} · Update ${plan.toUpdate.length} · Skip ${plan.skipped.length} — from ${plan.source}`
}
