import { describe, expect, it } from 'vitest'
import { planOf, plannedLabel, rescheduleOverdue } from './plan'
import { sanitizeTask } from '../state/taskStore'
import type { Task } from './types'

const now = new Date(2026, 11, 23, 15).getTime()
const day = (d: number) => new Date(2026, 11, d).toISOString()
const task = (over: Partial<Task>): Task => sanitizeTask({ id: over.name ?? 'x', name: 'x', difficulty: 3, ...over })

describe('plan', () => {
  const tasks = [
    task({ name: 'late', dueDate: day(20), estimatedTime: 90 }),
    task({ name: 'today', dueDate: day(23), estimatedTime: 120 }),
    task({ name: 'today-no-est', dueDate: day(23), estimatedTime: 0 }),
    task({ name: 'friday', dueDate: day(26), estimatedTime: 60 }),
    task({ name: 'next week', dueDate: day(30), estimatedTime: 600 }),
    task({ name: 'undated', estimatedTime: 30 }),
    task({ name: 'done', dueDate: day(23), estimatedTime: 999, isCompleted: true }),
  ]

  it('totals today and the next 7 days, overdue included', () => {
    const p = planOf(tasks, now)
    expect(p.today).toEqual({ tasks: 3, minutes: 210, unestimated: 1 })
    expect(p.week).toEqual({ tasks: 4, minutes: 270, unestimated: 1 })
    expect(p.overdue).toBe(1)
    expect(plannedLabel(p.today)).toBe('3 h 30 min planned')
    expect(plannedLabel({ tasks: 1, minutes: 0, unestimated: 1 })).toBe('no estimates')
  })

  it('moves overdue tasks to a day, shifting reminders by the same days', () => {
    const late = task({ name: 'late', dueDate: day(20), reminder: new Date(2026, 11, 20, 8, 30).toISOString() })
    const [moved, ...rest] = rescheduleOverdue([late, ...tasks.slice(1)], '2026-12-24', now)
    expect(rest).toEqual([])
    expect(moved.dueDate).toBe(day(24))
    const r = new Date(moved.reminder!)
    expect([r.getDate(), r.getHours(), r.getMinutes()]).toEqual([24, 8, 30])
  })
})
