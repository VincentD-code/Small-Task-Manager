/** Calendars imported from .ics files: kept on this device, shown read-only in the calendar. */
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import type { CalendarEvent } from '../domain/google-calendar'
import type { IcsCalendar } from '../domain/ics'
import { asRecord, asRecords } from '../domain/sanitize'
import { emit } from '../platform/events'
import { ICS_KEY, safeStorage } from '../platform/storage'

export const MAX_ICS_CALENDARS = 20
/** For one file, and for all of them together once slimmed down. */
export const MAX_ICS_BYTES = 20 * 1024 * 1024
/** Calendars whose file names no colour. */
const COLORS = ['#7dd3fc', '#fca5a5', '#c4b5fd', '#fcd34d', '#86efac', '#f9a8d4']

function read(): IcsCalendar[] {
  try {
    return asRecords(asRecord(JSON.parse(safeStorage.get(ICS_KEY) ?? '{}')).calendars)
      .filter((c) => typeof c.id === 'string' && typeof c.name === 'string' && typeof c.text === 'string')
      .slice(0, MAX_ICS_CALENDARS)
      .map((c, i) => ({
        id: c.id as string,
        name: c.name as string,
        color: typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : COLORS[i % COLORS.length],
        importedAt: typeof c.importedAt === 'string' ? c.importedAt : '',
        count: typeof c.count === 'number' ? c.count : 0,
        text: c.text as string,
      }))
  } catch {
    return []
  }
}

export const useIcsCalendars = create<{ calendars: readonly IcsCalendar[] }>()(() => ({ calendars: read() }))

/** Another window changed them. */
export const reloadIcsCalendars = (): void => useIcsCalendars.setState({ calendars: read() })

function save(calendars: readonly IcsCalendar[]): boolean {
  // An empty list, never a removed key: that would mean Reset to other windows.
  if (!safeStorage.set(ICS_KEY, JSON.stringify({ version: 1, calendars }))) return false
  useIcsCalendars.setState({ calendars })
  return true
}

/** Add a file's calendar, or replace the one of that name. Returns what went wrong, or null. */
export async function importIcs(file: File): Promise<string | null> {
  if (file.size > MAX_ICS_BYTES) return `"${file.name}" is too large (over 20 MB).`
  let text: string
  let ics: typeof import('../domain/ics')
  try {
    ;[text, ics] = await Promise.all([file.text(), import('../domain/ics')])
  } catch {
    return `"${file.name}" could not be read.`
  }
  const result = ics.readIcs(text, file.name)
  if (!result.ok) return result.error
  const before = useIcsCalendars.getState().calendars
  const old = before.find((c) => c.name === result.file.name)
  if (!old && before.length >= MAX_ICS_CALENDARS) return `At most ${MAX_ICS_CALENDARS} calendars. Remove one first.`
  const calendar: IcsCalendar = {
    ...result.file,
    id: old?.id ?? crypto.randomUUID(),
    color: result.file.color || (old?.color ?? COLORS[before.length % COLORS.length]),
    importedAt: new Date().toISOString(),
  }
  const next = old ? before.map((c) => (c === old ? calendar : c)) : [...before, calendar]
  if (next.reduce((sum, c) => sum + c.text.length, 0) > MAX_ICS_BYTES) return 'Your imported calendars are too large together. Remove one first.'
  if (!save(next)) return 'There is no room left to save this calendar.'
  emit('tasks-undoable', { text: `${old ? 'Updated' : 'Imported'} "${calendar.name}": ${calendar.count} event${calendar.count === 1 ? '' : 's'}`, undo: () => put(calendar.id, old) })
  return null
}

/** Set a calendar back to `was`, or take it away. */
function put(id: string, was: IcsCalendar | undefined): void {
  const now = useIcsCalendars.getState().calendars
  if (!was) save(now.filter((c) => c.id !== id))
  else save(now.some((c) => c.id === id) ? now.map((c) => (c.id === id ? was : c)) : [...now, was])
}

export function removeIcsCalendar(id: string): void {
  const was = useIcsCalendars.getState().calendars.find((c) => c.id === id)
  if (!was) return
  put(id, undefined)
  emit('tasks-undoable', { text: `Removed the calendar "${was.name}"`, undo: () => put(id, was) })
}

/** Imported events between two days. */
export function useIcsEvents(from: string, to: string): readonly CalendarEvent[] {
  const calendars = useIcsCalendars((s) => s.calendars)
  const [events, setEvents] = useState<readonly CalendarEvent[]>([])
  useEffect(() => {
    if (calendars.length === 0) {
      setEvents([])
      return
    }
    let current = true
    import('../domain/ics').then(
      ({ icsEvents }) => current && setEvents(calendars.flatMap((c) => icsEvents(c, from, to))),
      // Offline before the first load of this part: the next look tries again.
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [calendars, from, to])
  return events
}
