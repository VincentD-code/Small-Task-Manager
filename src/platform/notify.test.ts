import { afterEach, describe, expect, it } from 'vitest'
import { NOTIFY_KEY, notificationsEnabled, reminderText, setNotificationsEnabled, shouldNotify } from './notify'

afterEach(() => localStorage.clear())

describe('reminder notifications (I-P2)', () => {
  it('notifies only when allowed, switched on, and the app is not visible', () => {
    expect(shouldNotify('granted', true, false)).toBe(true)
    expect(shouldNotify('granted', true, true)).toBe(false)
    expect(shouldNotify('granted', false, false)).toBe(false)
    expect(shouldNotify('default', true, false)).toBe(false)
    expect(shouldNotify('denied', true, false)).toBe(false)
    expect(shouldNotify('unsupported', true, false)).toBe(false)
  })

  it('is on by default; off is stored as a pref', () => {
    expect(notificationsEnabled()).toBe(true)
    setNotificationsEnabled(false)
    expect(localStorage.getItem(NOTIFY_KEY)).toBe('off')
    expect(notificationsEnabled()).toBe(false)
    setNotificationsEnabled(true)
    expect(localStorage.getItem(NOTIFY_KEY)).toBeNull()
  })

  it('names one task, or counts several with the first three', () => {
    expect(reminderText(['Call the dentist'])).toEqual({ title: 'Reminder', body: 'Call the dentist' })
    expect(reminderText(['A', 'B'])).toEqual({ title: '2 reminders', body: 'A, B' })
    expect(reminderText(['A', 'B', 'C', 'D', 'E']).body).toBe('A, B, C and 2 more')
  })
})
