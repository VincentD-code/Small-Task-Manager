/**
 * Export tasks in the `task-tree-tasks` format the importer reads (review
 * I-T8), so a study plan can go back to its spreadsheet with what is done.
 *
 * One file holds one source: imported tasks keep their `externalId`
 * (`<sourceId>:<key>`), so the plan's own tool can match them and a
 * re-import here updates instead of duplicating. Tasks made in the app
 * export as source `local` (for other tools; importing that file
 * back here would add copies, so Backup is the way to move a whole list).
 */
import type { Board } from './board'
import type { Task } from './types'
import { localDayKey } from './dates'
import { cleanStepDetails } from './steps'
import { TASK_IMPORT_FORMAT, TASK_IMPORT_VERSION } from './task-import'

export const LOCAL_SOURCE_ID = 'local'

export interface ExportSource {
  sourceId: string
  /** How many tasks it holds; `done` of them completed. */
  count: number
  done: number
}

/** The `<sourceId>` of an imported task, or the local source. */
export function sourceOf(t: Pick<Task, 'externalId'>): string {
  const id = t.externalId
  const i = id ? id.indexOf(':') : -1
  return id && i > 0 ? id.slice(0, i) : LOCAL_SOURCE_ID
}

/** Sources present in the list, imported ones first (by size), local last. */
export function exportSources(tasks: readonly Task[]): ExportSource[] {
  const by = new Map<string, ExportSource>()
  for (const t of tasks) {
    const sourceId = sourceOf(t)
    const s = by.get(sourceId) ?? { sourceId, count: 0, done: 0 }
    s.count++
    if (t.isCompleted) s.done++
    by.set(sourceId, s)
  }
  return [...by.values()].sort((a, b) => {
    if ((a.sourceId === LOCAL_SOURCE_ID) !== (b.sourceId === LOCAL_SOURCE_ID)) return a.sourceId === LOCAL_SOURCE_ID ? 1 : -1
    return b.count - a.count || a.sourceId.localeCompare(b.sourceId)
  })
}

const dayOf = (iso: string | null) => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : localDayKey(d)
}

/** The file for one source, tasks in manual order. */
export function buildTaskExport(tasks: readonly Task[], sourceId: string, now: Date = new Date(), boards: readonly Board[] = []) {
  const boardNames = new Map(boards.map((b) => [b.id, b.name]))
  const chosen = tasks.filter((t) => sourceOf(t) === sourceId).sort((a, b) => a.order - b.order)
  let timeZone: string | undefined
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    timeZone = undefined
  }
  return {
    format: TASK_IMPORT_FORMAT,
    version: TASK_IMPORT_VERSION,
    source: sourceId === LOCAL_SOURCE_ID ? 'Hourwood (tasks made in the app)' : `Hourwood export of ${sourceId}`,
    sourceId,
    exportedAt: now.toISOString(),
    ...(timeZone ? { timeZone } : {}),
    tasks: chosen.map((t) => ({
      externalId: sourceId === LOCAL_SOURCE_ID ? `${LOCAL_SOURCE_ID}:${t.id}` : t.externalId!,
      name: t.name,
      description: t.description,
      category: t.category,
      ...(boardNames.has(t.boardId) ? { board: boardNames.get(t.boardId) } : {}),
      difficulty: t.difficulty,
      estimatedTime: t.estimatedTime,
      dueDate: dayOf(t.dueDate),
      reminder: t.reminder,
      repeatType: t.repeatType,
      repeatInterval: t.repeatInterval,
      ...(t.repeatDays ? { repeatDays: t.repeatDays } : {}),
      subtasks: t.subtasks.map((s) => ({ name: s.name, isCompleted: s.isCompleted, ...cleanStepDetails(s) })),
      isCompleted: t.isCompleted,
      completedAt: t.completedAt,
    })),
  }
}
