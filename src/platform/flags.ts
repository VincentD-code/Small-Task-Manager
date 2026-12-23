/** Shared localStorage flag helpers with one-release legacy-key migration. */
import { safeStorage } from './storage'

/** Persisted Taskwood view flag (faded bark, fruits carry the tree). */
export const TASKWOOD_KEY = 'task-tree-taskwood'

export function readTaskwoodFlag(): boolean {
  return safeStorage.get(TASKWOOD_KEY) === 'on'
}

/** Persisted light direction for specular highlights (`'left'` default). */
export const LIGHT_KEY = 'task-tree-light'

export type LightDir = 'left' | 'right'

export function readLightDir(): LightDir {
  return safeStorage.get(LIGHT_KEY) === 'right' ? 'right' : 'left'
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
