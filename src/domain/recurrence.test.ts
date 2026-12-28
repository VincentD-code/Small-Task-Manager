import { describe, expect, it } from 'vitest'
import type { RepeatType } from './types'
import { localDayKey } from './dates'
import { cleanRepeatDays, nextRecurrence, repeatLabel, repeatStepDays } from './recurrence'

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString()

function done(repeatType: RepeatType, completedAt: string, extra: Partial<{ dueDate: string | null; reminder: string | null; repeatInterval: number }> = {}) {
  return { repeatType, repeatInterval: 0, isCompleted: true, completedAt, dueDate: null, reminder: null, ...extra }
}

describe('nextRecurrence', () => {
  it('ignores non-repeating and uncompleted tasks', () => {
    expect(nextRecurrence(done('none', at(2026, 12, 23)))).toBeNull()
    expect(nextRecurrence({ ...done('daily', at(2026, 12, 23)), isCompleted: false })).toBeNull()
  })

  it('daily: comes back the next LOCAL day, even when completed just after midnight', () => {
    const r = nextRecurrence(done('daily', at(2026, 12, 24, 0, 30)))!
    expect(r.day).toBe('2026-12-25')
    expect(r.dueDate).toBeNull()
  })

  it('daily with a due date: an overdue task moves to the day after completion', () => {
    const r = nextRecurrence(done('daily', at(2026, 12, 23, 18), { dueDate: at(2026, 12, 20) }))!
    expect(r.day).toBe('2026-12-24')
    expect(localDayKey(new Date(r.dueDate!))).toBe('2026-12-24')
    expect(new Date(r.dueDate!).getHours()).toBe(0)
  })

  it('weekly: comes back on the next due weekday, not the next day', () => {
    // Due Monday 21 Dec, done Wednesday 23 → next Monday 28.
    const r = nextRecurrence(done('weekly', at(2026, 12, 23), { dueDate: at(2026, 12, 21) }))!
    expect(r.day).toBe('2026-12-28')
    // Done early (before its due day): that occurrence counts, next is a week later.
    const early = nextRecurrence(done('weekly', at(2026, 12, 23), { dueDate: at(2026, 12, 28) }))!
    expect(early.day).toBe('2027-01-04')
  })

  it('weekly without days or a date: once a week, fresh when Sunday ends', () => {
    // Wed 23, Sun 27 at 23:59 and Mon 28 at 00:00.
    expect(nextRecurrence(done('weekly', at(2026, 12, 23, 9)))!.day).toBe('2026-12-28')
    expect(nextRecurrence(done('weekly', at(2026, 12, 27, 23, 59)))!.day).toBe('2026-12-28')
    expect(nextRecurrence(done('weekly', at(2026, 12, 28)))!.day).toBe('2027-01-04')
  })

  it('weekly on chosen days: the next of them, with its due date and reminder', () => {
    const days = { repeatDays: [1, 3, 5] }
    const next = (completed: string, due: string | null, reminder: string | null = null) => nextRecurrence({ ...done('weekly', completed, { dueDate: due, reminder }), ...days })!
    expect(next(at(2026, 12, 21, 20), at(2026, 12, 21)).day).toBe('2026-12-23')
    expect(next(at(2026, 12, 25), at(2026, 12, 25)).day).toBe('2026-12-28')
    // Late (Monday's on Tuesday), then early (Friday's on Thursday).
    expect(next(at(2026, 12, 22), at(2026, 12, 21)).day).toBe('2026-12-23')
    expect(next(at(2026, 12, 24), at(2026, 12, 25)).day).toBe('2026-12-28')
    const r = next(at(2026, 12, 21), at(2026, 12, 21), at(2026, 12, 21, 8, 15))
    expect([localDayKey(new Date(r.dueDate!)), new Date(r.reminder!).getHours()]).toEqual(['2026-12-23', 8])
    expect(localDayKey(new Date(next(at(2026, 12, 21), null).dueDate!))).toBe('2026-12-23')
  })

  it('cleans, labels and spaces the days', () => {
    expect(cleanRepeatDays('weekly', [5, 1, 1, 9, 'x', 0])).toEqual([0, 1, 5])
    expect([cleanRepeatDays('daily', [1]), cleanRepeatDays('weekly', []), cleanRepeatDays('weekly', 'no')]).toEqual([undefined, undefined, undefined])
    const label = (repeatDays: number[]) => repeatLabel({ repeatType: 'weekly', repeatInterval: 0, repeatDays })
    expect([label([0, 1, 3]), label([1, 2, 3, 4, 5]), label([0, 1, 2, 3, 4, 5, 6])]).toEqual(['Repeats every Mon, Wed, Sun', 'Repeats every weekday', 'Repeats daily'])
    const step = (repeatDays: number[]) => repeatStepDays({ repeatType: 'weekly', repeatInterval: 0, repeatDays })
    expect([step([1, 3, 5]), step([2]), step([1, 2, 3, 4, 5])]).toEqual([3, 7, 3])
    expect(repeatStepDays({ repeatType: 'weekly', repeatInterval: 0, dueDate: null, reminder: null })).toBe(13)
  })

  it('monthly keeps the day of month, clamped', () => {
    expect(nextRecurrence(done('monthly', at(2026, 12, 10), { dueDate: at(2026, 12, 10) }))!.day).toBe('2027-01-10')
    expect(nextRecurrence(done('monthly', at(2027, 1, 31), { dueDate: at(2027, 1, 31) }))!.day).toBe('2027-02-28')
  })

  it('monthly on the 31st returns to the 31st after a short month', () => {
    let task: Parameters<typeof nextRecurrence>[0] = done('monthly', at(2027, 1, 31), { dueDate: at(2027, 1, 31) })
    const days: string[] = []
    for (let i = 0; i < 4; i++) {
      const r = nextRecurrence(task)!
      days.push(r.day)
      task = { ...task, dueDate: r.dueDate, completedAt: r.dueDate, monthDay: r.monthDay }
    }
    expect(days).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31'])
    // Moved to a day that is no month end: that day counts from now on.
    expect(nextRecurrence({ ...task, dueDate: at(2027, 6, 10), completedAt: at(2027, 6, 10) })).toMatchObject({ day: '2027-07-10', monthDay: 10 })
  })

  it('every X days uses the interval (and treats 0 as 1)', () => {
    expect(nextRecurrence(done('every_x_days', at(2026, 12, 23), { repeatInterval: 3, dueDate: at(2026, 12, 23) }))!.day).toBe('2026-12-26')
    expect(nextRecurrence(done('every_x_days', at(2026, 12, 23), { repeatInterval: 0 }))!.day).toBe('2026-12-24')
  })

  it('moves the reminder by the same days, keeping its time', () => {
    const r = nextRecurrence(done('weekly', at(2026, 12, 23), { dueDate: at(2026, 12, 21), reminder: at(2026, 12, 21, 8, 15) }))!
    const rem = new Date(r.reminder!)
    expect(localDayKey(rem)).toBe('2026-12-28')
    expect([rem.getHours(), rem.getMinutes()]).toEqual([8, 15])
  })

  it('a reminder alone anchors the schedule', () => {
    const r = nextRecurrence(done('daily', at(2026, 12, 23, 20), { reminder: at(2026, 12, 23, 7) }))!
    expect(r.day).toBe('2026-12-24')
    expect(new Date(r.reminder!).getHours()).toBe(7)
  })

  it('is bounded for very old anchors', () => {
    const r = nextRecurrence(done('daily', at(2026, 12, 23), { dueDate: at(2016, 1, 1) }))
    expect(r).not.toBeNull()
  })

  it('step days per type', () => {
    expect(repeatStepDays({ repeatType: 'none', repeatInterval: 0 })).toBe(1)
    expect(repeatStepDays({ repeatType: 'weekly', repeatInterval: 0 })).toBe(7)
    expect(repeatStepDays({ repeatType: 'every_x_days', repeatInterval: 4 })).toBe(4)
  })
})

describe('repeatLabel', () => {
  it('reads like a sentence, never the raw enum', () => {
    expect(repeatLabel({ repeatType: 'none', repeatInterval: 0 })).toBeNull()
    expect(repeatLabel({ repeatType: 'weekly', repeatInterval: 0 })).toBe('Repeats weekly')
    expect(repeatLabel({ repeatType: 'every_x_days', repeatInterval: 3 })).toBe('Repeats every 3 days')
    expect(repeatLabel({ repeatType: 'every_x_days', repeatInterval: 0 })).toBe('Repeats daily')
  })
})
