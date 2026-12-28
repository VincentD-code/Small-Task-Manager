import { describe, expect, it } from 'vitest'
import { parseGoogleEvent, type CalendarEvent } from './google-calendar'
import { DAY_MINUTES, isAllDay, isPast, layoutDay, MIN_BLOCK_MINUTES } from './time-grid'

const DAY = '2026-12-30'
const at = (h: number, m = 0, day = 30) => ({ dateTime: new Date(2026, 11, day, h, m).toISOString() })
const event = (id: string, start: object, end: object) => parseGoogleEvent({ id, start, end }, { name: 'Me', color: '#ffffff' }) as CalendarEvent
const lanes = (events: CalendarEvent[]) => Object.fromEntries(layoutDay(DAY, events).map((b) => [b.event.id, [b.lane, b.lanes]]))

describe('time grid', () => {
  it('places events by the clock', () => {
    expect(layoutDay(DAY, [event('a', at(9, 30), at(11))])).toMatchObject([{ top: 570, height: 90, lane: 0, lanes: 1 }])
  })

  it('puts overlapping events side by side, and only those', () => {
    const events = [event('a', at(9), at(12)), event('b', at(9), at(10)), event('c', at(10), at(11)), event('d', at(12), at(13))]
    expect(lanes(events)).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2], d: [0, 1] })
  })

  it('cuts events at midnight and keeps very short ones readable', () => {
    const night = event('n', at(22), at(3, 0, 31))
    expect(layoutDay(DAY, [night])).toMatchObject([{ top: 1320, height: 120 }])
    expect(layoutDay('2026-12-31', [night])).toMatchObject([{ top: 0, height: 180 }])
    const [late] = layoutDay(DAY, [event('l', at(23, 55), at(23, 58))])
    expect(late.height).toBe(MIN_BLOCK_MINUTES)
    expect(late.top + late.height).toBe(DAY_MINUTES)
  })

  it('knows when an event is over', () => {
    const now = new Date(2026, 11, 30, 11).getTime()
    expect(isPast(event('a', at(9), at(11)), now)).toBe(true)
    expect(isPast(event('b', at(9), at(11, 1)), now)).toBe(false)
    expect(isPast(event('c', { date: DAY }, { date: '2026-12-31' }), now)).toBe(false)
    expect(isPast(event('d', { date: '2026-12-29' }, { date: DAY }), now)).toBe(true)
  })

  it('leaves all-day and day-long events to the strip above', () => {
    const long = event('x', at(9, 0, 29), at(9, 0, 31))
    const allDay = event('y', { date: DAY }, { date: '2026-12-31' })
    expect([long, allDay].every(isAllDay)).toBe(true)
    expect(layoutDay(DAY, [long, allDay])).toEqual([])
  })
})
