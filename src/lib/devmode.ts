/** LocalStorage opt-in for production builds (dev builds are always on). */
export const DEV_FLAG_KEY = 'spirit-bonsai-dev'

export function isDevFlagSet(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DEV_FLAG_KEY) === '1'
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
