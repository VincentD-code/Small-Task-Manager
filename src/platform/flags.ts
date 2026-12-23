/**
 * Preference flags in localStorage (one-release legacy-key migration) and
 * the bridge that hands render switches to the engine (applyRenderPrefs).
 */
import { safeStorage } from './storage'
import { parseSkyPref, type SkyPref } from '../domain/sky'
import { LAYER_SOLO_ORDER, lightSignFor, setRenderOptions, type LayerSolo, type LightDir } from '../engine/render/options'

export { LAYER_SOLO_ORDER, lightSignFor, type LayerSolo, type LightDir }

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


/** Foliage layer solo for debugging (GenTree Separated mode as a lens). */
export const LAYER_SOLO_KEY = 'task-tree-layer-solo'

export function readLayerSolo(): LayerSolo {
  const v = safeStorage.get(LAYER_SOLO_KEY)
  return LAYER_SOLO_ORDER.includes(v as LayerSolo) ? (v as LayerSolo) : 'all'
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

/** Dev knobs (default on; "off" disables). Pre-rebrand keys migrate once. */
export const WIND_FLAG = 'task-tree-wind'
export const PARTICLE_FLAG_KEY = 'task-tree-particles'
export const BRANCH_MESH_FLAG = 'task-tree-branch-mesh'

export function readWindFlag(storage?: FlagStorage): boolean {
  return readFlag(WIND_FLAG, 'spirit-bonsai-wind', storage) !== 'off'
}

export function readParticlesFlag(storage?: FlagStorage): boolean {
  return readFlag(PARTICLE_FLAG_KEY, 'spirit-bonsai-particles', storage) !== 'off'
}

export function readBranchMeshFlag(storage?: FlagStorage): boolean {
  return readFlag(BRANCH_MESH_FLAG, 'spirit-bonsai-branch-mesh', storage) !== 'off'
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

/** Boot (and after a pref changes): push stored render switches into the engine. */
export function applyRenderPrefs(): void {
  setRenderOptions({
    wind: readWindFlag(),
    particles: readParticlesFlag(),
    branchMesh: readBranchMeshFlag(),
    layerSolo: readLayerSolo(),
    lightSign: lightSignFor(readLightDir()),
  })
}
