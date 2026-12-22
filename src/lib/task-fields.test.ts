import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { emptyTaskFields, fieldsToCreateInput, fieldsToUpdateInput, parseDueDate, taskToFields } from './task-fields'

function asTask(input: ReturnType<typeof fieldsToCreateInput>): Task {
  return {
    ...input,
    id: 't1',
    createdAt: '2026-01-01T00:00:00.000Z',
    isCompleted: false,
    completedAt: null,
    streakCount: 0,
    lastStreakDay: null,
    order: 0,
  } as Task
}

// Node re-reads TZ on change; typed locally (no @types/node in the app tsconfig).
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env

// Zones east AND west of UTC: a UTC read-back drifts in both directions.
for (const zone of ['Europe/Berlin', 'Asia/Tokyo', 'America/Los_Angeles']) {
  describe(`task field round-trip in ${zone}`, () => {
    let prevTz: string | undefined
    beforeAll(() => {
      prevTz = env.TZ
      env.TZ = zone
    })
    afterAll(() => {
      if (prevTz === undefined) delete env.TZ
      else env.TZ = prevTz
    })

    it('keeps the due date across repeated edits', () => {
      let task = asTask(fieldsToCreateInput({ ...emptyTaskFields(), name: 'x', dueDate: '2026-12-23' }))
      for (let i = 0; i < 3; i++) {
        const fields = taskToFields(task)
        expect(fields.dueDate).toBe('2026-12-23')
        task = { ...task, ...fieldsToUpdateInput(fields) }
      }
    })

    it('keeps the reminder wall-clock time across edits', () => {
      const task = asTask(fieldsToCreateInput({ ...emptyTaskFields(), name: 'x', reminder: '2026-12-23T08:30' }))
      expect(taskToFields(task).reminder).toBe('2026-12-23T08:30')
    })

    it('parseDueDate returns local midnight', () => {
      const iso = parseDueDate('2027-01-22')!
      const d = new Date(iso)
      expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2027, 0, 22, 0, 0])
      expect(parseDueDate('')).toBeNull()
      expect(parseDueDate('not-a-date')).toBeNull()
    })
  })
}
