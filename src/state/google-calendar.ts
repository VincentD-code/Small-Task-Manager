/**
 * Google Calendar: writes due tasks to Hourwood's own calendar and reads the
 * user's events for the month view. Events are kept in memory only.
 */
import { useEffect, useState } from 'react'
import { eventsForTasks, planEvents, type CalendarEvent } from '../domain/google-calendar'
import { isSignedIn, signIn } from '../platform/google'
import { applyEventPlan, fetchEvents, findOrCreateCalendar, listOwnEvents } from '../platform/google-calendar'
import { safeStorage } from '../platform/storage'
import { calendarPref, CALENDAR_KEY, CALENDAR_ON, useGoogleSync } from './google-sync'
import { useTaskStore } from './taskStore'

/** Changes settle this long before they are sent. */
const SETTLE_MS = 5000

export function setCalendarOn(on: boolean): void {
  if (on) safeStorage.set(CALENDAR_KEY, CALENDAR_ON)
  else safeStorage.remove(CALENDAR_KEY)
  lastSent = ''
  useGoogleSync.setState({ calendar: on })
}

let lastSent = ''
let queue: Promise<unknown> = Promise.resolve()

async function send(): Promise<number> {
  const wanted = eventsForTasks(useTaskStore.getState().tasks)
  let calendar = calendarPref()
  if (!calendar) return 0
  let existing = calendar === CALENDAR_ON ? null : await listOwnEvents(calendar)
  if (existing === null) {
    calendar = await findOrCreateCalendar()
    // Turned off meanwhile: don't switch it back on.
    if (!calendarPref()) return 0
    safeStorage.set(CALENDAR_KEY, calendar)
    existing = (await listOwnEvents(calendar)) ?? []
  }
  const plan = planEvents(wanted, existing)
  await applyEventPlan(calendar, plan)
  lastSent = JSON.stringify(wanted)
  return plan.insert.length + plan.update.length + plan.remove.length
}

/** Bring Hourwood's calendar up to date; resolves to how many events changed. */
export function syncCalendar(): Promise<number> {
  const run = queue.then(send)
  queue = run.catch(() => undefined)
  return run
}

const canSend = () => useGoogleSync.getState().calendar && isSignedIn(true)

/** While signed in, task changes reach the calendar by themselves. */
export function installCalendarSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const off = useTaskStore.subscribe((s, prev) => {
    if (s.tasks === prev.tasks || !canSend()) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (!canSend() || JSON.stringify(eventsForTasks(useTaskStore.getState().tasks)) === lastSent) return
      // Refused or offline: the next change or Sync tries again.
      void syncCalendar().catch(() => undefined)
    }, SETTLE_MS)
  })
  return () => {
    clearTimeout(timer)
    off()
  }
}

export interface EventsView {
  events: readonly CalendarEvent[]
  /** Calendar is on, but Google needs a click to sign in. */
  needsSignIn: boolean
  error: string | null
  connect: () => void
}

/** The user's events between two days, for the month view. */
export function useGoogleEvents(from: string, to: string): EventsView {
  const { calendar, clientId } = useGoogleSync()
  const on = calendar && clientId !== ''
  const [events, setEvents] = useState<readonly CalendarEvent[]>([])
  const [error, setError] = useState<string | null>(null)
  const [signedIn, setSignedIn] = useState(() => isSignedIn(true))

  useEffect(() => {
    setEvents([])
    if (!on || !signedIn) return
    let current = true
    fetchEvents(from, to).then(
      (found) => {
        if (!current) return
        setEvents(found)
        setError(null)
      },
      (err: unknown) => {
        if (!current) return
        setError(err instanceof Error ? err.message : 'Google Calendar failed.')
        setSignedIn(isSignedIn(true))
      },
    )
    return () => {
      current = false
    }
  }, [on, signedIn, from, to])

  const connect = () => {
    signIn(clientId, true).then(
      () => setSignedIn(true),
      (err: unknown) => setError(err instanceof Error ? err.message : 'Google sign-in failed.'),
    )
  }
  return { events: on ? events : [], needsSignIn: on && !signedIn, error: on ? error : null, connect }
}
