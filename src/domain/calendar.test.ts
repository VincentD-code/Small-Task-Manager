import { describe, expect, it } from 'vitest'
import { buildIcs, monthGrid, spanDays, stepSpan, tasksByDueDay } from './calendar'
import { sanitizeTask } from '../state/taskStore'

describe('calendar', () => {
  it('builds Monday-first weeks covering the month', () => {
    const dec = monthGrid(2026, 11) // Dec 2026 starts on a Tuesday
    expect(dec[0][0]).toBe('2026-11-30')
    expect(dec.at(-1)!.at(-1)).toBe('2027-01-03')
    expect(dec).toHaveLength(5)
    expect(monthGrid(2027, 1)[0][0]).toBe('2027-02-01') // Feb 2027 starts on a Monday
  })

  it('steps through months, weeks and days across a year end', () => {
    expect(spanDays('week', '2027-01-01')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(spanDays('day', '2027-01-01')).toEqual(['2027-01-01'])
    expect(spanDays('month', '2027-02-10')).toHaveLength(28)
    expect(stepSpan('week', '2026-12-28', 1)).toBe('2027-01-04')
    expect(stepSpan('day', '2027-01-01', -1)).toBe('2026-12-31')
    expect(stepSpan('month', '2027-01-31', 1)).toBe('2027-02-28')
  })

  it('groups active dated tasks by local due day', () => {
    const tasks = [
      sanitizeTask({ id: 'a', name: 'A', dueDate: new Date(2026, 11, 24).toISOString() }),
      sanitizeTask({ id: 'b', name: 'B', dueDate: new Date(2026, 11, 24).toISOString(), isCompleted: true }),
      sanitizeTask({ id: 'c', name: 'C' }),
    ]
    expect([...tasksByDueDay(tasks).entries()].map(([k, v]) => [k, v.map((t) => t.name)])).toEqual([['2026-12-24', ['A']]])
  })

  it('writes valid all-day events with repeats, alarms, escaping and folding', () => {
    const ics = buildIcs(
      [
        sanitizeTask({
          id: 't1', name: 'GEE, ch. 3; read', category: 'GEE', difficulty: 7, repeatType: 'every_x_days', repeatInterval: 3,
          dueDate: new Date(2026, 11, 24).toISOString(), reminder: '2026-12-24T08:00:00.000Z',
          description: 'x'.repeat(120),
        }),
        sanitizeTask({ id: 'u', name: 'undated' }),
      ],
      new Date('2026-12-23T12:00:00Z'),
    )
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261225')
    expect(ics).toContain('SUMMARY:GEE\\, ch. 3\\; read')
    expect(ics).toContain('RRULE:FREQ=DAILY;INTERVAL=3')
    expect(ics).toContain('TRIGGER;VALUE=DATE-TIME:20261224T080000Z')
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1)
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })
})
