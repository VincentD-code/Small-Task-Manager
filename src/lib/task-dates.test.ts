import { describe, it, expect } from 'vitest'
import { dueLabel, isOverdue, pendingReminders, sortByDue, REMINDER_STALE_MS } from './task-dates'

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
})

describe('sortByDue', () => {
  it('orders dated first (soonest first), undated by creation', () => {
    const a = task({ id: 'a', dueDate: '2026-10-10T00:00:00Z', createdAt: '2026-10-03T00:00:00Z' })
    const b = task({ id: 'b', dueDate: '2026-10-02T00:00:00Z', createdAt: '2026-10-03T00:00:00Z' })
    const c = task({ id: 'c', dueDate: null, createdAt: '2026-10-02T00:00:00Z' })
    expect(sortByDue([a, b, c]).map((t) => t.id)).toEqual(['b', 'a', 'c'])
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
    expect(pendingReminders(all, NOW, new Set(['due']))).toEqual([])
  })
})
