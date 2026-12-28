/**
 * Day/night sky behind the tree (review I-V3). Pure: which phase to show
 * and its backdrop. Auto follows the local clock; Day and Night pin it
 * (the user asked for a manual choice, Settings → Tree).
 */

export type SkyPref = 'auto' | 'day' | 'night'
export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night'

/** The user's day, in minutes after midnight: up with the sun, asleep with the moon. May run past midnight. */
export interface SkyHours {
  sun: number
  moon: number
}

export const DEFAULT_SKY_HOURS: SkyHours = { sun: 450, moon: 1230 }
const DAY_MINUTES = 1440
/** Day and night each last at least this long. */
const MIN_PART = 60
/** Dawn and dusk, shorter when the day or the night is. */
const TWILIGHT = 120

const wrap = (minutes: number) => ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
const dayLength = (h: SkyHours) => wrap(h.moon - h.sun)
const twilight = (h: SkyHours) => Math.min(TWILIGHT, dayLength(h) / 3, (DAY_MINUTES - dayLength(h)) / 3)

export function isSkyHours(h: SkyHours): boolean {
  const ok = (m: number) => Number.isInteger(m) && m >= 0 && m < DAY_MINUTES
  return ok(h.sun) && ok(h.moon) && dayLength(h) >= MIN_PART && DAY_MINUTES - dayLength(h) >= MIN_PART
}

/** Saved as "450-1230"; anything else is the default. */
export function parseSkyHours(raw: string | null): SkyHours {
  const m = /^(\d{1,4})-(\d{1,4})$/.exec(raw ?? '')
  const hours = m ? { sun: Number(m[1]), moon: Number(m[2]) } : DEFAULT_SKY_HOURS
  return isSkyHours(hours) ? hours : DEFAULT_SKY_HOURS
}

export const formatSkyHours = (h: SkyHours) => `${h.sun}-${h.moon}`

/** Dawn comes before the sun, dusk before the moon. */
export function skyPhase(pref: SkyPref, hour: number, hours: SkyHours = DEFAULT_SKY_HOURS): SkyPhase {
  if (pref === 'day') return 'day'
  if (pref === 'night') return 'night'
  const since = wrap((Number.isFinite(hour) ? hour * 60 : hours.sun) - hours.sun)
  if (since < dayLength(hours) - twilight(hours)) return 'day'
  if (since < dayLength(hours)) return 'dusk'
  return since < DAY_MINUTES - twilight(hours) ? 'night' : 'dawn'
}

export type SkyTint = 'night' | 'warm' | 'clear'

/** Colour stops over one day for the calendar, in minutes and in order. The first and last lie outside it, so the day wraps. */
export function skyStops(h: SkyHours): { at: number; tint: SkyTint }[] {
  const t = twilight(h)
  const stops = (
    [
      [h.sun - t * 1.25, 'night'],
      [h.sun - t / 2, 'warm'],
      [h.sun + t / 4, 'clear'],
      [h.moon - t * 1.25, 'clear'],
      [h.moon - t / 2, 'warm'],
      [h.moon + t / 4, 'night'],
    ] as const
  )
    .map(([at, tint]) => ({ at: wrap(at), tint: tint as SkyTint }))
    .sort((a, b) => a.at - b.at)
  const [first, last] = [stops[0], stops[stops.length - 1]]
  return [{ ...last, at: last.at - DAY_MINUTES }, ...stops, { ...first, at: first.at + DAY_MINUTES }]
}

/** Local hour of a timestamp, with minutes as a fraction. */
export function localHour(at: number): number {
  const d = new Date(at)
  return d.getHours() + d.getMinutes() / 60
}

/**
 * CSS backdrop per phase. Night keeps the stage's long-standing near-black
 * (the engine's colours were tuned on it); day is a soft, mid-light blue so
 * leaves and fruits keep their contrast.
 */
export const SKY_BACKGROUND: Record<SkyPhase, string> = {
  night: 'linear-gradient(180deg, #06070d 0%, #0c0a09 70%)',
  dawn: 'linear-gradient(180deg, #2a2a55 0%, #8a5a7c 55%, #e59a6a 100%)',
  day: 'linear-gradient(180deg, #6fa6d6 0%, #a9cde6 65%, #d3e4cf 100%)',
  dusk: 'linear-gradient(180deg, #1d1b45 0%, #5d3a6a 55%, #c8714a 100%)',
}

/** Light backdrop: white overlays (snow, birds) need a darker tint. */
export function isBrightSky(phase: SkyPhase): boolean {
  return phase === 'day'
}

export function parseSkyPref(raw: string | null): SkyPref {
  return raw === 'day' || raw === 'night' ? raw : 'auto'
}
