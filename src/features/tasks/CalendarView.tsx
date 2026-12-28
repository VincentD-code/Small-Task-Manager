import { useMemo, useRef, useState } from 'react'
import type { Task } from '../../domain/types'
import { buildIcs, isCalendarSpan, monthGrid, spanDays, stepSpan, tasksByDueDay, type CalendarSpan } from '../../domain/calendar'
import { eventsByDay, type GoogleEvent } from '../../domain/google-calendar'
import { useGoogleEvents } from '../../state/google-calendar'
import { dayKeyToDate, localDayKey } from '../../domain/dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { downloadText } from '../../platform/download'
import { safeStorage } from '../../platform/storage'
import { buttonSmall, toggleSmall } from '../../ui/styles'
import { withTransition } from '../../ui/transition'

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

interface DayProps {
  day: string
  today: string
  tasks: readonly Task[]
  events: readonly GoogleEvent[]
}

function Dot({ task }: { task: Task }) {
  return <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: spectrumFor(task.difficulty).css }} />
}

function MonthCell({ day, today, tasks, events, inMonth, onOpen }: DayProps & { inMonth: boolean; onOpen: (day: string) => void }) {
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
        {Number(day.slice(8))}
      </button>
      <ul className="space-y-0.5">
        {eventRows.map((e, i) => (
          <li key={`${e.id}-${i}`} className="truncate border-l-2 pl-1 text-stone-400" style={{ borderColor: e.color }}>
            {e.time && <span className="tabular-nums">{e.time} </span>}
            {e.title}
          </li>
        ))}
        {taskRows.map((t) => (
          <li key={t.id} className="flex items-center gap-1 text-stone-300">
            <Dot task={t} />
            <span className="truncate">{t.name}</span>
          </li>
        ))}
        {more > 0 && <li className="font-medium text-emerald-300">+{more} more</li>}
      </ul>
    </td>
  )
}

function WeekDay({ day, today, tasks, events, onOpen }: DayProps & { onOpen: (day: string) => void }) {
  return (
    <section aria-label={longDay(day)} className={`min-w-0 rounded-xl p-1.5 text-xs ${day === today ? 'bg-emerald-900/30 ring-1 ring-emerald-600' : 'bg-stone-900/40'}`}>
      <button type="button" onClick={() => onOpen(day)} aria-label={`Open ${longDay(day)}`} className="mb-1.5 flex w-full items-baseline gap-1.5 rounded-lg px-1 py-0.5 hover:bg-stone-700/50">
        <span className="text-stone-400">{WEEKDAYS[(dayKeyToDate(day).getDay() + 6) % 7]}</span>
        <span className={`text-sm font-semibold ${day === today ? 'text-emerald-300' : 'text-stone-100'}`}>{Number(day.slice(8))}</span>
        {events.length + tasks.length > 0 && <span className="ml-auto tabular-nums text-stone-400">{events.length + tasks.length}</span>}
      </button>
      <ul className="space-y-1">
        {events.map((e, i) => (
          <li key={`${e.id}-${i}`} className="break-words rounded-md border-l-2 bg-stone-800/50 px-1.5 py-1 text-stone-300" style={{ borderColor: e.color }}>
            {e.time && <span className="block tabular-nums text-stone-400">{e.time}</span>}
            {e.title}
          </li>
        ))}
        {tasks.map((t) => (
          <li key={t.id} className="flex items-baseline gap-1.5 rounded-md bg-stone-800/50 px-1.5 py-1 text-stone-100">
            <Dot task={t} />
            <span className="min-w-0 break-words">{t.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DayAgenda({ day, today, tasks, events }: DayProps) {
  if (tasks.length + events.length === 0) return <p className="py-10 text-center text-sm text-stone-400">Nothing on this day.</p>
  return (
    <div className="space-y-4 text-sm">
      {tasks.length > 0 && (
        <section aria-label="Tasks due">
          <h4 className={`mb-1.5 text-xs font-semibold ${day < today ? 'text-red-300' : 'text-stone-400'}`}>
            {day < today ? 'Overdue tasks' : 'Tasks due'} ({tasks.length})
          </h4>
          <ul className="space-y-1">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2.5 rounded-lg bg-stone-800/50 px-3 py-2 text-stone-100">
                <Dot task={t} />
                <span className="min-w-0 break-words">{t.name}</span>
                {t.category && <span className="ml-auto shrink-0 text-xs text-stone-400">{t.category}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {events.length > 0 && (
        <section aria-label="Google events">
          <h4 className="mb-1.5 text-xs font-semibold text-stone-400">Events ({events.length})</h4>
          <ul className="space-y-1">
            {events.map((e, i) => (
              <li key={`${e.id}-${i}`} className="flex gap-3 rounded-lg border-l-4 bg-stone-800/50 px-3 py-2 text-stone-200" style={{ borderColor: e.color }}>
                <span className="w-36 shrink-0 tabular-nums text-stone-400">{e.time ? `${e.time}${e.until ? ` – ${e.until}` : ''}` : 'All day'}</span>
                <span className="min-w-0 break-words">{e.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Due dates and Google events by month, week or day, with an .ics download. */
export function CalendarView({ tasks, allTasks }: { tasks: readonly Task[]; allTasks: readonly Task[] }) {
  const today = localDayKey(new Date())
  const [span, setSpan] = useState<CalendarSpan>(() => {
    const saved = safeStorage.get(SPAN_KEY)
    return isCalendarSpan(saved) ? saved : 'month'
  })
  const [cursor, setCursor] = useState(today)
  const heading = useRef<HTMLHeadingElement>(null)
  const month = cursor.slice(0, 7)
  // Whole weeks around the month, so it also covers the cursor's week and
  // day: changing the view never needs another fetch.
  const weeks = useMemo(() => monthGrid(Number(month.slice(0, 4)), Number(month.slice(5)) - 1), [month])
  const byDay = useMemo(() => tasksByDueDay(tasks), [tasks])
  const google = useGoogleEvents(weeks[0][0], weeks[weeks.length - 1][6])
  const eventsOn = useMemo(() => eventsByDay(google.events), [google.events])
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
  const dayProps = (day: string): DayProps => ({ day, today, tasks: byDay.get(day) ?? [], events: eventsOn.get(day) ?? [] })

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
          title="All active tasks with a due date, for Google Calendar, Outlook or Apple Calendar (a snapshot: download again after changes)"
        >
          Download .ics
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
                  <MonthCell key={day} {...dayProps(day)} inMonth={day.startsWith(month)} onOpen={openDay} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {span === 'week' && (
        <div className="grid gap-1.5 md:grid-cols-7">
          {days.map((day) => (
            <WeekDay key={day} {...dayProps(day)} onOpen={openDay} />
          ))}
        </div>
      )}
      {span === 'day' && <DayAgenda {...dayProps(cursor)} />}
    </section>
  )
}
