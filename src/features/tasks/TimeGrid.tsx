import { useLayoutEffect, useRef } from 'react'
import type { Task } from '../../domain/types'
import type { GoogleEvent } from '../../domain/google-calendar'
import { dayKeyToDate, localDayKey } from '../../domain/dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { DAY_MINUTES, isAllDay, isPast, layoutDay } from '../../domain/time-grid'
import { useMinute } from '../../ui/use-minute'

const HOUR_PX = 52
const PX = HOUR_PX / 60
const HOURS = Array.from({ length: 24 }, (_, h) => h)
/** Where the grid opens when today isn't shown. */
const MORNING = 7
/** Blocks shorter than this (minutes) keep title and time on one line. */
const ONE_LINE = 45

export interface GridDay {
  day: string
  label: string
  tasks: readonly Task[]
  events: readonly GoogleEvent[]
}

interface Props {
  days: readonly GridDay[]
  /** Week only: pressing a day's name opens it. */
  onOpenDay?: (day: string) => void
  onOpenEvent: (event: GoogleEvent) => void
}

const hourLabel = (h: number) => new Date(2026, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })
/** An event's colour, calm enough for text on top in both themes. */
const tint = (color: string) => `color-mix(in oklab, ${color} 38%, var(--color-stone-900))`

/** A day or a week on 24 hours, with tasks and all-day events above. */
export function TimeGrid({ days, onOpenDay, onOpenEvent }: Props) {
  const now = useMinute()
  const today = localDayKey(now)
  const nowMs = now.getTime()
  const showsToday = days.some((d) => d.day === today)
  const nowMinute = now.getHours() * 60 + now.getMinutes()
  const scroller = useRef<HTMLDivElement>(null)
  const wide = days.length === 1
  const columns = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` }

  useLayoutEffect(() => {
    const hour = showsToday ? Math.max(0, new Date().getHours() - 1) : MORNING
    if (scroller.current) scroller.current.scrollTop = hour * HOUR_PX
    // Only on opening: paging keeps the hours in view.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  return (
    <div className="overflow-x-auto">
      <div className={wide ? '' : 'min-w-[46rem]'}>
        {/* The hidden overflow and gutter line these columns up with the hours'. */}
        <div className="grid overflow-hidden border-b border-stone-700 pb-2 text-xs [scrollbar-gutter:stable]" style={columns}>
          <span className="pr-2 pt-1 text-right text-stone-400">{wide ? 'All day' : ''}</span>
          {days.map(({ day, label, tasks, events }) => {
            const strip = events.filter(isAllDay)
            return (
              <section key={day} aria-label={label} className="min-w-0 space-y-1 px-0.5">
                {onOpenDay && (
                  <button
                    type="button"
                    onClick={() => onOpenDay(day)}
                    aria-label={`Open ${label}`}
                    aria-current={day === today ? 'date' : undefined}
                    className={`flex w-full items-baseline justify-center gap-1.5 rounded-lg py-1 hover:bg-stone-700/50 ${day === today ? 'bg-emerald-900/40' : ''}`}
                  >
                    <span className="text-stone-400">{dayKeyToDate(day).toLocaleDateString(undefined, { weekday: 'short' })}</span>
                    <span className={`text-sm font-semibold ${day === today ? 'rounded-full bg-emerald-700 px-2 text-white' : day < today ? 'text-stone-400' : 'text-stone-100'}`}>{Number(day.slice(8))}</span>
                  </button>
                )}
                <ul className="space-y-1">
                  {strip.map((e, i) => (
                    <li key={`${e.id}-${i}`} className={isPast(e, nowMs) ? 'is-past' : ''}>
                      <button
                        type="button"
                        onClick={() => onOpenEvent(e)}
                        className="block w-full break-words rounded-md border-l-4 px-1.5 py-1 text-left text-stone-100 transition hover:brightness-125"
                        style={{ background: tint(e.color), borderColor: e.color }}
                      >
                        {e.title}
                      </button>
                    </li>
                  ))}
                  {tasks.map((t) => (
                    <li key={t.id} className={`flex items-baseline gap-1.5 rounded-md px-1.5 py-1 text-stone-100 ${day < today ? 'bg-red-950/50' : 'bg-stone-800/60'}`} title={day < today ? 'Overdue task' : 'Task due'}>
                      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: spectrumFor(t.difficulty).css }} />
                      <span className="min-w-0 break-words">{t.name}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable by keyboard */}
        <div ref={scroller} tabIndex={0} role="region" aria-label="Hours" className="h-[60vh] min-h-80 overflow-y-auto [scrollbar-gutter:stable]">
          <div className="relative grid text-xs" style={{ ...columns, height: DAY_MINUTES * PX }}>
            <div aria-hidden="true" className="relative">
              {/* The time label takes the place of an hour it would cover. */}
              {HOURS.filter((h) => !showsToday || Math.abs(h * 60 - nowMinute) > 20).map((h) => (
                <span key={h} className={`absolute right-2 whitespace-nowrap tabular-nums text-stone-400 ${h === 0 ? '' : '-translate-y-1/2'}`} style={{ top: h * HOUR_PX }}>
                  {hourLabel(h)}
                </span>
              ))}
              {showsToday && (
                <span className="absolute right-1 z-20 -translate-y-1/2 whitespace-nowrap rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white" style={{ top: nowMinute * PX }}>
                  {now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')}
                </span>
              )}
            </div>
            {days.map(({ day, label, events }) => (
              <div
                key={day}
                className={`relative border-l border-stone-700/60 ${day === today ? 'bg-emerald-900/15' : ''}`}
                style={{ backgroundImage: `repeating-linear-gradient(to bottom, color-mix(in oklab, var(--color-stone-600) 45%, transparent) 0 1px, transparent 1px ${HOUR_PX}px)` }}
              >
                {/* The part of the week that is behind us. */}
                {day <= today && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bg-stone-950/45" style={{ height: (day < today ? DAY_MINUTES : nowMinute) * PX }} />}
                <ul aria-label={`Events on ${label}`}>
                  {layoutDay(day, events).map(({ event: e, top, height, lane, lanes }, i) => (
                    <li key={`${e.id}-${i}`} className={`absolute p-px ${isPast(e, nowMs) ? 'is-past' : ''}`} style={{ top: top * PX, height: height * PX, left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` }}>
                      <button
                        type="button"
                        onClick={() => onOpenEvent(e)}
                        title={`${e.time}${e.until ? ` – ${e.until}` : ''} ${e.title}${e.location ? `\n${e.location}` : ''}`}
                        className="flex h-full w-full flex-col justify-start overflow-hidden rounded-md border-l-4 px-1 py-0.5 text-left leading-tight text-stone-100 transition hover:brightness-125"
                        style={{ background: tint(e.color), borderColor: e.color }}
                      >
                        {height < ONE_LINE ? (
                          <span className="w-full truncate">
                            <span className="font-medium">{e.title}</span> <span className="tabular-nums text-stone-300">{e.time}</span>
                          </span>
                        ) : (
                          <>
                            <span className="w-full break-words font-medium">{e.title}</span>
                            <span className="w-full tabular-nums text-stone-300">
                              {e.time}
                              {(wide || lanes === 1) && e.until && ` – ${e.until}`}
                            </span>
                            {e.location && <span className="w-full break-words text-stone-300">{e.location}</span>}
                          </>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                {showsToday && day !== today && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-red-500/50" style={{ top: nowMinute * PX }} />}
                {day === today && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-500" style={{ top: nowMinute * PX }}>
                    <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-red-500" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
