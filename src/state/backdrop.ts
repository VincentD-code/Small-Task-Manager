/** The living backdrop: on or off, and a nudge when a tree setting changes. */
import { create } from 'zustand'
import { safeStorage } from '../platform/storage'

const BACKDROP_KEY = 'task-tree-backdrop'

export const useBackdrop = create<{ on: boolean; version: number }>()(() => ({
  on: safeStorage.get(BACKDROP_KEY) !== 'off',
  version: 0,
}))

export function setBackdrop(on: boolean): void {
  safeStorage.set(BACKDROP_KEY, on ? 'on' : 'off')
  useBackdrop.setState({ on })
}

/** Redraw it with the settings as they are now. */
export function refreshBackdrop(): void {
  useBackdrop.setState((s) => ({ version: s.version + 1 }))
}
