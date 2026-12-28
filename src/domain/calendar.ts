/**
 * Calendar view and .ics export (review I-T11). Pure.
 */
import type { Task, TaskFruit } from './types'
import { addDays, addMonths, dayKeyOf, dayKeyToDate, localDayKey } from './dates'
import { repeatStepDays } from './recurrence'
import { isActive } from './task-dates'

/** Day keys of a month grid: whole Monday-first weeks covering the month. */
export function monthGrid(year: number, month0: number): string[][] {
  const first = new Date(year, month0, 1)
  const back = (first.getDay() + 6) % 7 // days since Monday
  let key = addDays(localDayKey(first), -back)
  const lastKey = localDayKey(new Date(year, month0 + 1, 0))
  const weeks: string[][] = []
  while (weeks.length === 0 || key <= lastKey) {
    const week: string[] = []
    for (let i = 0; i < 7; i++) {
      week.push(key)
      key = addDays(key, 1)
    }
    weeks.push(week)
  }
  return weeks
}

export type CalendarSpan = 'month' | 'week' | 'day'

export const isCalendarSpan = (raw: unknown): raw is CalendarSpan => raw === 'month' || raw === 'week' || raw === 'day'

/** The days a span shows around `key`; for a month, its days without the grid's edges. */
export function spanDays(span: CalendarSpan, key: string): string[] {
  if (span === 'day') return [key]
  if (span === 'week') {
    const monday = addDays(key, -((dayKeyToDate(key).getDay() + 6) % 7))
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  }
  const month = key.slice(0, 7)
  return monthGrid(Number(month.slice(0, 4)), Number(month.slice(5)) - 1).flat().filter((d) => d.startsWith(month))
}

/** One month, week or day on (1) or back (-1). */
export function stepSpan(span: CalendarSpan, key: string, by: 1 | -1): string {
  if (span === 'month') return addMonths(key, by)
  return addDays(key, span === 'week' ? 7 * by : by)
}

/** Active tasks by local due day. */
export function tasksByDueDay(tasks: readonly Task[]): Map<string, Task[]> {
  const out = new Map<string, Task[]>()
  for (const t of tasks) {
    if (!isActive(t) || !t.dueDate) continue
    const d = new Date(t.dueDate)
    if (Number.isNaN(d.getTime())) continue
    const key = localDayKey(d)
    const list = out.get(key) ?? []
    list.push(t)
    out.set(key, list)
  }
  return out
}

/** Finished tasks by the local day their fruit grew. */
export function fruitsByDay(fruits: readonly TaskFruit[]): Map<string, TaskFruit[]> {
  const out = new Map<string, TaskFruit[]>()
  for (const f of fruits) {
    const day = dayKeyOf(f.completedAt)
    if (!day) continue
    const list = out.get(day)
    if (list) list.push(f)
    else out.set(day, [f])
  }
  return out
}

// --- iCalendar (RFC 5545) ---------------------------------------------------

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Fold lines longer than 75 octets (continuation lines start with a space). */
function fold(line: string): string {
  const bytes = new TextEncoder()
  if (bytes.encode(line).length <= 75) return line
  const parts: string[] = []
  let cur = ''
  for (const ch of line) {
    if (bytes.encode(cur + ch).length > (parts.length === 0 ? 75 : 74)) {
      parts.push(cur)
      cur = ''
    }
    cur += ch
  }
  parts.push(cur)
  return parts.join('\r\n ')
}

const dateValue = (key: string) => key.replace(/-/g, '')
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Its repeat as an RRULE value, or null. */
export function rrule(t: Task): string | null {
  switch (t.repeatType) {
    case 'daily':
      return 'FREQ=DAILY'
    case 'weekly':
      return t.repeatDays?.length ? `FREQ=WEEKLY;BYDAY=${t.repeatDays.map((d) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',')}` : 'FREQ=WEEKLY'
    case 'monthly':
      return 'FREQ=MONTHLY'
    case 'every_x_days':
      return `FREQ=DAILY;INTERVAL=${repeatStepDays(t)}`
    default:
      return null
  }
}

/**
 * An .ics calendar of the active tasks with a due date: all-day events on
 * the due day, repeats as RRULEs, a reminder as an alarm at its time.
 */
export function buildIcs(tasks: readonly Task[], now: Date = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hourwood//Tasks//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Hourwood']
  for (const t of tasks) {
    if (!isActive(t) || !t.dueDate) continue
    const due = new Date(t.dueDate)
    if (Number.isNaN(due.getTime())) continue
    const day = localDayKey(due)
    lines.push('BEGIN:VEVENT', `UID:${t.id}@task-tree`, `DTSTAMP:${utcStamp(now)}`)
    lines.push(`DTSTART;VALUE=DATE:${dateValue(day)}`, `DTEND;VALUE=DATE:${dateValue(addDays(day, 1))}`)
    lines.push(`SUMMARY:${escapeText(t.name)}`)
    const desc = [t.description, t.category && `Category: ${t.category}`, `Difficulty ${t.difficulty}`].filter(Boolean).join('\n')
    lines.push(`DESCRIPTION:${escapeText(desc)}`)
    if (t.category) lines.push(`CATEGORIES:${escapeText(t.category)}`)
    const rule = rrule(t)
    if (rule) lines.push(`RRULE:${rule}`)
    const reminder = t.reminder ? new Date(t.reminder) : null
    if (reminder && !Number.isNaN(reminder.getTime())) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(t.name)}`, `TRIGGER;VALUE=DATE-TIME:${utcStamp(reminder)}`, 'END:VALARM')
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
