import { afterEach, describe, expect, it } from 'vitest'
import { applyTheme, initTheme, readThemePref, resolveTheme, setThemePref, THEME_KEY } from './theme'

afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('theme', () => {
  it('system follows the OS; explicit choices win', () => {
    expect(resolveTheme('system', true)).toBe('light')
    expect(resolveTheme('system', false)).toBe('dark')
    expect(resolveTheme('dark', true)).toBe('dark')
    expect(resolveTheme('light', false)).toBe('light')
  })

  it('reads only known values (anything else is system)', () => {
    expect(readThemePref()).toBe('system')
    localStorage.setItem(THEME_KEY, 'light')
    expect(readThemePref()).toBe('light')
    localStorage.setItem(THEME_KEY, 'neon')
    expect(readThemePref()).toBe('system')
  })

  it('applies to <html> and the theme-color meta', () => {
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.append(meta)
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(meta.content).toBe('#fafaf9')
    meta.remove()
  })

  it('setThemePref stores the choice (system = no key) and applies it', () => {
    setThemePref('light')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    setThemePref('system')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
    initTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
