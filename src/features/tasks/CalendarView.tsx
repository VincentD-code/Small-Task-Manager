import { useMemo, useRef, useState } from 'react'
import type { Task, TaskFruit } from '../../domain/types'
import { buildIcs, fruitsByDay, isCalendarSpan, monthGrid, spanDays, stepSpan, tasksByDueDay, type CalendarSpan, type DueItem } from '../../domain/calendar'
import { eventsByDay, type CalendarEvent } from '../../domain/google-calendar'
import { useGoogleEvents } from '../../state/google-calendar'
import { useIcsEvents } from '../../state/ics-calendars'
import { dayKeyToDate, localDayKey } from '../../domain/dates'
import { isPast } from '../../domain/time-grid'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { downloadText } from '../../platform/download'
import { safeStorage } from '../../platform/storage'
import { useHistory } from '../../state/hooks'
import { timeOfDay } from '../../domain/clock'
import { useClock } from '../../state/clock'
import { PixelIcon } from '../../ui/PixelIcon'
import { buttonSmall, toggleSmall } from '../../ui/styles'
import { useMinute } from '../../ui/use-minute'
import { withTransition } from '../../ui/transition'
import { EventDetails } from './EventDetails'
import { IcsDialog } from './IcsDialog'
import { TimeGrid } from './TimeGrid'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** Lines in a month cell; Week and Day show everything. */
const MAX_PER_CELL = 5
const SPAN_KEY = 'task-tree-calendar'
const SPANS: readonly { id: CalendarSpan; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'day', label: 'Day' },
]

const longDay = (key: string) => dayKeyToDate(key).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

function titleOf(span: CalendarSpan, days: readonly string[], cursor: string): string {
  if (span === 'month') return dayKeyToDate(cursor).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  if (span === 'day') return longDay(cursor)
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).formatRange(dayKeyToDate(days[0]), dayKeyToDate(days[6]))
}

interface CellProps {
  day: string
  today: string
  tasks: readonly DueItem[]
  events: readonly CalendarEvent[]
}

/** Fruits drawn in a month cell before "+n". */
const MAX_CELL_FRUITS = 6

/** What was finished that day: the fruits it grew. */
function Harvest({ fruits }: { fruits: readonly TaskFruit[] }) {
  if (fruits.length === 0) return null
  return (
    <p className="mt-1 flex flex-wrap items-center" title={`Finished: ${fruits.map((f) => f.taskName).join(', ')}`}>
      <span className="sr-only">{fruits.length} finished</span>
      {fruits.slice(0, MAX_CELL_FRUITS).map((f) => (
        <PixelIcon key={f.id} name="fruit" color={spectrumFor(f.difficulty).css} className="h-3.5 w-3.5" />
      ))}
      {fruits.length > MAX_CELL_FRUITS && <span aria-hidden="true" className="pl-0.5 text-stone-400">+{fruits.length - MAX_CELL_FRUITS}</span>}
    </p>
  )
}

function MonthCell({ day, today, tasks, events, fruits, inMonth, nowMs, onOpen }: CellProps & { fruits: readonly TaskFruit[]; inMonth: boolean; nowMs: number; onOpen: (day: string) => void }) {
  const h24 = useClock((s) => s.h24)
  const eventRows = events.slice(0, Math.max(1, MAX_PER_CELL - tasks.length))
  const taskRows = tasks.slice(0, MAX_PER_CELL - eventRows.length)
  const more = events.length + tasks.length - eventRows.length - taskRows.length
  return (
    <td
      aria-label={`${longDay(day)}: ${tasks.length === 0 ? 'nothing due' : tasks.map((t) => t.name).join(', ')}${events.length > 0 ? `; events: ${events.map((e) => e.title).join(', ')}` : ''}`}
      className={`relative h-20 border border-stone-800 p-1 align-top transition-colors hover:bg-stone-700/40 ${inMonth ? 'bg-stone-900/40' : 'bg-stone-950/60 text-stone-500'} ${
        day === today ? 'outline outline-1 -outline-offset-1 outline-emerald-600' : ''
      } ${day < today && tasks.length > 0 ? 'bg-red-950/30' : ''}`}
    >
      {/* Its ::after covers the cell, so the whole day is one button. */}
      <button
        type="button"
        onClick={() => onOpen(day)}
        aria-label={`Open ${longDay(day)}`}
        className={`block w-full text-right after:absolute after:inset-0 after:content-[''] ${day === today ? 'font-semibold text-emerald-300' : inMonth ? 'text-stone-400' : ''}`}
      >
        <span className={day === today ? 'rounded-full bg-emerald-700 px-1.5 py-0.5 text-white' : ''}>{Number(day.slice(8))}</span>
      </button>
      <ul className="space-y-0.5">
        {eventRows.map((e, i) => (
          <li key={`${e.id}-${i}`} className={`truncate border-l-2 pl-1 text-stone-400 ${isPast(e, nowMs) ? 'is-past' : ''}`} style={{ borderColor: e.color }}>
            {e.time && <span className="tabular-nums">{timeOfDay(e.startMs, h24)} </span>}
            {e.title}
          </li>
        ))}
        {taskRows.map((t) => (
          <li key={t.id} className="flex items-center gap-1 text-stone-300">
            <PixelIcon name="leaf" className="h-3 w-3" />
            <span className="truncate">{t.name}</span>
          </li>
        ))}
        {more > 0 && <li className="font-medium text-emerald-300">+{more} more</li>}
      </ul>
      <Harvest fruits={fruits} />
    </td>
  )
}

/** Due dates and events (Google, or from .ics files) by month, week or day. */
export function CalendarView({ tasks, allTasks }: { tasks: readonly Task[]; allTasks: readonly Task[] }) {
  const now = useMinute()
  const today = localDayKey(now)
  const [span, setSpan] = useState<CalendarSpan>(() => {
    const saved = safeStorage.get(SPAN_KEY)
    return isCalendarSpan(saved) ? saved : 'month'
  })
  const [cursor, setCursor] = useState(today)
  const [opened, setOpened] = useState<CalendarEvent | null>(null)
  const [importing, setImporting] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const month = cursor.slice(0, 7)
  // Whole weeks around the month, so it also covers the cursor's week and
  // day: changing the view never needs another fetch.
  const weeks = useMemo(() => monthGrid(Number(month.slice(0, 4)), Number(month.slice(5)) - 1), [month])
  const byDay = useMemo(() => tasksByDueDay(tasks), [tasks])
  const google = useGoogleEvents(weeks[0][0], weeks[weeks.length - 1][6])
  const imported = useIcsEvents(weeks[0][0], weeks[weeks.length - 1][6])
  const eventsOn = useMemo(() => eventsByDay([...google.events, ...imported]), [google.events, imported])
  const { fruits, seasons } = useHistory()
  const fruitsOn = useMemo(() => fruitsByDay([fruits, ...seasons.map((s) => s.fruits)].flat()), [fruits, seasons])
  const days = spanDays(span, cursor)

  const show = (next: CalendarSpan) => {
    safeStorage.set(SPAN_KEY, next)
    withTransition(() => setSpan(next))
  }
  const openDay = (day: string) => {
    // The pressed button goes away; the heading names the day that opens.
    heading.current?.focus()
    withTransition(() => {
      setCursor(day)
      setSpan('day')
    })
  }

  return (
    <section aria-label="Calendar" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setCursor(stepSpan(span, cursor, -1))} className={buttonSmall} aria-label={`Previous ${span}`}>
          ‹
        </button>
        <h3 ref={heading} tabIndex={-1} className="min-w-44 text-center text-sm font-semibold text-stone-200 outline-none" aria-live="polite">
          {titleOf(span, days, cursor)}
        </h3>
        <button type="button" onClick={() => setCursor(stepSpan(span, cursor, 1))} className={buttonSmall} aria-label={`Next ${span}`}>
          ›
        </button>
        <button type="button" onClick={() => setCursor(today)} className={buttonSmall}>
          Today
        </button>
        <div role="group" aria-label="Calendar range" className="flex gap-1.5 sm:ml-auto">
          {SPANS.map((s) => (
            <button key={s.id} type="button" aria-pressed={span === s.id} onClick={() => show(s.id)} className={toggleSmall(span === s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => downloadText(`hourwood-${today}.ics`, buildIcs(allTasks), 'text/calendar')}
          className={buttonSmall}
          title="Everything with a due date (tasks and steps), for Google Calendar, Outlook or Apple Calendar (a snapshot: download again after changes)"
        >
          Download .ics
        </button>
        <button type="button" onClick={() => setImporting(true)} className={buttonSmall} title="Show events from Apple Calendar or another app">
          Import .ics
        </button>
      </div>
      {google.needsSignIn && (
        <button type="button" className={buttonSmall} onClick={google.connect}>
          Show my Google events
        </button>
      )}
      {google.error && <p role="alert" className="text-xs text-amber-300">{google.error}</p>}

      {span === 'month' && (
        <table className="w-full table-fixed border-collapse text-xs">
          <thead>
            <tr>
              {WEEKDAYS.map((d) => (
                <th key={d} scope="col" className="py-1 font-medium text-stone-400">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]}>
                {week.map((day) => (
                  <MonthCell key={day} day={day} today={today} tasks={byDay.get(day) ?? []} events={eventsOn.get(day) ?? []} fruits={fruitsOn.get(day) ?? []} inMonth={day.startsWith(month)} nowMs={now.getTime()} onOpen={openDay} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {span !== 'month' && (
        <TimeGrid key={span} days={days.map((day) => ({ day, label: longDay(day), tasks: byDay.get(day) ?? [], events: eventsOn.get(day) ?? [], fruits: fruitsOn.get(day) ?? [] }))} onOpenDay={span === 'week' ? openDay : undefined} onOpenEvent={setOpened} />
      )}
      {importing && <IcsDialog onClose={() => setImporting(false)} />}
      {opened && <EventDetails event={opened} onClose={() => setOpened(null)} />}
    </section>
  )
}
