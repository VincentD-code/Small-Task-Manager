/** The Google Calendar API, with the token from `google.ts`. */
import { parseGoogleEvent, type EventPlan, type CalendarEvent, type OutEvent } from '../domain/google-calendar'
import { dayKeyToDate } from '../domain/dates'
import { asRecord } from '../domain/sanitize'
import { allPages, googleRequest } from './google'

const API = 'https://www.googleapis.com/calendar/v3'
const NAME = 'Hourwood'
/** In the calendar's description, so another device finds it again. */
const MARK = 'Tasks from Hourwood. Written by the app; changes here are not read back.'
const AT_ONCE = 4

const eventsUrl = (calendar: string) => `${API}/calendars/${encodeURIComponent(calendar)}/events`

interface CalendarInfo {
  id: string
  name: string
  color: string
  own: boolean
  selected: boolean
}

async function listCalendars(): Promise<CalendarInfo[]> {
  return (await allPages(`${API}/users/me/calendarList`, { maxResults: '250' })).flatMap((raw) => {
    const r = asRecord(raw)
    if (typeof r.id !== 'string') return []
    const name = [r.summaryOverride, r.summary].find((n) => typeof n === 'string' && n !== '')
    return [{ id: r.id, name: typeof name === 'string' ? name : 'Google Calendar', color: typeof r.backgroundColor === 'string' ? r.backgroundColor : '', own: r.description === MARK && r.accessRole === 'owner', selected: r.selected === true }]
  })
}

/** Hourwood's own calendar: the one found by its mark, or a new one. */
export async function findOrCreateCalendar(): Promise<string> {
  const found = (await listCalendars()).find((c) => c.own)
  if (found) return found.id
  const made = await googleRequest(`${API}/calendars`, { method: 'POST', body: { summary: NAME, description: MARK } })
  if (typeof made?.id !== 'string') throw new Error("Google didn't create the Hourwood calendar.")
  return made.id
}

/** Every event in Hourwood's calendar, or null when the calendar is gone. */
export async function listOwnEvents(calendar: string): Promise<unknown[] | null> {
  // allPages can't tell "gone" from "empty", so look first.
  if ((await googleRequest(eventsUrl(calendar), { params: { maxResults: '1' } })) === null) return null
  return allPages(eventsUrl(calendar), { maxResults: '2500' })
}

async function write(calendar: string, e: OutEvent, isNew: boolean): Promise<void> {
  if (isNew) {
    // Taken = an event we removed earlier; writing it whole brings it back.
    const made = await googleRequest(eventsUrl(calendar), { method: 'POST', body: e, conflictIsNull: true })
    if (made !== null) return
  }
  await googleRequest(`${eventsUrl(calendar)}/${e.id}`, { method: 'PUT', body: e })
}

export async function applyEventPlan(calendar: string, plan: EventPlan): Promise<void> {
  const jobs = [
    ...plan.insert.map((e) => () => write(calendar, e, true)),
    ...plan.update.map((e) => () => write(calendar, e, false)),
    ...plan.remove.map((id) => async () => void (await googleRequest(`${eventsUrl(calendar)}/${id}`, { method: 'DELETE' }))),
  ]
  for (let i = 0; i < jobs.length; i += AT_ONCE) await Promise.all(jobs.slice(i, i + AT_ONCE).map((job) => job()))
}

/** The user's own events from one day to another (both included), read-only. */
export async function fetchEvents(from: string, to: string): Promise<CalendarEvent[]> {
  const end = dayKeyToDate(to)
  end.setDate(end.getDate() + 1)
  const params = { singleEvents: 'true', orderBy: 'startTime', maxResults: '250', timeMin: dayKeyToDate(from).toISOString(), timeMax: end.toISOString() }
  const calendars = (await listCalendars()).filter((c) => c.selected && !c.own)
  const found = await Promise.all(calendars.map(async (c) => (await allPages(eventsUrl(c.id), params)).map((raw) => parseGoogleEvent(raw, c))))
  return found.flat().filter((e): e is CalendarEvent => e !== null)
}
