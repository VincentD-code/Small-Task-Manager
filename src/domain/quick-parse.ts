/**
 * Natural-language quick add (review I-T10): "GEE ch. 3 tomorrow 2h d7"
 * → name "GEE ch. 3", due tomorrow, 2 h estimate, difficulty 7, category
 * GEE. Pure; `now` and the known categories are passed in.
 *
 * Recognised anywhere, any case, and removed from the name:
 * - difficulty `d1`…`d10`
 * - estimate `45min`, `2h`, `1.5h`, `1h30`
 * - due `today`, `tomorrow`/`tmrw`, a full weekday (`friday`: the next one,
 *   today included), `in 3 days`, `24.12.`, `24.12.2026`, `2026-12-24`
 *   (a `d.m.` over 60 days back means next year)
 * - repeat `every day/week/month`, `every 3 days`, `every friday` (weekly,
 *   due that day)
 * - board `@uni` (only a board that exists; spaces left out)
 * - category `#GEE`; or, without a tag, a first word that is already a
 *   category (it stays in the name too)
 *
 * Recognised only among the details at the END, because they are also
 * ordinary words ("Read Sun Tzu", "Read the daily news", "Buy 2m cable"):
 * short weekdays (`fri`), `45m`, `daily`, `weekly`, `monthly`.
 *
 * An escape: anything inside "double quotes" is kept as typed.
 */
import type { Difficulty, NewTaskInput, RepeatType } from './types'
import { addDays, dayDiff, isDayKey, localDayKey } from './dates'
import { categoryKey } from './categories'
import { parseDueDate } from './task-fields'
import { boardByTag, type Board } from './board'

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
  /** The board named with `@`, or null. */
  boardId: string | null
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

type Details = Partial<Omit<QuickParse, 'name'>>

/** One piece of the input: plain words, or details it was read as. */
interface Piece {
  text: string
  details: Details | null
  /** Also an ordinary word: counts as a detail only at the end. */
  endOnly?: boolean
}

function readPiece(tokens: readonly string[], i: number, now: Date): { piece: Piece; used: number } {
  const today = localDayKey(now)
  const raw = tokens[i]
  const t = raw.toLowerCase()
  const next = tokens[i + 1]?.toLowerCase() ?? ''
  const inDays = /^\d+$/.test(next) && /^days?$/.test(tokens[i + 2]?.toLowerCase() ?? '')
  const read = (details: Details | null, used = 1, endOnly = false) => ({ piece: { text: tokens.slice(i, i + used).join(' '), details, endOnly }, used })
  const weekdayDue = (word: string) => addDays(today, (weekdayIndex(word) - now.getDay() + 7) % 7)
  let m: RegExpMatchArray | null

  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) return { piece: { text: raw.slice(1, -1), details: null }, used: 1 }
  if ((m = t.match(/^d(10|[1-9])$/))) return read({ difficulty: Number(m[1]) as Difficulty })
  if ((m = t.match(/^(\d+(?:[.,]\d+)?)h(?:(\d{1,2})m?)?$/))) {
    return read({ estimatedTime: Math.round(Number(m[1].replace(',', '.')) * 60) + (m[2] ? Number(m[2]) : 0) })
  }
  if ((m = t.match(/^(\d+)(m|min|mins)$/))) return read({ estimatedTime: Number(m[1]) }, 1, m[2] === 'm')
  if (t === 'today') return read({ dueDay: today })
  if (t === 'tomorrow' || t === 'tmrw') return read({ dueDay: addDays(today, 1) })
  if (weekdayIndex(t) !== -1) return read({ dueDay: weekdayDue(t) }, 1, !t.endsWith('day'))
  if (t === 'in' && inDays) return read({ dueDay: addDays(today, Number(next)) }, 3)
  if ((m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/))) {
    const year = m[3] ? Number(m[3]) : now.getFullYear()
    let day = validDay(year, Number(m[2]), Number(m[1]))
    // "5.1." typed in December means next January; a date only a few
    // weeks back means this year (overdue), not a year from now.
    if (day && !m[3] && dayDiff(day, today) > 60) day = validDay(year + 1, Number(m[2]), Number(m[1]))
    return read(day ? { dueDay: day } : null)
  }
  if (isDayKey(t) && validDay(Number(t.slice(0, 4)), Number(t.slice(5, 7)), Number(t.slice(8, 10)))) return read({ dueDay: t })
  if (t === 'daily' || t === 'weekly' || t === 'monthly') return read({ repeatType: t }, 1, true)
  if (t === 'every') {
    if (inDays) return read({ repeatType: 'every_x_days', repeatInterval: Math.max(1, Number(next)) }, 3)
    if (next === 'day') return read({ repeatType: 'daily' }, 2)
    if (next === 'week') return read({ repeatType: 'weekly' }, 2)
    if (next === 'month') return read({ repeatType: 'monthly' }, 2)
    if (weekdayIndex(next) !== -1) return read({ repeatType: 'weekly', dueDay: weekdayDue(next) }, 2)
  }
  if (raw.length > 1 && raw.startsWith('#')) return read({ category: raw.slice(1) })
  return read(null)
}

function readPieces(input: string, now: Date, boards: readonly Board[] = []): Piece[] {
  // Keep quoted parts whole and untouched.
  const tokens = input.match(/"[^"]*"|\S+/g) ?? []
  const pieces: Piece[] = []
  for (let i = 0; i < tokens.length; ) {
    const board = tokens[i].startsWith('@') ? boardByTag(tokens[i].slice(1), boards) : undefined
    const { piece, used } = board ? { piece: { text: tokens[i], details: { boardId: board.id } }, used: 1 } : readPiece(tokens, i, now)
    pieces.push(piece)
    i += used
  }
  return pieces
}

/**
 * The text with one detail replaced: what a quick button ("Tomorrow", "1 h")
 * types for the user. `word` '' just removes it.
 */
export function withDetail(input: string, key: 'dueDay' | 'estimatedTime' | 'difficulty', word: string, now: Date = new Date()): string {
  const tokens = input.match(/"[^"]*"|\S+/g) ?? []
  const pieces = readPieces(input, now)
  const lastWord = pieces.findLastIndex((p) => p.details === null)
  let at = 0
  const kept = pieces.flatMap((p, i) => {
    const used = p.details ? p.text.split(' ').length : 1
    const typed = tokens.slice(at, at + used)
    at += used
    const read = p.details !== null && (!p.endOnly || i > lastWord)
    // "every friday" also sets the day; it stays.
    return read && key in p.details! && !('repeatType' in p.details!) ? [] : typed
  })
  return [...kept, word].filter(Boolean).join(' ')
}

export function parseQuickAdd(input: string, now: Date = new Date(), knownCategories: readonly string[] = [], boards: readonly Board[] = []): QuickParse {
  const out: QuickParse = { name: '', difficulty: null, estimatedTime: null, dueDay: null, repeatType: 'none', repeatInterval: 0, category: null, boardId: null }
  const pieces = readPieces(input, now, boards)
  // The details at the end start after the last plain word.
  const lastWord = pieces.findLastIndex((p) => p.details === null)
  const kept: string[] = []
  pieces.forEach((p, i) => {
    if (p.details && (!p.endOnly || i > lastWord)) Object.assign(out, p.details)
    else kept.push(p.text)
  })

  out.name = kept.join(' ').trim()
  if (out.category === null && kept.length > 0) {
    const first = categoryKey(kept[0].replace(/[:,]$/, ''))
    const match = knownCategories.find((c) => categoryKey(c) === first)
    if (match) out.category = match
  }
  return out
}

/** The new task a parsed text makes; what was typed wins over the fallbacks. */
export function quickTaskInput(p: QuickParse, difficulty: Difficulty, estimatedTime = 0): NewTaskInput {
  return {
    name: p.name,
    description: '',
    category: p.category ?? '',
    difficulty: p.difficulty ?? difficulty,
    estimatedTime: p.estimatedTime ?? estimatedTime,
    dueDate: p.dueDay ? parseDueDate(p.dueDay) : null,
    reminder: null,
    repeatType: p.repeatType,
    repeatInterval: p.repeatInterval,
    subtasks: [],
    ...(p.boardId ? { boardId: p.boardId } : {}),
  }
}
