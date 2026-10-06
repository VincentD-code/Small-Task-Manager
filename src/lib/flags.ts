/** Shared localStorage flag helpers with one-release legacy-key migration. */

/** Persisted Taskwood view flag (faded bark, fruits carry the tree). */
export const TASKWOOD_KEY = 'task-tree-taskwood'

export function readTaskwoodFlag(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(TASKWOOD_KEY) === 'on'
  } catch {
    return false
  }
}

/** Persisted light direction for specular highlights (`'left'` default). */
export const LIGHT_KEY = 'task-tree-light'

export type LightDir = 'left' | 'right'

export function readLightDir(): LightDir {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(LIGHT_KEY) === 'right'
      ? 'right'
      : 'left'
  } catch {
    return 'left'
  }
}

/** +1 when light comes from the right, -1 from the left. Pure for testing. */
export function lightSignFor(dir: LightDir): 1 | -1 {
  return dir === 'right' ? 1 : -1
}

/** Foliage layer solo for debugging (GenTree Separated mode as a lens). */
export const LAYER_SOLO_KEY = 'task-tree-layer-solo'

export type LayerSolo = 'all' | 'blobs' | 'back' | 'front' | 'vines' | 'strands' | 'adornments' | 'fruits'

/** Cycle order for the DevPanel solo button (exported so UI and reader share one list). */
export const LAYER_SOLO_ORDER: LayerSolo[] = ['all', 'blobs', 'back', 'front', 'vines', 'strands', 'adornments', 'fruits']

const LAYER_SOLOS: LayerSolo[] = LAYER_SOLO_ORDER

export function readLayerSolo(): LayerSolo {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(LAYER_SOLO_KEY) : null
    return LAYER_SOLOS.includes(v as LayerSolo) ? (v as LayerSolo) : 'all'
  } catch {
    return 'all'
  }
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
    const get = storage
      ? (k: string) => storage.getItem(k)
      : (k: string) => (typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null)
    const cur = get(currentKey)
    if (cur !== null) return cur
    const leg = get(legacyKey)
    if (leg === null) return null
    if (!storage && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(currentKey, leg)
        localStorage.removeItem(legacyKey)
      } catch {
        // migration best-effort; the read still succeeds
      }
    }
    return leg
  } catch {
    return null
  }
}
