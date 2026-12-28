import { describe, expect, it } from 'vitest'
import { eventsByDay, eventsForTasks, parseGoogleEvent, planEvents, type GoogleEvent } from './google-calendar'
import { sanitizeTask } from '../state/taskStore'
import { dayKeyToDate } from './dates'

const task = (over: Record<string, unknown> = {}) =>
  sanitizeTask({ id: 'a1', name: 'Essay', difficulty: 3, dueDate: dayKeyToDate('2026-12-31').toISOString(), ...over })

describe('tasks to calendar events', () => {
  it('makes an all-day event with an exclusive end and an id Google accepts', () => {
    const [e] = eventsForTasks([task({ repeatType: 'weekly' })])
    expect(e.id).toMatch(/^[a-v0-9]{5,1024}$/)
    expect([e.start.date, e.end.date]).toEqual(['2026-12-31', '2027-01-01'])
    expect(e.recurrence).toEqual(['RRULE:FREQ=WEEKLY'])
  })

  it('leaves out finished and undated tasks', () => {
    expect(eventsForTasks([task({ isCompleted: true }), task({ dueDate: null })])).toEqual([])
  })

  it('plans only what changed and never touches events it did not write', () => {
    const [same] = eventsForTasks([task()])
    const [renamed] = eventsForTasks([task({ name: 'Essay 2' })])
    const [other] = eventsForTasks([task({ id: 'b2' })])
    const mine = { id: 'users-own-event', summary: 'Mine' }
    expect(planEvents([same], [same, mine])).toEqual({ insert: [], update: [], remove: [] })
    expect(planEvents([renamed], [same, mine])).toEqual({ insert: [], update: [renamed], remove: [] })
    expect(planEvents([other], [same, mine])).toEqual({ insert: [other], update: [], remove: [same.id] })
    expect(planEvents([same], [{ ...same, status: 'cancelled' }]).insert).toEqual([same])
  })
})

describe('events from Google', () => {
  it('spreads all-day events over their days and ends a midnight event the day before', () => {
    const trip = parseGoogleEvent({ id: 't', summary: 'Trip', start: { date: '2026-12-30' }, end: { date: '2027-01-02' } }, '#fff')
    expect(trip?.days).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
    const start = dayKeyToDate('2026-12-30')
    start.setHours(20)
    const party = parseGoogleEvent({ id: 'p', start: { dateTime: start.toISOString() }, end: { dateTime: dayKeyToDate('2026-12-31').toISOString() } }, '#fff')
    expect(party).toMatchObject({ title: '(No title)', days: ['2026-12-30'] })
    const byDay = eventsByDay([party, trip] as GoogleEvent[])
    expect(byDay.get('2026-12-30')?.map((e) => e.id)).toEqual(['t', 'p'])
  })

  it('caps very long events and skips broken or cancelled ones', () => {
    expect(parseGoogleEvent({ id: 'x', start: { date: '2020-01-01' }, end: { date: '2030-01-01' } }, '#fff')?.days).toHaveLength(62)
    for (const bad of [null, {}, { id: 'x' }, { id: 'x', status: 'cancelled', start: { date: '2026-12-30' } }]) expect(parseGoogleEvent(bad, '#fff')).toBeNull()
  })
})
