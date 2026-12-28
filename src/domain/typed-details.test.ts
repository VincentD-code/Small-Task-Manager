import { describe, expect, it } from 'vitest'
import { localDayKey } from './dates'
import { emptyTaskFields, taskToFields } from './task-fields'
import { finishFields, renameChanges, renamedStep, stepFromText, stepsFromText } from './typed-details'

// A Monday.
const now = new Date(2026, 11, 28, 12)
const context = { now, categories: ['Uni'], boards: [{ id: 'b', name: 'Exams' }] }

describe('details typed into a step', () => {
  it('reads day, time and difficulty, and nothing a step cannot have', () => {
    expect(stepFromText('First draft friday 2h d6', now)).toEqual({ name: 'First draft', dueDay: '2027-01-01', estimatedTime: 120, difficulty: 6 })
    expect(stepFromText('Water #1 every friday 5min', now)).toEqual({ name: 'Water #1 every friday', estimatedTime: 5 })
    expect(stepFromText('"Friday notes" d2', now)).toEqual({ name: 'Friday notes', difficulty: 2 })
    expect(stepFromText('tomorrow 1h', now)).toBeNull()
  })

  it('takes a pasted list, a step per line', () => {
    expect(stepsFromText('- Outline 30min\n\n2. Draft d5', now)).toMatchObject([{ name: 'Outline', estimatedTime: 30, isCompleted: false }, { name: 'Draft', difficulty: 5 }])
  })

  it('renaming adds what is typed, keeps the rest, and leaves a name with such words alone', () => {
    const step = { name: 'Draft', estimatedTime: 60 }
    expect(renamedStep(step, 'Draft', 'Draft two tomorrow', now)).toEqual({ name: 'Draft two', estimatedTime: 60, dueDay: '2026-12-29' })
    expect(renamedStep({ name: '' }, 'Friday notes', 'Friday notes 2', now)).toEqual({ name: 'Friday notes 2' })
  })
})

describe('details typed into a task name', () => {
  it('renaming reads them; words that were part of the name stay', () => {
    const changes = renameChanges('Essay', 'Essay two tomorrow 2h d7 #Uni @exams', context)
    expect(changes).toMatchObject({ name: 'Essay two', estimatedTime: 120, difficulty: 7, category: 'Uni', boardId: 'b' })
    expect(localDayKey(new Date(changes.dueDate!))).toBe('2026-12-29')
    expect(renameChanges('Friday review', 'Friday review, long', context)).toEqual({ name: 'Friday review, long' })
    expect(renameChanges('Essay', 'Uni essay', context)).toEqual({ name: 'Uni essay' })
    expect([renameChanges('Essay', 'Essay', context), renameChanges('Essay', '  ', context)]).toEqual([{}, {}])
    expect(renameChanges('Essay', 'tomorrow', context).name).toBeUndefined()
  })

  it('the full form does the same, and keeps a step that was typed but not added', () => {
    const v = finishFields({ ...emptyTaskFields(), name: 'Essay friday d6', stepDraft: 'Outline 45min' }, '', context)
    expect(v).toMatchObject({ name: 'Essay', dueDate: '2027-01-01', difficulty: 6, estimatedTime: 45, stepDraft: '' })
    expect(v.subtasks).toMatchObject([{ name: 'Outline', estimatedTime: 45 }])
    const input = { name: 'Gym', description: '', category: '', difficulty: 3 as const, estimatedTime: 60, dueDate: null, reminder: null, repeatType: 'none' as const, repeatInterval: 0, subtasks: [] }
    expect(finishFields({ ...taskToFields(input), name: 'Gym every mon and wed' }, 'Gym', context)).toMatchObject({ name: 'Gym', repeatType: 'weekly', repeatDays: [1, 3], estimatedTime: 60 })
  })
})
