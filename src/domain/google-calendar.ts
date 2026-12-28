/**
 * Google Calendar rules. Pure. Out: active tasks with a due date become
 * all-day events in a calendar of Hourwood's own. In: events of the user's
 * other calendars, to show in the month view. Never the other way round.
 */
import type { Task } from './types'
import { rrule } from './calendar'
import { addDays, dayDiff, dayKeyOf, isDayKey } from './dates'
import { asRecord } from './sanitize'

/** Marks events as ours (event ids allow only a–v and 0–9). */
const ID_PREFIX = 'hour'
/** Longest stretch of days one event is drawn on. */
const MAX_EVENT_DAYS = 62

export interface OutEvent {
  id: string
  summary: string
  description: string
  start: { date: string }
  end: { date: string }
  recurrence: string[]
  transparency: 'transparent'
  status: 'confirmed'
  /** The event as we last wrote it, to spot what changed. */
  extendedProperties: { private: { hourwood: string } }
}

export interface EventPlan {
  insert: OutEvent[]
  update: OutEvent[]
  /** Ids of our events whose task is done, deleted or has no date any more. */
  remove: string[]
}

export interface GoogleEvent {
  id: string
  title: string
  /** "14:30" style label, or null for all-day. */
  time: string | null
  /** When it ends, same style; null for all-day or when it ends another day. */
  until: string | null
  /** For sorting inside a day; all-day first. */
  startMs: number
  color: string
  days: string[]
}

function eventId(taskId: string): string {
  return ID_PREFIX + [...new TextEncoder().encode(taskId)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function toEvent(t: Task, day: string): OutEvent {
  const rule = rrule(t)
  const body = {
    summary: t.name,
    description: [t.description, t.category && `Category: ${t.category}`, `Difficulty ${t.difficulty}`].filter(Boolean).join('\n'),
    start: { date: day },
    end: { date: addDays(day, 1) }, // exclusive
    recurrence: rule ? [`RRULE:${rule}`] : [],
  }
  // Extended properties hold 1 KB: keep a short fingerprint, not the text.
  let h = 0x811c9dc5
  for (const ch of JSON.stringify(body)) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193)
  return { id: eventId(t.id), ...body, transparency: 'transparent', status: 'confirmed', extendedProperties: { private: { hourwood: (h >>> 0).toString(36) } } }
}

export function eventsForTasks(tasks: readonly Task[]): OutEvent[] {
  return tasks.flatMap((t) => {
    const day = t.isCompleted ? null : dayKeyOf(t.dueDate)
    return day ? [toEvent(t, day)] : []
  })
}

/** What to change in Hourwood's calendar. Events the user added there stay. */
export function planEvents(wanted: readonly OutEvent[], existing: readonly unknown[]): EventPlan {
  const there = new Map<string, unknown>()
  for (const raw of existing) {
    const r = asRecord(raw)
    if (typeof r.id === 'string' && r.id.startsWith(ID_PREFIX) && r.status !== 'cancelled') there.set(r.id, asRecord(asRecord(r.extendedProperties).private).hourwood)
  }
  const plan: EventPlan = { insert: [], update: [], remove: [] }
  for (const e of wanted) {
    if (!there.has(e.id)) plan.insert.push(e)
    else if (there.get(e.id) !== e.extendedProperties.private.hourwood) plan.update.push(e)
    there.delete(e.id)
  }
  plan.remove = [...there.keys()]
  return plan
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

/** One of the user's events, or null when it can't be shown. */
export function parseGoogleEvent(raw: unknown, color: string): GoogleEvent | null {
  const r = asRecord(raw)
  if (typeof r.id !== 'string' || r.status === 'cancelled') return null
  const start = asRecord(r.start)
  const end = asRecord(r.end)
  const title = typeof r.summary === 'string' && r.summary.trim() ? r.summary.trim() : '(No title)'
  let first: string | null
  let last: string | null
  let time: string | null = null
  let until: string | null = null
  let startMs = 0
  if (isDayKey(start.date)) {
    first = start.date
    last = isDayKey(end.date) ? addDays(end.date, -1) : first
  } else {
    first = typeof start.dateTime === 'string' ? dayKeyOf(start.dateTime) : null
    if (!first) return null
    startMs = Date.parse(start.dateTime as string)
    time = clock(startMs)
    // Ending at midnight still belongs to the day before.
    const endMs = typeof end.dateTime === 'string' ? Date.parse(end.dateTime) : NaN
    last = Number.isFinite(endMs) ? dayKeyOf(new Date(Math.max(startMs, endMs - 1)).toISOString()) : first
    if (endMs > startMs && last === first) until = clock(endMs)
  }
  const length = Math.min(MAX_EVENT_DAYS, Math.max(0, dayDiff(first, last ?? first)) + 1)
  const from = first
  return { id: r.id, title, time, until, startMs, color, days: Array.from({ length }, (_, i) => addDays(from, i)) }
}

export function eventsByDay(events: readonly GoogleEvent[]): Map<string, GoogleEvent[]> {
  const out = new Map<string, GoogleEvent[]>()
  for (const e of [...events].sort((a, b) => Number(a.time !== null) - Number(b.time !== null) || a.startMs - b.startMs)) {
    for (const day of e.days) out.set(day, [...(out.get(day) ?? []), e])
  }
  return out
}
