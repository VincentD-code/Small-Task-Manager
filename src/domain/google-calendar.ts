/**
 * Google Calendar rules. Pure. Out: active tasks with a due date become
 * all-day events in a calendar of Hourwood's own. In: events of the user's
 * other calendars, to show in the month view. Never the other way round.
 */
import type { Task } from './types'
import { rrule } from './calendar'
import { addDays, dayDiff, dayKeyOf, isDayKey } from './dates'
import { asRecord } from './sanitize'
import { isActive } from './task-dates'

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
  endMs: number
  /** The event's own colour, or its calendar's. */
  color: string
  calendar: string
  location: string
  /** Plain text: Google's notes may hold HTML. */
  notes: string
  /** Web addresses, '' when there is none. */
  meeting: string
  link: string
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
    const day = isActive(t) ? dayKeyOf(t.dueDate) : null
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

/** Google sends a number for an event's own colour; these are the ones its site shows. */
const EVENT_COLORS: Readonly<Record<string, string>> = {
  1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26', 6: '#f4511e',
  7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000',
}
const DEFAULT_COLOR = '#7dd3fc'
const MAX_LOCATION = 300
const MAX_NOTES = 2000

const text = (raw: unknown, max: number) => (typeof raw === 'string' ? raw.trim().slice(0, max) : '')
const webAddress = (raw: unknown) => (typeof raw === 'string' && /^https:\/\/\S+$/i.test(raw) ? raw : '')

const ENTITIES: Readonly<Record<string, string>> = { '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' }
function plainNotes(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const plain = raw
    .replace(/<br\s*\/?>|<\/(?:p|div|li|ul|ol)>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (m) => ENTITIES[m])
    .replace(/\n{3,}/g, '\n\n')
  return text(plain, MAX_NOTES)
}

function meetingOf(r: Record<string, unknown>): string {
  const points = asRecord(r.conferenceData).entryPoints
  const video = Array.isArray(points) ? points.map(asRecord).find((p) => p.entryPointType === 'video') : undefined
  return webAddress(r.hangoutLink) || webAddress(video?.uri)
}

/** One of the user's events, or null when it can't be shown. */
export function parseGoogleEvent(raw: unknown, calendar: { name: string; color: string }): GoogleEvent | null {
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
  let endMs = 0
  if (isDayKey(start.date)) {
    first = start.date
    last = isDayKey(end.date) ? addDays(end.date, -1) : first
  } else {
    first = typeof start.dateTime === 'string' ? dayKeyOf(start.dateTime) : null
    if (!first) return null
    startMs = Date.parse(start.dateTime as string)
    time = clock(startMs)
    // Ending at midnight still belongs to the day before.
    const parsed = typeof end.dateTime === 'string' ? Date.parse(end.dateTime) : NaN
    endMs = parsed > startMs ? parsed : startMs
    last = dayKeyOf(new Date(Math.max(startMs, endMs - 1)).toISOString())
    if (endMs > startMs && last === first) until = clock(endMs)
  }
  const length = Math.min(MAX_EVENT_DAYS, Math.max(0, dayDiff(first, last ?? first)) + 1)
  const from = first
  const own = typeof r.colorId === 'string' ? EVENT_COLORS[r.colorId] : undefined
  return {
    id: r.id,
    title,
    time,
    until,
    startMs,
    endMs,
    color: own ?? (/^#[0-9a-f]{6}$/i.test(calendar.color) ? calendar.color : DEFAULT_COLOR),
    calendar: calendar.name,
    location: text(r.location, MAX_LOCATION),
    notes: plainNotes(r.description),
    meeting: meetingOf(r),
    link: webAddress(r.htmlLink),
    days: Array.from({ length }, (_, i) => addDays(from, i)),
  }
}

export function eventsByDay(events: readonly GoogleEvent[]): Map<string, GoogleEvent[]> {
  const out = new Map<string, GoogleEvent[]>()
  for (const e of [...events].sort((a, b) => Number(a.time !== null) - Number(b.time !== null) || a.startMs - b.startMs)) {
    for (const day of e.days) out.set(day, [...(out.get(day) ?? []), e])
  }
  return out
}
