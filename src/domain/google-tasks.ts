/**
 * Google Tasks sync rules. Pure: decides what a sync changes, from what
 * Google sent, the task list and what the last sync saw ("links").
 * Rules in words: docs/product/tasks.md → "Google Tasks".
 */
import type { NewTaskInput, Task } from './types'
import { isDayKey } from './dates'
import { asRecord } from './sanitize'
import { emptyTaskFields, fieldsToCreateInput, parseDueDate } from './task-fields'
import { MAX_IMPORT_TASKS, type ImportItem, type ImportUpdate, type PlannedSubtask } from './task-import'

const GOOGLE_SOURCE_ID = 'google'
const PREFIX = `${GOOGLE_SOURCE_ID}:`

/** The parts of Google's Task resource used here. */
export interface GoogleTask {
  id: string
  title: string
  notes: string
  /** Google's due date as a day key; its API has no time of day. */
  due: string | null
  parent: string | null
}

export interface GoogleList {
  id: string
  title: string
  /** Open tasks, subtasks included. */
  tasks: GoogleTask[]
}

/** What became of a task that is no longer among Google's open ones. */
export type MissingState = 'open' | 'done' | 'gone'

/** What the last sync knew about one Google task. */
export interface GoogleLink {
  list: string
  /** Google's side. 'gone' = deleted there. */
  status: 'active' | 'done' | 'gone'
  /** A change made here that Google has not been told yet. */
  want?: 'active' | 'done'
  /** Google's fields as last seen (fingerprints), so only its changes come in. */
  seen?: { name: string; notes: string; due: string | null }
  /** Subtask ids already brought in; they are ticked off with the task. */
  kids: string[]
}

export type GoogleLinks = Record<string, GoogleLink>

export interface FetchedGoogle {
  lists: GoogleList[]
  missing: Record<string, MissingState>
}

export interface DoneInGoogle {
  key: string
  list: string
  taskId: string
  name: string
}

export interface GooglePlan {
  toAdd: ImportItem['input'][]
  toUpdate: ImportUpdate[]
  /** Finished here, then opened again in Google: local task ids. */
  toReopen: string[]
  /** Ticked off in Google but active here; each needs the user's yes. */
  done: DoneInGoogle[]
  /** New tasks past the per-sync cap; the next sync brings them. */
  leftOver: number
  /** Links to save once the plan is applied (`done` is not in them yet). */
  links: GoogleLinks
}

/** `google:<list>/<task>` → its parts, or null for any other task. */
export function googleRef(externalId: string | null): { list: string; key: string } | null {
  if (!externalId?.startsWith(PREFIX)) return null
  const rest = externalId.slice(PREFIX.length)
  const slash = rest.lastIndexOf('/')
  return slash > 0 && slash < rest.length - 1 ? { list: rest.slice(0, slash), key: rest.slice(slash + 1) } : null
}

export function isGoogleClientId(raw: string): boolean {
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(raw)
}

export function parseGoogleTask(raw: unknown): GoogleTask | null {
  const r = asRecord(raw)
  if (typeof r.id !== 'string' || !r.id) return null
  // Google sends the day as UTC midnight: the date part IS the day.
  const day = typeof r.due === 'string' ? r.due.slice(0, 10) : null
  return {
    id: r.id,
    title: typeof r.title === 'string' ? r.title.trim() : '',
    notes: typeof r.notes === 'string' ? r.notes : '',
    due: isDayKey(day) ? day : null,
    parent: typeof r.parent === 'string' && r.parent ? r.parent : null,
  }
}

export function sanitizeGoogleLinks(raw: unknown): GoogleLinks {
  const links: GoogleLinks = {}
  for (const [key, value] of Object.entries(asRecord(raw))) {
    const r = asRecord(value)
    if (typeof r.list !== 'string' || !r.list) continue
    if (r.status !== 'active' && r.status !== 'done' && r.status !== 'gone') continue
    const link: GoogleLink = {
      list: r.list,
      status: r.status,
      kids: Array.isArray(r.kids) ? r.kids.filter((k): k is string => typeof k === 'string') : [],
    }
    if (r.want === 'active' || r.want === 'done') link.want = r.want
    const seen = asRecord(r.seen)
    if (typeof seen.name === 'string' && typeof seen.notes === 'string') {
      link.seen = { name: seen.name, notes: seen.notes, due: isDayKey(seen.due) ? seen.due : null }
    }
    links[key] = link
  }
  return links
}

/** Short fingerprint (FNV-1a plus length): notes can be 8 KB each. */
function fingerprint(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return `${(h >>> 0).toString(36)}.${text.length}`
}

const seenOf = (g: GoogleTask) => ({ name: fingerprint(g.title), notes: fingerprint(g.notes), due: g.due })
const nameOf = (g: GoogleTask) => g.title || 'Untitled'

const newStep = (k: GoogleTask): PlannedSubtask => ({ name: nameOf(k), isCompleted: false, ...(k.due ? { dueDay: k.due } : {}) })

function newTask(g: GoogleTask, list: GoogleList, kids: GoogleTask[]): ImportItem['input'] {
  const base: NewTaskInput = fieldsToCreateInput({
    ...emptyTaskFields(),
    name: nameOf(g),
    description: g.notes,
    category: list.title.trim(),
    dueDate: g.due ?? '',
  })
  return {
    ...base,
    externalId: `${PREFIX}${list.id}/${g.id}`,
    subtasks: kids.map(newStep),
  }
}

/** Only what changed in Google since the last sync, so edits made here stay. */
function changesFrom(t: Task, g: GoogleTask, kids: GoogleTask[], link: GoogleLink | undefined): ImportUpdate['changes'] {
  const changes: ImportUpdate['changes'] = {}
  if (!link?.seen) return changes
  const now = seenOf(g)
  if (now.name !== link.seen.name) changes.name = nameOf(g)
  if (now.notes !== link.seen.notes) changes.description = g.notes
  if (now.due !== link.seen.due) changes.dueDate = g.due ? parseDueDate(g.due) : null
  const fresh = kids.filter((k) => !link.kids.includes(k.id))
  if (fresh.length > 0) {
    const keep: PlannedSubtask[] = t.subtasks.map((s) => ({ ...s }))
    changes.subtasks = [...keep, ...fresh.map(newStep)]
  }
  return changes
}

/** Active tasks from Google that it no longer lists as open: ask what happened. */
export function tasksToLookUp(tasks: readonly Task[], links: GoogleLinks, lists: readonly GoogleList[]): { key: string; list: string }[] {
  const open = new Set(lists.flatMap((l) => l.tasks.map((g) => g.id)))
  return tasks.flatMap((t) => {
    const ref = googleRef(t.externalId)
    if (!ref || t.isCompleted || open.has(ref.key)) return []
    const link = links[ref.key]
    // 'done' and still active here: a repeat that came back. Nothing to ask.
    if (link && (link.status !== 'active' || link.want)) return []
    return [{ key: ref.key, list: link?.list ?? ref.list }]
  })
}

/**
 * Decide what a sync does. `sent` holds the tasks this app wrote to Google
 * since the fetch began: the fetched copy of those may be out of date.
 */
export function planGoogleSync(tasks: readonly Task[], links: GoogleLinks, fetched: FetchedGoogle, sent: ReadonlySet<string> = new Set()): GooglePlan {
  const local = new Map<string, Task>()
  for (const t of tasks) {
    const ref = googleRef(t.externalId)
    if (ref) local.set(ref.key, t)
  }
  const plan: GooglePlan = { toAdd: [], toUpdate: [], toReopen: [], done: [], leftOver: 0, links: {} }
  const open = new Set<string>()

  for (const list of fetched.lists) {
    const ids = new Set(list.tasks.map((g) => g.id))
    const kidsOf = new Map<string, GoogleTask[]>()
    for (const g of list.tasks) {
      if (g.parent && ids.has(g.parent) && (g.title || g.notes)) kidsOf.set(g.parent, [...(kidsOf.get(g.parent) ?? []), g])
    }
    for (const g of list.tasks) {
      // A subtask travels with its open parent; an empty line is not a task.
      if ((g.parent && ids.has(g.parent)) || (!g.title && !g.notes)) continue
      open.add(g.id)
      const link = links[g.id]
      if (link && (link.want || sent.has(g.id))) {
        plan.links[g.id] = link
        continue
      }
      const kids = kidsOf.get(g.id) ?? []
      const next: GoogleLink = {
        list: list.id,
        status: 'active',
        seen: seenOf(g),
        kids: [...new Set([...(link?.kids ?? []), ...kids.map((k) => k.id)])],
      }
      const t = local.get(g.id)
      if (!t) {
        // Known and open, but not here: the user deleted it here. Leave it.
        if (link?.status !== 'active') {
          if (plan.toAdd.length >= MAX_IMPORT_TASKS) {
            plan.leftOver++
            continue
          }
          plan.toAdd.push(newTask(g, list, kids))
        }
      } else if (t.isCompleted && (!link || link.status === 'active')) {
        // Finished here without Google knowing.
        next.want = 'done'
      } else {
        if (t.isCompleted) plan.toReopen.push(t.id)
        const changes = changesFrom(t, g, kids, link)
        if (Object.keys(changes).length > 0) plan.toUpdate.push({ id: t.id, externalId: t.externalId!, changes })
      }
      plan.links[g.id] = next
    }
  }

  for (const [key, t] of local) {
    if (open.has(key)) continue
    const link = links[key]
    const state = link?.want || sent.has(key) ? undefined : fetched.missing[key]
    if (state === 'done' && !t.isCompleted && link?.status !== 'done') plan.done.push({ key, list: link?.list ?? googleRef(t.externalId)!.list, taskId: t.id, name: t.name })
    if (state === 'gone' && link) plan.links[key] = { ...link, status: 'gone' }
    else if (link) plan.links[key] = link
  }
  // Not open in Google and not here either: forget it, unless a change is unsent.
  for (const [key, link] of Object.entries(links)) {
    if (link.want && !plan.links[key]) plan.links[key] = link
  }
  return plan
}

/**
 * The link after a task was ticked (or un-ticked) here, or null when Google
 * has nothing to hear. A repeating task coming back on a later day is a new
 * round, not an un-tick.
 */
export function linkAfterToggle(before: Task, after: Task, link: GoogleLink | undefined, dayOf: (iso: string) => string, today: string): GoogleLink | null {
  const ref = googleRef(after.externalId)
  if (!ref || before.isCompleted === after.isCompleted || link?.status === 'gone') return null
  if (!after.isCompleted && after.repeatType !== 'none' && before.completedAt && dayOf(before.completedAt) !== today) return null
  const base: GoogleLink = link ?? { list: ref.list, status: after.isCompleted ? 'active' : 'done', kids: [] }
  return { ...base, want: after.isCompleted ? 'done' : 'active' }
}
