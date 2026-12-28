/** Preference flags in localStorage (one-release legacy-key migration). */
import { safeStorage } from './storage'
import { formatSkyHours, localHour, parseSkyHours, parseSkyPref, skyPhase, type SkyHours, type SkyPhase, type SkyPref } from '../domain/sky'

export type LightDir = 'left' | 'right'

/** +1 when light comes from the right, -1 from the left. */
export function lightSignFor(dir: LightDir): 1 | -1 {
  return dir === 'right' ? 1 : -1
}

/** Persisted Taskwood view flag (faded bark, fruits carry the tree). */
export const TASKWOOD_KEY = 'task-tree-taskwood'

export function readTaskwoodFlag(): boolean {
  return safeStorage.get(TASKWOOD_KEY) === 'on'
}

/** Persisted light direction for specular highlights (`'left'` default). */
export const LIGHT_KEY = 'task-tree-light'

export function readLightDir(): LightDir {
  return safeStorage.get(LIGHT_KEY) === 'right' ? 'right' : 'left'
}

export interface FlagStorage {
  getItem: (k: string) => string | null
  setItem?: (k: string, v: string) => void
  removeItem?: (k: string) => void
}

/**
 * Read `currentKey`, falling back to `legacyKey`. On a legacy hit through
 * real localStorage, the value is adopted under the new key and the legacy
 * key removed (one-release migration). Custom storages (tests) read the
 * current key only — no migration side effects there.
 */
export function readFlag(currentKey: string, legacyKey: string, storage?: FlagStorage): string | null {
  try {
    const get = storage ? (k: string) => storage.getItem(k) : (k: string) => safeStorage.get(k)
    const cur = get(currentKey)
    if (cur !== null) return cur
    const leg = get(legacyKey)
    if (leg === null) return null
    if (!storage && safeStorage.set(currentKey, leg)) safeStorage.remove(legacyKey)
    return leg
  } catch {
    // a custom storage threw
    return null
  }
}

/** Tree motion switches in Settings (default on; "off" disables). Pre-rebrand keys migrate once. */
export const WIND_FLAG = 'task-tree-wind'
export const PARTICLE_FLAG_KEY = 'task-tree-particles'

export function readWindFlag(storage?: FlagStorage): boolean {
  return readFlag(WIND_FLAG, 'spirit-bonsai-wind', storage) !== 'off'
}

export function readParticlesFlag(storage?: FlagStorage): boolean {
  return readFlag(PARTICLE_FLAG_KEY, 'spirit-bonsai-particles', storage) !== 'off'
}

/** Seasonal weather over the tree (I-G9): auto (hemisphere from the time zone), north, south or off. */
export const WEATHER_KEY = 'task-tree-weather'
export type WeatherPrefValue = 'auto' | 'north' | 'south' | 'off'

export function readWeatherPref(storage?: FlagStorage): WeatherPrefValue {
  const v = storage ? storage.getItem(WEATHER_KEY) : safeStorage.get(WEATHER_KEY)
  return v === 'north' || v === 'south' || v === 'off' ? v : 'auto'
}

/** Sky behind the tree (I-V3): auto (local clock), day or night. */
export const SKY_KEY = 'task-tree-sky'

export function readSkyPref(storage?: FlagStorage): SkyPref {
  return parseSkyPref(storage ? storage.getItem(SKY_KEY) : safeStorage.get(SKY_KEY))
}

/** When the user gets up (sun) and goes to sleep (moon). */
export const SKY_HOURS_KEY = 'task-tree-day-hours'

export const readSkyHours = (): SkyHours => parseSkyHours(safeStorage.get(SKY_HOURS_KEY))
export const writeSkyHours = (hours: SkyHours): void => void safeStorage.set(SKY_HOURS_KEY, formatSkyHours(hours))

/** The sky right now, by the user's settings. */
export const currentSkyPhase = (): SkyPhase => skyPhase(readSkyPref(), localHour(Date.now()), readSkyHours())

/** The board that is open on the Tasks tab ('' = all); the Focus tab begins with it. */
const OPEN_BOARD_KEY = 'task-tree-open-board'
export const readOpenBoard = (): string => safeStorage.get(OPEN_BOARD_KEY) ?? ''
export const writeOpenBoard = (id: string): void => void safeStorage.set(OPEN_BOARD_KEY, id)
