/**
 * Day/night sky behind the tree (review I-V3). Pure: which phase to show
 * and its backdrop. Auto follows the local clock; Day and Night pin it
 * (the user asked for a manual choice, Settings → Tree).
 */

export type SkyPref = 'auto' | 'day' | 'night'
export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night'

/** Local hours (fractional) where each phase starts in Auto. */
export const DAWN = 5.5
export const DAY = 7.5
export const DUSK = 18.5
export const NIGHT = 20.5

export function skyPhase(pref: SkyPref, hour: number): SkyPhase {
  if (pref === 'day') return 'day'
  if (pref === 'night') return 'night'
  const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12
  if (h >= DAWN && h < DAY) return 'dawn'
  if (h >= DAY && h < DUSK) return 'day'
  if (h >= DUSK && h < NIGHT) return 'dusk'
  return 'night'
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
