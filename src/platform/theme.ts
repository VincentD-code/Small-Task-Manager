import { safeStorage } from './storage'

export const THEME_KEY = 'task-tree-theme'
export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

/** Browser chrome colour per theme (stone-50 / stone-950). */
const THEME_COLOR: Record<Theme, string> = { light: '#fafaf9', dark: '#0c0a09' }

export function readThemePref(): ThemePref {
  const v = safeStorage.get(THEME_KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

const systemQuery = (): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: light)')
    : null

/** Which theme a preference means right now. */
export function resolveTheme(pref: ThemePref, systemLight = systemQuery()?.matches ?? false): Theme {
  if (pref === 'system') return systemLight ? 'light' : 'dark'
  return pref
}

/** Put the theme on <html> and the browser chrome. */
export function applyTheme(theme: Theme, doc: Document = document): void {
  doc.documentElement.dataset.theme = theme
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

let stopFollowing: (() => void) | null = null

/**
 * Apply the stored preference; with "system", keep following the OS
 * setting until the preference changes.
 */
export function initTheme(pref: ThemePref = readThemePref()): void {
  stopFollowing?.()
  stopFollowing = null
  applyTheme(resolveTheme(pref))
  const q = systemQuery()
  if (pref !== 'system' || !q) return
  const follow = () => applyTheme(resolveTheme('system', q.matches))
  q.addEventListener('change', follow)
  stopFollowing = () => q.removeEventListener('change', follow)
}

export function setThemePref(pref: ThemePref): void {
  if (pref === 'system') safeStorage.remove(THEME_KEY)
  else safeStorage.set(THEME_KEY, pref)
  initTheme(pref)
}
