import type { ReactNode } from 'react'
import type { CalendarEvent } from '../../domain/google-calendar'
import { timeOfDay } from '../../domain/clock'
import { useClock } from '../../state/clock'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { buttonSmall } from '../../ui/styles'

const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s)

function Out({ href, children, className = 'break-words text-emerald-300 underline' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  )
}

function when(e: CalendarEvent, h24: boolean): string {
  const day = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  const first = new Date(`${e.days[0]}T00:00:00`)
  const last = new Date(`${e.days[e.days.length - 1]}T00:00:00`)
  if (e.time === null) return e.days.length > 1 ? day.formatRange(first, last) : `${day.format(first)}, all day`
  const at = (ms: number) => timeOfDay(ms, h24)
  if (e.days.length > 1) return `${day.format(e.startMs)}, ${at(e.startMs)} – ${day.format(e.endMs)}, ${at(e.endMs)}`
  return `${day.format(first)}, ${at(e.startMs)}${e.endMs > e.startMs ? ` – ${at(e.endMs)}` : ''}`
}

/** One event in full. Read-only: changes are made where it comes from. */
export function EventDetails({ event, onClose }: { event: CalendarEvent; onClose: () => void }) {
  const h24 = useClock((s) => s.h24)
  return (
    <ConfirmDialog title={event.title} summary={when(event, h24)} confirmLabel="" hideConfirm cancelLabel="Close" onConfirm={onClose} onCancel={onClose}>
      <dl className="max-h-[50vh] space-y-3 overflow-y-auto text-sm text-stone-200">
        <div>
          <dt className="text-xs text-stone-400">Calendar</dt>
          <dd className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: event.color }} />
            {event.calendar}
          </dd>
        </div>
        {event.location && (
          <div>
            <dt className="text-xs text-stone-400">Location</dt>
            <dd>
              <Out href={isUrl(event.location) ? event.location : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}>{event.location}</Out>
            </dd>
          </div>
        )}
        {event.notes && (
          <div>
            <dt className="text-xs text-stone-400">Notes</dt>
            <dd className="whitespace-pre-wrap break-words">{event.notes}</dd>
          </div>
        )}
      </dl>
      {(event.meeting || event.link) && (
        <div className="flex flex-wrap gap-2">
          {event.meeting && (
            <Out href={event.meeting} className={buttonSmall}>
              Join the call
            </Out>
          )}
          {event.link && (
            <Out href={event.link} className={buttonSmall}>
              {/^https:\/\/(www|calendar)\.google\.com\/calendar/i.test(event.link) ? 'Open in Google Calendar' : 'Open its link'}
            </Out>
          )}
        </div>
      )}
    </ConfirmDialog>
  )
}
