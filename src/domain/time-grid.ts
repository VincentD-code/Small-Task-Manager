/** Places events on a 24-hour day: position by wall clock, overlaps side by side. Pure. */
import type { CalendarEvent } from './google-calendar'
import { dayDiff, localDayKey } from './dates'

export const DAY_MINUTES = 24 * 60
/** Shorter events are drawn this long, so their title fits. */
export const MIN_BLOCK_MINUTES = 25

export interface Block {
  event: CalendarEvent
  /** Minutes from midnight. */
  top: number
  height: number
  /** Its lane, of how many side by side. */
  lane: number
  lanes: number
}

/** All-day events, and timed ones of a day or longer, go above the hours. */
export const isAllDay = (e: CalendarEvent): boolean => e.time === null || e.endMs - e.startMs >= DAY_MINUTES * 60_000

/** Over: a timed event once it has ended, an all-day one after its last day. */
export const isPast = (e: CalendarEvent, nowMs: number): boolean =>
  e.time === null ? e.days[e.days.length - 1] < localDayKey(nowMs) : e.endMs <= nowMs

function minuteOn(day: string, ms: number): number {
  const diff = dayDiff(day, localDayKey(ms))
  if (diff !== 0) return diff < 0 ? 0 : DAY_MINUTES
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes()
}

/** The day's timed events as blocks; `events` in any order. */
export function layoutDay(day: string, events: readonly CalendarEvent[]): Block[] {
  const blocks = events
    .filter((e) => !isAllDay(e))
    .map((event): Block => {
      const start = minuteOn(day, event.startMs)
      const height = Math.max(MIN_BLOCK_MINUTES, minuteOn(day, event.endMs) - start)
      // A late, short event still has to fit above midnight.
      return { event, top: Math.min(start, DAY_MINUTES - height), height, lane: 0, lanes: 1 }
    })
    .sort((a, b) => a.top - b.top || b.height - a.height)
  let group: Block[] = []
  let laneEnds: number[] = []
  const close = () => {
    for (const b of group) b.lanes = laneEnds.length
    group = []
    laneEnds = []
  }
  for (const b of blocks) {
    if (laneEnds.every((end) => end <= b.top)) close()
    const free = laneEnds.findIndex((end) => end <= b.top)
    b.lane = free === -1 ? laneEnds.length : free
    laneEnds[b.lane] = b.top + b.height
    group.push(b)
  }
  close()
  return blocks
}
