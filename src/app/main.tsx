import './index.css'
import { loadDurable } from '../platform/durable'
import { idbBackend } from '../platform/idb'
import { DURABLE_KEYS } from '../platform/storage'
import { initTheme } from '../platform/theme'

// The theme is a localStorage pref: apply it before anything renders.
initTheme()

/**
 * Load the stores from IndexedDB into memory first, then start the app
 * (boot.tsx). Without IndexedDB, or if it fails, the app runs on
 * localStorage as before.
 */
async function prepareStorage(): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  let legacy: Storage | null = null
  try {
    legacy = localStorage
  } catch {
    legacy = null
  }
  await loadDurable(idbBackend(), DURABLE_KEYS, legacy)
}

void prepareStorage().finally(() => import('./boot'))
