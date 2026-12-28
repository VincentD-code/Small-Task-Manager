/** 24-hour or 12-hour times, for the whole app. 24-hour unless changed. */
import { create } from 'zustand'
import { safeStorage } from '../platform/storage'

const CLOCK_KEY = 'task-tree-clock'

export const useClock = create<{ h24: boolean }>()(() => ({ h24: safeStorage.get(CLOCK_KEY) !== '12' }))

export function setClock24(h24: boolean): void {
  safeStorage.set(CLOCK_KEY, h24 ? '24' : '12')
  useClock.setState({ h24 })
}
