/**
 * Natural-language quick add (review I-T10): "Do the laundry tomorrow 1h d3"
 * → name "GEE ch. 3", due tomorrow, 2 h estimate, difficulty 7, category
 * GEE. Pure; `now` and the known categories are passed in.
 *
 * Recognised words (anywhere, any case), removed from the name:
 * - difficulty `d1`…`d10`
 * - estimate `45m`, `45min`, `2h`, `1.5h`, `1h30`
 * - due `today`, `tomorrow`/`tmrw`, a weekday (`fri`, `friday`: the next one,
 *   today included), `in 3 days`, `24.12.`, `24.12.2026`, `2026-12-24`
 *   (a `d.m.` over 60 days back means next year)
 * - repeat `daily`, `weekly`, `monthly`, `every 3 days`
 * - category `#GEE`; or, without a tag, a first word that is already a
 *   category (it stays in the name too)
 * An escape: anything inside "double quotes" is kept as typed.
 */
import type { Difficulty, RepeatType } from './types'
import { addDays, dayDiff, isDayKey, localDayKey } from './dates'
import { categoryKey } from './categories'

export interface QuickParse {
  name: string
  difficulty: Difficulty | null
  /** Minutes; null = not given. */
  estimatedTime: number | null
  /** Local day key. */
  dueDay: string | null
  repeatType: RepeatType
  repeatInterval: number
  category: string | null
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

function weekdayIndex(word: string): number {
  const w = word.toLowerCase()
  if (w.length < 3) return -1
  return WEEKDAYS.findIndex((d) => w.startsWith(d) && 'sunday monday tuesday wednesday thursday friday saturday'.includes(w))
}

function validDay(y: number, m: number, d: number): string | null {
  const date = new Date(y, m - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null
  return localDayKey(date)
}

export function parseQuickAdd(input: string, now: Date = new Date(), knownCategories: readonly string[] = []): QuickParse {
  const out: QuickParse = { name: '', difficulty: null, estimatedTime: null, dueDay: null, repeatType: 'none', repeatInterval: 0, category: null }
  const today = localDayKey(now)
  // Keep quoted parts whole and untouched.
  const tokens = input.match(/"[^"]*"|\S+/g) ?? []
  const kept: string[] = []

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i]
    const t = raw.toLowerCase()
    const next = tokens[i + 1]?.toLowerCase()
    let m: RegExpMatchArray | null

    if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
      kept.push(raw.slice(1, -1))
    } else if ((m = t.match(/^d(10|[1-9])$/))) {
      out.difficulty = Number(m[1]) as Difficulty
    } else if ((m = t.match(/^(\d+(?:[.,]\d+)?)h(?:(\d{1,2})m?)?$/))) {
      out.estimatedTime = Math.round(Number(m[1].replace(',', '.')) * 60) + (m[2] ? Number(m[2]) : 0)
    } else if ((m = t.match(/^(\d+)(?:m|min|mins)$/))) {
      out.estimatedTime = Number(m[1])
    } else if (t === 'today') {
      out.dueDay = today
    } else if (t === 'tomorrow' || t === 'tmrw') {
      out.dueDay = addDays(today, 1)
    } else if (weekdayIndex(t) !== -1) {
      out.dueDay = addDays(today, (weekdayIndex(t) - now.getDay() + 7) % 7)
    } else if (t === 'in' && next && /^\d+$/.test(next) && /^days?$/.test(tokens[i + 2]?.toLowerCase() ?? '')) {
      out.dueDay = addDays(today, Number(next))
      i += 2
    } else if ((m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/))) {
      const year = m[3] ? Number(m[3]) : now.getFullYear()
      let day = validDay(year, Number(m[2]), Number(m[1]))
      // "5.1." typed in December means next January; a date only a few
      // weeks back means this year (overdue), not a year from now.
      if (day && !m[3] && dayDiff(day, today) > 60) day = validDay(year + 1, Number(m[2]), Number(m[1]))
      if (day) out.dueDay = day
      else kept.push(raw)
    } else if (isDayKey(t) && validDay(Number(t.slice(0, 4)), Number(t.slice(5, 7)), Number(t.slice(8, 10)))) {
      out.dueDay = t
    } else if (t === 'daily' || t === 'weekly' || t === 'monthly') {
      out.repeatType = t
    } else if (t === 'every' && next && /^\d+$/.test(next) && /^days?$/.test(tokens[i + 2]?.toLowerCase() ?? '')) {
      out.repeatType = 'every_x_days'
      out.repeatInterval = Math.max(1, Number(next))
      i += 2
    } else if (raw.length > 1 && raw.startsWith('#')) {
      out.category = raw.slice(1)
    } else {
      kept.push(raw)
    }
  }

  out.name = kept.join(' ').trim()
  if (out.category === null && kept.length > 0) {
    const first = categoryKey(kept[0].replace(/[:,]$/, ''))
    const match = knownCategories.find((c) => categoryKey(c) === first)
    if (match) out.category = match
  }
  return out
}
