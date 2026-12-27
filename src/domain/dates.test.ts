import { describe, expect, it } from 'vitest'
import { addDays, addMonths, dayDiff, dayKeyOf, dayKeyToDate, isDayKey, localDayKey } from './dates'

describe('dates (local calendar days)', () => {
  it('builds zero-padded local keys that sort as strings', () => {
    expect(localDayKey(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
    expect(localDayKey(new Date(2026, 11, 23, 23, 59))).toBe('2026-12-23')
    const keys = [new Date(2026, 0, 10), new Date(2026, 0, 5)].map(localDayKey)
    expect(keys.toSorted()).toEqual(['2026-01-05', '2026-01-10'])
  })

  it('reads ISO strings in local time, null when invalid', () => {
    // 00:30 local is still "today" locally, whatever UTC says.
    expect(dayKeyOf(new Date(2026, 11, 24, 0, 30).toISOString())).toBe('2026-12-24')
    expect(dayKeyOf(new Date(2026, 11, 23, 23, 30).toISOString())).toBe('2026-12-23')
    expect(dayKeyOf(null)).toBeNull()
    expect(dayKeyOf('nope')).toBeNull()
  })

  it('validates keys', () => {
    expect(isDayKey('2026-12-23')).toBe(true)
    expect(isDayKey('2026-1-3')).toBe(false)
    expect(isDayKey(20261223)).toBe(false)
  })

  it('round-trips a key through local midnight', () => {
    const d = dayKeyToDate('2026-03-29')
    expect(d.getHours()).toBe(0)
    expect(localDayKey(d)).toBe('2026-03-29')
  })

  it('counts and adds days across DST changes', () => {
    expect(dayDiff('2026-03-28', '2026-03-30')).toBe(2)
    expect(dayDiff('2026-10-26', '2026-10-24')).toBe(-2)
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('adds months, clamping to the last day', () => {
    expect(addMonths('2026-01-15', 1)).toBe('2026-02-15')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31')
    expect(addMonths('2026-12-10', 1)).toBe('2027-01-10')
  })
})
