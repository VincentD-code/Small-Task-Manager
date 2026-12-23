import { readFlag } from './flags'

/** LocalStorage opt-in for production builds (dev builds are always on). */
export const DEV_FLAG_KEY = 'task-tree-dev'
/** Pre-rebrand key; read once as fallback, then migrated away. */
const LEGACY_DEV_FLAG_KEY = 'spirit-bonsai-dev'

export function isDevFlagSet(): boolean {
  try {
    return readFlag(DEV_FLAG_KEY, LEGACY_DEV_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

/** True in dev builds (`npm run dev`) or with the localStorage opt-in flag. */
export function isDevMode(): boolean {
  try {
    if (import.meta.env.DEV) return true
  } catch {
    // non-Vite environment (tests): fall through to the flag
  }
  return isDevFlagSet()
}
