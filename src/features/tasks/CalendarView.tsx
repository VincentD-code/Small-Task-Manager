import { useMemo, useState } from 'react'
import type { Task } from '../../domain/types'
import { buildIcs, monthGrid, tasksByDueDay } from '../../domain/calendar'
import { eventsByDay } from '../../domain/google-calendar'
import { useGoogleEvents } from '../../state/google-calendar'
import { localDayKey } from '../../domain/dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { downloadText } from '../../platform/download'
import { buttonSmall } from '../../ui/styles'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MAX_PER_DAY = 3

/** Month grid of due dates, with an .ics download of every dated task. */
export function CalendarView({ tasks, allTasks }: { tasks: readonly Task[]; allTasks: readonly Task[] }) {
  const today = localDayKey(new Date())
  const [cursor, setCursor] = useState(() => {
    const d = new Date()
    return { year: d.getFullYear(), month: d.getMonth() }
  })
  const weeks = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])
  const byDay = useMemo(() => tasksByDueDay(tasks), [tasks])
  const google = useGoogleEvents(weeks[0][0], weeks[weeks.length - 1][6])
  const eventsOn = useMemo(() => eventsByDay(google.events), [google.events])
  const monthKey = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`
  const title = new Date(cursor.year, cursor.month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const step = (by: number) =>
    setCursor((c) => {
      const d = new Date(c.year, c.month + by, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })

  return (
    <section aria-label="Calendar" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => step(-1)} className={buttonSmall} aria-label="Previous month">
          ‹
        </button>
        <h3 className="text-sm font-semibold text-stone-200 min-w-36 text-center" aria-live="polite">
          {title}
        </h3>
        <button type="button" onClick={() => step(1)} className={buttonSmall} aria-label="Next month">
          ›
        </button>
        <button
          type="button"
          onClick={() => {
            const d = new Date()
            setCursor({ year: d.getFullYear(), month: d.getMonth() })
          }}
          className={buttonSmall}
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => downloadText(`hourwood-${today}.ics`, buildIcs(allTasks), 'text/calendar')}
          className={`${buttonSmall} ml-auto`}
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
              {week.map((day) => {
                const list = byDay.get(day) ?? []
                const events = eventsOn.get(day) ?? []
                const eventRows = events.slice(0, Math.max(1, MAX_PER_DAY - list.length))
                const taskRows = list.slice(0, MAX_PER_DAY - eventRows.length)
                const more = events.length + list.length - eventRows.length - taskRows.length
                const inMonth = day.startsWith(monthKey)
                const label = new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
                return (
                  <td
                    key={day}
                    aria-label={`${label}: ${list.length === 0 ? 'nothing due' : list.map((t) => t.name).join(', ')}${events.length > 0 ? `; events: ${events.map((e) => e.title).join(', ')}` : ''}`}
                    className={`align-top h-20 p-1 border border-stone-800 ${inMonth ? 'bg-stone-900/40' : 'bg-stone-950 text-stone-600'} ${
                      day === today ? 'outline outline-1 -outline-offset-1 outline-emerald-600' : ''
                    } ${day < today && list.length > 0 ? 'bg-red-950/30' : ''}`}
                  >
                    <div className={`text-right ${day === today ? 'text-emerald-300 font-semibold' : inMonth ? 'text-stone-400' : ''}`}>
                      {Number(day.slice(8))}
                    </div>
                    <ul className="space-y-0.5">
                      {eventRows.map((e) => (
                        <li key={e.id} className="truncate border-l-2 pl-1 text-stone-400" style={{ borderColor: e.color }} title={`${e.time ? `${e.time} ` : ''}${e.title} (Google Calendar)`}>
                          {e.time && <span className="tabular-nums">{e.time} </span>}
                          {e.title}
                        </li>
                      ))}
                      {taskRows.map((t) => (
                        <li key={t.id} className="flex items-center gap-1 truncate text-stone-300" title={t.name}>
                          <span aria-hidden="true" className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ background: spectrumFor(t.difficulty).css }} />
                          <span className="truncate">{t.name}</span>
                        </li>
                      ))}
                      {more > 0 && <li className="text-stone-400">+{more} more</li>}
                    </ul>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
