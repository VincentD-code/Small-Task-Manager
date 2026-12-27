/**
 * Calendar-day helpers. The whole app thinks in LOCAL days: a "day" starts
 * at local midnight. Day keys are "YYYY-MM-DD" (zero-padded, so they sort
 * as strings). This is the only place that builds them.
 */

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Local day key of a Date or epoch ms. */
export function localDayKey(at: Date | number): string {
  const d = typeof at === 'number' ? new Date(at) : at
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Local day key of an ISO string, or null when missing/invalid. */
export function dayKeyOf(iso: string | null | undefined): string | null {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? localDayKey(t) : null
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** True for a well-formed "YYYY-MM-DD" key. */
export function isDayKey(raw: unknown): raw is string {
  return typeof raw === 'string' && DAY_KEY.test(raw)
}

/** Local midnight of a day key, as a Date (DST-safe: built from parts). */
export function dayKeyToDate(key: string): Date {
  const m = DAY_KEY.exec(key)
  if (!m) return new Date(NaN)
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** Whole calendar days from one key to another (negative when earlier). */
export function dayDiff(fromKey: string, toKey: string): number {
  // Keys are calendar dates, so compare them as UTC dates: no DST hours.
  const a = Date.parse(`${fromKey}T00:00:00Z`)
  const b = Date.parse(`${toKey}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000)
}

/** Key `n` days after `key` (n may be negative). */
export function addDays(key: string, n: number): string {
  const d = dayKeyToDate(key)
  d.setDate(d.getDate() + n)
  return localDayKey(d)
}

/**
 * Key `n` months after `key`, keeping the day of month when it exists and
 * clamping to the month's last day otherwise (Jan 31 + 1 → Feb 28/29).
 * `day` asks for another day of the month than the key's own.
 */
export function addMonths(key: string, n: number, day = dayKeyToDate(key).getDate()): string {
  const d = dayKeyToDate(key)
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1)
  target.setDate(Math.min(day, lastDayOfMonth(target)))
  return localDayKey(target)
}

function lastDayOfMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

/** True when the key is the last day of its month. */
export function isMonthEnd(key: string): boolean {
  const d = dayKeyToDate(key)
  return d.getDate() === lastDayOfMonth(d)
}

/** Milliseconds from `nowMs` to the next local midnight (≥ 1). */
export function msUntilNextLocalMidnight(nowMs: number): number {
  const d = new Date(nowMs)
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  return Math.max(1, next.getTime() - nowMs)
}
