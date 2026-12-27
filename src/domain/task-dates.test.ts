import { describe, it, expect } from 'vitest'
import { dateGroup, dueLabel, estimateLabel, isOverdue, pendingReminders, reminderKey, sortByDue, sortByManual, REMINDER_STALE_MS } from './task-dates'

/** ISO of local midnight ± days — timezone-safe due-date fixtures. */
function isoLocalMidnight(offsetDays: number): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString()
}

const NOW = new Date('2026-10-04T12:00:00Z').getTime()

function task(over: object) {
  return {
    id: 't',
    name: 'T',
    description: '',
    category: '',
    difficulty: 5 as const,
    estimatedTime: 30,
    dueDate: null,
    reminder: null,
    repeatType: 'none' as const,
    repeatInterval: 0,
    subtasks: [],
    isCompleted: false,
    completedAt: null,
    streakCount: 0,
    lastStreakDay: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    order: 0,
    ...over,
  }
}

describe('isOverdue / dueLabel', () => {
  it('flags past-due uncompleted tasks', () => {
    const t = task({ dueDate: '2026-10-01T00:00:00Z' })
    expect(isOverdue(t, NOW)).toBe(true)
    expect(dueLabel(t, NOW)).toBe('Overdue')
  })

  it('labels future dates and ignores completed tasks', () => {
    expect(isOverdue(task({ dueDate: '2026-10-10T00:00:00Z' }), NOW)).toBe(false)
    expect(dueLabel(task({ dueDate: '2026-10-10T00:00:00Z' }), NOW)).toMatch(/Oct/)
    expect(isOverdue(task({ dueDate: '2026-10-01T00:00:00Z', isCompleted: true }), NOW)).toBe(false)
    expect(dueLabel(task({ dueDate: null }), NOW)).toBeNull()
  })

  it('names the year only for dates in another year', () => {
    const thisYear = dueLabel(task({ dueDate: new Date(2026, 11, 21).toISOString() }), new Date(2026, 9, 5).getTime())
    const nextYear = dueLabel(task({ dueDate: new Date(2027, 11, 21).toISOString() }), new Date(2026, 9, 5).getTime())
    expect(thisYear).not.toMatch(/2026/)
    expect(nextYear).toMatch(/2027/)
  })

  it('a task due today (stored as local midnight) is not overdue until tomorrow', () => {
    const today = new Date(2026, 9, 5)
    const dueToday = task({ dueDate: today.toISOString() })
    const evening = new Date(2026, 9, 5, 21, 30).getTime()
    expect(isOverdue(dueToday, evening)).toBe(false)
    expect(dueLabel(dueToday, evening)).toBe('Due today')
    const nextMorning = new Date(2026, 9, 6, 0, 1).getTime()
    expect(isOverdue(dueToday, nextMorning)).toBe(true)
    expect(dueLabel(dueToday, nextMorning)).toBe('Overdue')
  })
})

describe('sortByDue', () => {
  it('orders dated first (soonest first), undated by creation', () => {
    const a = task({ id: 'a', dueDate: '2026-10-10T00:00:00Z', createdAt: '2026-10-03T00:00:00Z' })
    const b = task({ id: 'b', dueDate: '2026-10-02T00:00:00Z', createdAt: '2026-10-03T00:00:00Z' })
    const c = task({ id: 'c', dueDate: null, createdAt: '2026-10-02T00:00:00Z' })
    expect(sortByDue([a, b, c]).map((t) => t.id)).toEqual(['b', 'a', 'c'])
  })
})

describe('sortByManual', () => {
  it('orders by order asc, ties by creation', () => {
    const a = task({ id: 'a', order: 2, createdAt: '2026-10-01T00:00:00Z' })
    const b = task({ id: 'b', order: 0, createdAt: '2026-10-03T00:00:00Z' })
    const c = task({ id: 'c', order: 0, createdAt: '2026-10-02T00:00:00Z' })
    expect(sortByManual([a, b, c]).map((t) => t.id)).toEqual(['c', 'b', 'a'])
  })
})

describe('dateGroup', () => {
  it('buckets by local calendar day: past / today / future / none', () => {
    expect(dateGroup(task({ dueDate: isoLocalMidnight(-1) }))).toBe('overdue')
    expect(dateGroup(task({ dueDate: isoLocalMidnight(-30) }))).toBe('overdue')
    expect(dateGroup(task({ dueDate: isoLocalMidnight(0) }))).toBe('today')
    expect(dateGroup(task({ dueDate: isoLocalMidnight(1) }))).toBe('upcoming')
    expect(dateGroup(task({ dueDate: isoLocalMidnight(30) }))).toBe('upcoming')
    expect(dateGroup(task({ dueDate: null }))).toBe('nodate')
  })

  it('treats invalid dates as undated', () => {
    expect(dateGroup(task({ dueDate: 'not-a-date' }))).toBe('nodate')
  })
})

describe('pendingReminders', () => {
  it('fires due reminders once, skips completed/fired/stale', () => {
    const due = task({ id: 'due', reminder: new Date(NOW - 1000).toISOString() })
    const future = task({ id: 'future', reminder: new Date(NOW + 60000).toISOString() })
    const done = task({ id: 'done', reminder: new Date(NOW - 1000).toISOString(), isCompleted: true })
    const stale = task({ id: 'stale', reminder: new Date(NOW - REMINDER_STALE_MS - 1000).toISOString() })
    const all = [due, future, done, stale]
    expect(pendingReminders(all, NOW, new Set()).map((t) => t.id)).toEqual(['due'])
    expect(pendingReminders(all, NOW, new Set([reminderKey(due)]))).toEqual([])
  })

  it('fires again when the reminder has moved (a repeating task, or an edit)', () => {
    const fired = new Set([reminderKey(task({ id: 'a', reminder: new Date(NOW - 86_400_000).toISOString() }))])
    const today = task({ id: 'a', reminder: new Date(NOW - 1000).toISOString() })
    expect(pendingReminders([today], NOW, fired)).toEqual([today])
  })
})

describe('estimateLabel', () => {
  it('formats minutes and hours, null for nothing', () => {
    expect(estimateLabel(0)).toBeNull()
    expect(estimateLabel(Number.NaN)).toBeNull()
    expect(estimateLabel(45)).toBe('45 min')
    expect(estimateLabel(120)).toBe('2 h')
    expect(estimateLabel(150)).toBe('2 h 30 min')
  })
})
