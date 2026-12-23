import { exportCustomCanopies, loadCustomCanopies, setBuiltinCanopyOverrides } from '../engine/tree-growth'
import { safeStorage } from './storage'

/** Dev-tab canopy presets (retunes + new species), local only, not backed up. */
export const CUSTOM_CANOPY_KEY = 'task-tree-custom-canopies'

/**
 * Boot: load stored custom rows into the engine. Retunes of built-in
 * species only apply when `devMode` is on, so a Dev-tab experiment can't
 * change how real trees grow (review E7).
 */
export function initCanopyPresets(devMode: boolean): void {
  setBuiltinCanopyOverrides(devMode)
  const raw = safeStorage.get(CUSTOM_CANOPY_KEY)
  if (!raw) return
  try {
    loadCustomCanopies(JSON.parse(raw))
  } catch {
    loadCustomCanopies(null)
  }
}

/** Save the engine's custom rows (call after register/import/reset). */
export function saveCanopyPresets(): void {
  safeStorage.set(CUSTOM_CANOPY_KEY, JSON.stringify(exportCustomCanopies()))
}
