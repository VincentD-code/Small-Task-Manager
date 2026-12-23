/**
 * Seasonal weather (review I-G9): a light, cosmetic layer over the tree
 * that follows the real calendar. Snow in winter, blossom petals in
 * spring, fireflies in summer, falling leaves in autumn. No effect on
 * growth. Pure: month + hemisphere in, deterministic particles out.
 */
export type Season = 'winter' | 'spring' | 'summer' | 'autumn'
export type Hemisphere = 'north' | 'south'
export type WeatherPref = 'auto' | Hemisphere | 'off'

/** Hard cap on weather particles (convention: every derivation is capped). */
export const MAX_WEATHER_PARTICLES = 24

/** Meteorological seasons; the south is six months on. `month` is 0–11. */
export function seasonOf(month: number, hemisphere: Hemisphere): Season {
  const m = (((Math.floor(month) + (hemisphere === 'south' ? 6 : 0)) % 12) + 12) % 12
  if (m === 11 || m <= 1) return 'winter'
  if (m <= 4) return 'spring'
  if (m <= 7) return 'summer'
  return 'autumn'
}

/** Southern-hemisphere time zones (for "auto"); everything else is north. */
const SOUTH = [
  /^Australia\//, /^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Port_Moresby)/, /^Antarctica\//,
  /^America\/(Argentina|Sao_Paulo|Santiago|Montevideo|Asuncion|La_Paz|Lima|Buenos_Aires|Cuiaba|Campo_Grande|Recife|Bahia|Maceio|Fortaleza|Belem)/,
  /^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Lubumbashi|Blantyre|Luanda)/,
  /^Indian\/(Mauritius|Reunion|Antananarivo)/,
]

export function hemisphereFor(pref: WeatherPref, timeZone: string): Hemisphere {
  if (pref === 'north' || pref === 'south') return pref
  return SOUTH.some((re) => re.test(timeZone)) ? 'south' : 'north'
}

export interface WeatherParticle {
  /** Start position, percent of the stage. */
  x: number
  y: number
  size: number
  /** Animation timing, seconds (negative delay = already under way). */
  delay: number
  duration: number
}

const COUNT: Record<Season, number> = { winter: 24, spring: 14, summer: 12, autumn: 14 }

/** Deterministic particles for a season (same every render; capped). */
export function weatherParticles(season: Season, seed = 1): WeatherParticle[] {
  let h = (seed >>> 0) || 1
  const rand = () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return ((h >>> 0) % 10_000) / 10_000
  }
  const n = Math.min(MAX_WEATHER_PARTICLES, COUNT[season])
  return Array.from({ length: n }, () => {
    const duration = season === 'summer' ? 3 + rand() * 4 : 9 + rand() * 9
    return {
      x: Math.round(rand() * 1000) / 10,
      y: season === 'summer' ? 35 + Math.round(rand() * 500) / 10 : Math.round(rand() * 900) / 10,
      size: season === 'winter' ? 3 + rand() * 3 : season === 'summer' ? 3 + rand() * 2 : 3 + rand() * 3,
      delay: -Math.round(rand() * duration * 10) / 10,
      duration: Math.round(duration * 10) / 10,
    }
  })
}
