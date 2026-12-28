import { describe, expect, it } from 'vitest'
import { sanitizeTask } from '../state/taskStore'
import { buildIcs, tasksByDueDay } from './calendar'
import { eventsForTasks } from './google-calendar'
import { growthOfStep, growthPerStep, stepGrowth } from './growth'
import { planOf, rescheduleOverdue } from './plan'
import { newRound, nextRecurrence } from './recurrence'
import { dateGroup, sortByDue } from './task-dates'
import { parseDueDate } from './task-fields'

const now = new Date(2026, 11, 28, 12).getTime()
const day = (d: string) => parseDueDate(d)
const task = (over: object) => sanitizeTask({ id: 't', name: 'Essay', difficulty: 7, estimatedTime: 240, createdAt: '2026-12-01', ...over })
const steps = [
  { id: 'a', name: 'Outline', dueDay: '2026-12-28', estimatedTime: 30, difficulty: 2 },
  { id: 'b', name: 'Draft', dueDay: '2026-12-30', estimatedTime: 120 },
  { id: 'c', name: 'Check' },
]

describe('steps with their own details', () => {
  it('drops details that do not hold up', () => {
    expect(task({ subtasks: [{ id: 'a', name: 'x', difficulty: 99, estimatedTime: -1, dueDay: 'soon' }, { id: 'b', name: 'y', difficulty: 'hard' }] }).subtasks).toEqual([
      { id: 'a', name: 'x', isCompleted: false, difficulty: 10 },
      { id: 'b', name: 'y', isCompleted: false },
    ])
  })

  it('harder and longer steps give more, and together exactly the worth of the task', () => {
    const t = task({ subtasks: steps })
    expect(growthPerStep(t)).toBeNull()
    expect(growthOfStep(t, t.subtasks[1])).toBeGreaterThan(growthOfStep(t, t.subtasks[0]))
    expect(stepGrowth({ ...t, subtasks: t.subtasks.map((s) => ({ ...s, isCompleted: true })) })).toBe(14)
  })

  it('a step due sooner brings its task forward, until it is ticked', () => {
    const t = task({ dueDate: day('2027-01-10'), subtasks: steps })
    const other = task({ id: 'o', dueDate: day('2026-12-29') })
    expect(sortByDue([other, t]).map((x) => x.id)).toEqual(['t', 'o'])
    expect(dateGroup(t, now)).toBe('today')
    expect(dateGroup({ ...t, subtasks: t.subtasks.map((s) => ({ ...s, isCompleted: true })) }, now)).toBe('upcoming')
  })

  it('the plan counts each step on its day and the task once', () => {
    const plan = planOf([task({ dueDate: day('2026-12-31'), subtasks: steps })], now)
    expect(plan.today).toEqual({ tasks: 1, minutes: 30, unestimated: 0 })
    expect(plan.week).toEqual({ tasks: 1, minutes: 240, unestimated: 0 })
  })

  it('moves only what is overdue', () => {
    const t = task({ dueDate: day('2026-12-31'), subtasks: [{ ...steps[0], dueDay: '2026-12-20' }, steps[1]] })
    expect(planOf([t], now).overdue).toBe(1)
    const [moved] = rescheduleOverdue([t], '2026-12-28', now)
    expect(moved.dueDate).toBe(t.dueDate)
    expect(moved.subtasks!.map((s) => s.dueDay)).toEqual(['2026-12-28', '2026-12-30'])
  })

  it('are in the calendar, the .ics file and Google Calendar', () => {
    const t = task({ dueDate: day('2026-12-31'), repeatType: 'weekly', reminder: day('2026-12-31'), subtasks: steps })
    expect(tasksByDueDay([t]).get('2026-12-30')!.map((i) => i.name)).toEqual(['Draft (Essay)'])
    const ics = buildIcs([t])
    expect([ics.split('BEGIN:VEVENT').length - 1, ics.split('RRULE').length - 1, ics.split('VALARM').length - 1]).toEqual([3, 1, 2])
    expect(new Set(eventsForTasks([t]).map((e) => e.id)).size).toBe(3)
  })

  it('come back with the next round, as many days later as the task', () => {
    const done = task({ dueDate: day('2026-12-28'), repeatType: 'weekly', isCompleted: true, completedAt: new Date(2026, 11, 28, 15).toISOString(), subtasks: steps })
    expect(newRound(done, nextRecurrence(done)).subtasks.map((s) => s.dueDay)).toEqual(['2027-01-04', '2027-01-06', undefined])
    const once = { ...done, repeatType: 'none' as const }
    expect(newRound(once, null).subtasks[0]).toEqual({ id: 'a', name: 'Outline', isCompleted: false, estimatedTime: 30, difficulty: 2 })
  })
})
