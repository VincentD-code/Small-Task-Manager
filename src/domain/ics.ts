/**
 * Calendar files (.ics) from Apple Calendar, Outlook and others: read once,
 * then turned into events for the days on screen. Pure. Loads ical.js, so
 * import this module only when there is a file (`state/ics-calendars.ts`).
 */
import ICAL from 'ical.js'
import { addDays, dayDiff } from './dates'
import { parseGoogleEvent, type CalendarEvent } from './google-calendar'

/** One imported calendar. `text` is the file with only what is shown here. */
export interface IcsCalendar {
  id: string
  name: string
  color: string
  /** ISO time of the last import. */
  importedAt: string
  /** Events in the file; a repeating one counts once. */
  count: number
  text: string
}

export type IcsFile = Pick<IcsCalendar, 'name' | 'color' | 'count' | 'text'>

export const MAX_ICS_EVENTS = 20_000
/** Rounds of one repeating event looked at, from its first on (50 years of days). */
const MAX_ROUNDS = 20_000
const MAX_TEXT = 2000
const MAX_NAME = 80
/** Everything else (attachments, guests, alarms, photos of places) is left out. */
const KEPT = new Set(['uid', 'summary', 'dtstart', 'dtend', 'duration', 'rrule', 'rdate', 'exdate', 'recurrence-id', 'location', 'description', 'url', 'status'])
/** What `buildIcs` ends its ids with: our own tasks are on the calendar already. */
const OWN_UID = '@task-tree'

const textOf = (c: ICAL.Component, prop: string): string => {
  const v = c.getFirstPropertyValue(prop)
  return v === null || v === undefined ? '' : String(v)
}

/** The calendars in a text; none when it isn't a calendar file. */
function rootsOf(text: string): ICAL.Component[] {
  try {
    const raw = ICAL.parse(text.replace(/^\uFEFF/, '').trim()) as unknown[]
    // One calendar comes as itself, several as a list.
    const list = (typeof raw[0] === 'string' ? [raw] : raw) as ConstructorParameters<typeof ICAL.Component>[0][]
    return list.map((r) => new ICAL.Component(r)).filter((c) => c.name === 'vcalendar')
  } catch {
    return []
  }
}

/** Check a file and keep what is needed of it. */
export function readIcs(text: string, fileName: string): { ok: true; file: IcsFile } | { ok: false; error: string } {
  const roots = rootsOf(text)
  if (roots.length === 0) return { ok: false, error: `"${fileName}" is not a calendar file (.ics).` }
  const out = new ICAL.Component('vcalendar')
  let count = 0
  // Copies of the lists: what is added to `out` leaves its old place.
  for (const root of roots) {
    for (const zone of [...root.getAllSubcomponents('vtimezone')]) out.addSubcomponent(zone)
    for (const event of [...root.getAllSubcomponents('vevent')]) {
      if (!event.hasProperty('dtstart') || textOf(event, 'uid').endsWith(OWN_UID)) continue
      const slim = new ICAL.Component('vevent')
      for (const p of [...event.getAllProperties()]) {
        if (!KEPT.has(p.name)) continue
        if (p.name === 'description' || p.name === 'location') p.setValue(String(p.getFirstValue()).slice(0, MAX_TEXT))
        slim.addProperty(p)
      }
      out.addSubcomponent(slim)
      if (!slim.hasProperty('recurrence-id')) count++
    }
  }
  if (count === 0) return { ok: false, error: `"${fileName}" has no events to show.` }
  if (count > MAX_ICS_EVENTS) return { ok: false, error: `"${fileName}" has more than ${MAX_ICS_EVENTS.toLocaleString()} events.` }
  const name = textOf(roots[0], 'x-wr-calname').trim() || fileName.replace(/\.ics$/i, '').trim() || 'Calendar'
  // Apple writes #RRGGBB or #RRGGBBAA.
  const color = /^#[0-9a-f]{6}/i.exec(textOf(roots[0], 'x-apple-calendar-color'))?.[0] ?? ''
  return { ok: true, file: { name: name.slice(0, MAX_NAME), color, count, text: out.toString() } }
}

/** Clock time in a named zone the file doesn't define, as ms. */
function inZone(t: ICAL.Time, zone: string): number {
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second)
  const read = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
  const offset = (ms: number) => {
    const p = Object.fromEntries(read.formatToParts(ms).map((x) => [x.type, Number(x.value)]))
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms
  }
  // Twice: the first guess may lie on the other side of a clock change.
  return wall - offset(wall - offset(wall))
}

function moment(t: ICAL.Time, zone: string): { date: string } | { dateTime: string } {
  if (t.isDate) return { date: t.toString().slice(0, 10) }
  let ms = t.toJSDate().getTime()
  if (zone) {
    try {
      ms = inZone(t, zone)
    } catch {
      // Not a zone the browser knows: read it as local time.
    }
  }
  return { dateTime: new Date(ms).toISOString() }
}

/** An event of the file, not built yet: only the ones near the screen are. */
interface Entry {
  event: ICAL.Event
  zone: string
  /** Whole days it can reach past its first one. */
  reach: number
}

interface Repeating extends Entry {
  /** Rounds that were changed or cancelled: they stand on their own. */
  changed: ReadonlySet<string>
  /** The last day it can start on, when the file says so. */
  until: string
  /** Rounds found so far, in order; walking there again is what takes long. */
  found: { at: ICAL.Time; day: string }[]
  /** Finds the next ones; null at the end. */
  more: { next(): ICAL.Time | null | undefined } | null
}

interface Prepared {
  single: Entry[]
  repeating: Repeating[]
}

const prepared = new WeakMap<IcsCalendar, Prepared>()

function toEvent(calendar: IcsCalendar, event: ICAL.Event, start: ICAL.Time, end: ICAL.Time, zone: string): CalendarEvent | null {
  const c = event.component
  return parseGoogleEvent(
    {
      id: `${calendar.id}/${event.uid ?? ''}/${start.toString()}`,
      status: textOf(c, 'status').toLowerCase(),
      summary: textOf(c, 'summary'),
      location: textOf(c, 'location'),
      description: textOf(c, 'description'),
      htmlLink: textOf(c, 'url'),
      start: moment(start, zone),
      end: moment(end, zone),
    },
    calendar,
  )
}

/** The day it says on the file's clock; at most a day off the local one. */
const wallDay = (t: ICAL.Time) => t.toString().slice(0, 10)

function prepare(calendar: IcsCalendar): Prepared {
  const known = prepared.get(calendar)
  if (known) return known
  const out: Prepared = { single: [], repeating: [] }
  const changed = new Map<string, Set<string>>()
  for (const root of rootsOf(calendar.text)) {
    const defined = new Set(root.getAllSubcomponents('vtimezone').map((z) => textOf(z, 'tzid')))
    for (const c of root.getAllSubcomponents('vevent')) {
      // One damaged event must not hide the others. (`exceptions`: matched
      // below; otherwise ical.js searches the whole file for every event.)
      try {
        const event = new ICAL.Event(c, { exceptions: [] })
        const tzid = c.getFirstProperty('dtstart')?.getFirstParameter('tzid') ?? ''
        const entry: Entry = { event, zone: defined.has(tzid) ? '' : tzid, reach: Math.max(0, dayDiff(wallDay(event.startDate), wallDay(event.endDate))) }
        if (event.isRecurrenceException()) changed.set(event.uid, (changed.get(event.uid) ?? new Set()).add(roundKey(event.recurrenceId)))
        else if (event.isRecurring()) {
          out.repeating.push({ ...entry, changed: new Set(), until: untilDay(c), found: [], more: event.iterator() })
          continue
        }
        out.single.push(entry)
      } catch {
        continue
      }
    }
  }
  for (const r of out.repeating) r.changed = changed.get(r.event.uid) ?? r.changed
  prepared.set(calendar, out)
  return out
}

/** A round by its moment, whichever zone it is written in. */
const roundKey = (t: ICAL.Time) => (t.isDate ? wallDay(t) : String(t.toJSDate().getTime()))

/** The day after an event's only rule ends; '' when that isn't known. */
function untilDay(c: ICAL.Component): string {
  const rule = c.getFirstPropertyValue('rrule')
  if (c.getAllProperties('rrule').length !== 1 || c.hasProperty('rdate') || !(rule instanceof ICAL.Recur) || !rule.until) return ''
  return addDays(wallDay(rule.until), 1)
}

/** Walk a repeating event's rounds up to a day, the last one just past it. */
function walkTo(r: Repeating, day: string): void {
  while (r.more && (r.found.length === 0 || r.found[r.found.length - 1].day <= day)) {
    let next: ICAL.Time | null | undefined = null
    try {
      if (r.found.length < MAX_ROUNDS) next = r.more.next()
    } catch {
      // A rule that can't be followed further: what was found still shows.
    }
    if (next) r.found.push({ at: next.clone(), day: wallDay(next) })
    else r.more = null
  }
}

/** Its events on the days from `from` to `to` (local day keys). */
export function icsEvents(calendar: IcsCalendar, from: string, to: string): CalendarEvent[] {
  const { single, repeating } = prepare(calendar)
  const out: CalendarEvent[] = []
  // A day of slack on both sides: another zone moves an event by less.
  const last = addDays(to, 1)
  const near = (day: string, reach: number) => day <= last && day >= addDays(from, -reach - 1)
  const show = (entry: Entry, start: ICAL.Time, end: ICAL.Time) => {
    const one = toEvent(calendar, entry.event, start, end, entry.zone)
    if (one && one.days[0] <= to && one.days[one.days.length - 1] >= from) out.push(one)
  }
  for (const entry of single) if (near(wallDay(entry.event.startDate), entry.reach)) show(entry, entry.event.startDate, entry.event.endDate)
  for (const r of repeating) {
    const first = addDays(from, -r.reach - 1)
    if (r.until && r.until < first) continue
    walkTo(r, last)
    for (const { at, day } of r.found) {
      if (day < first || day > last || r.changed.has(roundKey(at))) continue
      const { startDate, endDate } = r.event.getOccurrenceDetails(at)
      show(r, startDate, endDate)
    }
  }
  return out
}
