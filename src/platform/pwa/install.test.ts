import { describe, expect, it, vi } from 'vitest'
import { canInstall, installPromptCapture, promptInstall, requestPersistentStorage, subscribeInstall } from './install'

describe('install support', () => {
  it('asks for persistent storage only when not already granted', async () => {
    const persist = vi.fn(() => Promise.resolve(true))
    expect(await requestPersistentStorage({ storage: { persisted: () => Promise.resolve(true), persist } } as unknown as Navigator)).toBe(true)
    expect(persist).not.toHaveBeenCalled()
    expect(await requestPersistentStorage({ storage: { persisted: () => Promise.resolve(false), persist } } as unknown as Navigator)).toBe(true)
    expect(persist).toHaveBeenCalledOnce()
    expect(await requestPersistentStorage({} as Navigator)).toBe(false)
  })

  it('keeps the install prompt, offers it once, and forgets it after install', async () => {
    const win = new EventTarget() as unknown as Window
    installPromptCapture(win)
    const changed = vi.fn()
    subscribeInstall(changed)
    expect(canInstall()).toBe(false)

    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn(() => Promise.resolve()),
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    })
    win.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
    expect(canInstall()).toBe(true)
    expect(await promptInstall()).toBe(true)
    expect(canInstall()).toBe(false)
    expect(await promptInstall()).toBe(false)
    expect(changed).toHaveBeenCalled()
  })
})

import manifestText from '../../../public/manifest.webmanifest?raw'

describe('manifest', () => {
  const m = JSON.parse(manifestText)
  it('focuses the open window, offers shortcuts and opens .json task files', () => {
    expect(m.launch_handler.client_mode[0]).toBe('focus-existing')
    expect(m.shortcuts.map((s: { url: string }) => s.url)).toEqual(['./?tab=tasks&new=1', './?tab=focus', './?tab=tree'])
    expect(m.file_handlers[0].accept['application/json']).toContain('.json')
    expect(m.id).toBe('./')
  })
})
