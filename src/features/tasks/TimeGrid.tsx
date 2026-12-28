import { useLayoutEffect, useRef, useState } from 'react'
import type { DueItem } from '../../domain/calendar'
import type { TaskFruit } from '../../domain/types'
import type { CalendarEvent } from '../../domain/google-calendar'
import { dayKeyToDate, localDayKey } from '../../domain/dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { DAY_MINUTES, isAllDay, isPast, layoutDay } from '../../domain/time-grid'
import { skyStops, type SkyHours, type SkyTint } from '../../domain/sky'
import { readSkyHours, writeSkyHours } from '../../platform/flags'
import { hourOfDay, shortTime, timeOfDay } from '../../domain/clock'
import { useClock } from '../../state/clock'
import { refreshBackdrop } from '../../state/backdrop'
import { PixelIcon } from '../../ui/PixelIcon'
import { useMinute } from '../../ui/use-minute'
import { DayHoursDialog } from './DayHoursDialog'

const HOUR_PX = 52
const PX = HOUR_PX / 60
const HOURS = Array.from({ length: 24 }, (_, h) => h)
/** All-day events and tasks per day in Week before "Show all": the hours must stay in view. */
const MAX_STRIP = 4
/** Fruits drawn per day before "+n". */
const MAX_FRUITS = 12
/** Blocks shorter than this (minutes) keep title and time on one line. */
const ONE_LINE = 45

export interface GridDay {
  day: string
  label: string
  tasks: readonly DueItem[]
  events: readonly CalendarEvent[]
  /** Grown on this day. */
  fruits: readonly TaskFruit[]
}

interface Props {
  days: readonly GridDay[]
  /** Week only: pressing a day's name opens it. */
  onOpenDay?: (day: string) => void
  onOpenEvent: (event: CalendarEvent) => void
}

/** Night blue, a warm dawn and dusk, clear day: the hours of the tree's own sky. */
const TINTS: Record<SkyTint, string> = { night: 'rgb(60 74 150 / 0.22)', warm: 'rgb(224 138 84 / 0.2)', clear: 'transparent' }
const skyGradient = (hours: SkyHours) => `linear-gradient(to bottom, ${skyStops(hours).map((s) => `${TINTS[s.tint]} ${(s.at / DAY_MINUTES) * 100}%`).join(', ')})`
/** Leaf-shaped corners. */
const LEAF = 'rounded-[3px_12px_3px_12px]'

/** An event's colour, calm enough for text on top in both themes. */
const tint = (color: string) => `color-mix(in oklab, ${color} 38%, var(--color-stone-900))`

/** A day or a week on 24 hours, with tasks and all-day events above. */
export function TimeGrid({ days, onOpenDay, onOpenEvent }: Props) {
  const now = useMinute()
  const h24 = useClock((s) => s.h24)
  const timeLabel = (minutes: number) => timeOfDay(new Date(2026, 0, 1, 0, minutes), h24)
  const today = localDayKey(now)
  const nowMs = now.getTime()
  const showsToday = days.some((d) => d.day === today)
  const nowMinute = now.getHours() * 60 + now.getMinutes()
  const scroller = useRef<HTMLDivElement>(null)
  const wide = days.length === 1
  const [hours, setHours] = useState(readSkyHours)
  const [editing, setEditing] = useState<'sun' | 'moon' | null>(null)
  const [showAll, setShowAll] = useState(false)
  const most = Math.max(...days.map((d) => d.tasks.length + d.events.filter(isAllDay).length))
  const cut = !wide && !showAll && most > MAX_STRIP
  const columns = { gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))` }

  useLayoutEffect(() => {
    const hour = showsToday ? Math.max(0, new Date().getHours() - 1) : Math.floor(hours.sun / 60)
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
          {days.map(({ day, label, tasks, events, fruits }) => {
            const allDay = events.filter(isAllDay)
            const strip = cut ? allDay.slice(0, MAX_STRIP) : allDay
            const due = cut ? tasks.slice(0, MAX_STRIP - strip.length) : tasks
            const hidden = allDay.length + tasks.length - strip.length - due.length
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
                <ul className={wide ? 'flex flex-wrap gap-1' : 'space-y-1'}>
                  {strip.map((e, i) => (
                    <li key={`${e.id}-${i}`} className={isPast(e, nowMs) ? 'is-past' : ''}>
                      <button
                        type="button"
                        onClick={() => onOpenEvent(e)}
                        className={`block w-full break-words ${LEAF} border-l-4 px-1.5 py-1 text-left text-stone-100 transition hover:brightness-125`}
                        style={{ background: tint(e.color), borderColor: e.color }}
                      >
                        {e.title}
                      </button>
                    </li>
                  ))}
                  {due.map((t) => (
                    <li key={t.id} className={`flex items-baseline gap-1.5 rounded-md px-1.5 py-1 text-stone-100 ${day < today ? 'bg-red-950/50' : 'bg-stone-800/60'}`} title={`${t.isStep ? 'Step' : 'Task'} ${day < today ? 'overdue' : 'due'}`}>
                      <PixelIcon name="leaf" className="h-3 w-3 self-center" />
                      <span className={cut ? 'min-w-0 truncate' : 'min-w-0 break-words'} title={t.name}>
                        {t.name}
                      </span>
                    </li>
                  ))}
                </ul>
                {hidden > 0 && <p className="px-1.5 font-medium text-emerald-300">+{hidden} more</p>}
                {fruits.length > 0 && (
                  <p className="flex flex-wrap items-center gap-px px-1" title={`Finished: ${fruits.map((f) => f.taskName).join(', ')}`}>
                    <span className="sr-only">{fruits.length} finished</span>
                    {fruits.slice(0, MAX_FRUITS).map((f) => (
                      <PixelIcon key={f.id} name="fruit" color={spectrumFor(f.difficulty).css} />
                    ))}
                    {fruits.length > MAX_FRUITS && <span aria-hidden="true" className="text-stone-400">+{fruits.length - MAX_FRUITS}</span>}
                  </p>
                )}
              </section>
            )
          })}
        </div>
        {!wide && most > MAX_STRIP && (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className="w-full border-b border-stone-700 py-1 pl-16 text-left text-xs sm:pl-0 sm:text-center text-stone-300 hover:bg-stone-700/40 hover:text-stone-50">
            {showAll ? 'Show fewer tasks' : 'Show all tasks'}
          </button>
        )}
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable by keyboard */}
        <div ref={scroller} tabIndex={0} role="region" aria-label="Hours" className="h-[60vh] min-h-80 overflow-y-auto [scrollbar-gutter:stable]">
          <div className="relative grid text-xs" style={{ ...columns, height: DAY_MINUTES * PX }}>
            <div className="relative">
              {(['sun', 'moon'] as const).map((which) => (
                <button
                  key={which}
                  type="button"
                  onClick={() => setEditing(which)}
                  aria-label={which === 'sun' ? `Get up at ${timeLabel(hours.sun)}, change` : `Go to sleep at ${timeLabel(hours.moon)}, change`}
                  title={which === 'sun' ? `Get up: ${timeLabel(hours.sun)} (press to change)` : `Go to sleep: ${timeLabel(hours.moon)} (press to change)`}
                  className="absolute left-0 z-30 flex h-6 w-5 -translate-y-1/2 items-center justify-center rounded-full transition hover:scale-125"
                  // The whole button stays inside the day.
                  style={{ top: Math.min(DAY_MINUTES * PX - 12, Math.max(12, hours[which] * PX)) }}
                >
                  <PixelIcon name={which} />
                </button>
              ))}
              <div aria-hidden="true">
              {/* The time label takes the place of an hour it would cover. */}
              {HOURS.filter((h) => !showsToday || Math.abs(h * 60 - nowMinute) > 20).map((h) => (
                <span key={h} className={`absolute right-2 whitespace-nowrap tabular-nums text-stone-400 ${h === 0 ? '' : '-translate-y-1/2'}`} style={{ top: h * HOUR_PX }}>
                  {hourOfDay(h, h24)}
                </span>
              ))}
              {showsToday && (
                <span className="absolute right-1 z-20 -translate-y-1/2 whitespace-nowrap rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white" style={{ top: nowMinute * PX }}>
                  {shortTime(now, h24)}
                </span>
              )}
              </div>
            </div>
            {days.map(({ day, label, events }) => (
              <div
                key={day}
                className={`relative border-l border-stone-700/60 ${day === today ? 'bg-emerald-900/15' : ''}`}
                style={{ backgroundImage: `repeating-linear-gradient(to bottom, color-mix(in oklab, var(--color-stone-600) 45%, transparent) 0 1px, transparent 1px ${HOUR_PX}px), ${skyGradient(hours)}` }}
              >
                {/* The part of the week that is behind us. */}
                {day <= today && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bg-stone-950/45" style={{ height: (day < today ? DAY_MINUTES : nowMinute) * PX }} />}
                <ul aria-label={`Events on ${label}`}>
                  {layoutDay(day, events).map(({ event: e, top, height, lane, lanes }, i) => (
                    <li key={`${e.id}-${i}`} className={`absolute p-px ${isPast(e, nowMs) ? 'is-past' : ''}`} style={{ top: top * PX, height: height * PX, left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` }}>
                      <button
                        type="button"
                        onClick={() => onOpenEvent(e)}
                        title={`${timeOfDay(e.startMs, h24)}${e.until ? ` – ${timeOfDay(e.endMs, h24)}` : ''} ${e.title}${e.location ? `\n${e.location}` : ''}`}
                        className={`flex h-full w-full flex-col justify-start overflow-hidden ${LEAF} border-l-4 px-1 py-0.5 text-left leading-tight text-stone-100 transition hover:brightness-125`}
                        style={{ background: tint(e.color), borderColor: e.color }}
                      >
                        {height < ONE_LINE ? (
                          <span className="w-full truncate">
                            <span className="font-medium">{e.title}</span> <span className="tabular-nums text-stone-300">{timeOfDay(e.startMs, h24)}</span>
                          </span>
                        ) : (
                          <>
                            <span className="w-full break-words font-medium">{e.title}</span>
                            <span className="w-full tabular-nums text-stone-300">
                              {timeOfDay(e.startMs, h24)}
                              {(wide || lanes === 1) && e.until && ` – ${timeOfDay(e.endMs, h24)}`}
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
      {editing && (
        <DayHoursDialog
          hours={hours}
          field={editing}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            writeSkyHours(next)
            setHours(next)
            refreshBackdrop()
          }}
        />
      )}
    </div>
  )
}
