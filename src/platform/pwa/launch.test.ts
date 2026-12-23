import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  installLaunchHandling,
  readLaunchParams,
  resetLaunchHandling,
  subscribeLaunch,
  takeLaunchFiles,
  takeLaunchTab,
  takeNewTaskIntent,
} from './launch'

afterEach(() => resetLaunchHandling())

function fakeWindow(href: string, launchQueue?: { setConsumer: (c: (p: unknown) => void) => void }) {
  const replaceState = vi.fn()
  return {
    win: { location: new URL(href), history: { state: null, replaceState }, launchQueue } as unknown as Window,
    replaceState,
  }
}

describe('launch handling', () => {
  it('reads only known tabs and the new-task flag', () => {
    expect(readLaunchParams('?tab=tree')).toEqual({ tab: 'tree', newTask: false })
    expect(readLaunchParams('?tab=dev&new=1')).toEqual({ tab: null, newTask: true })
    expect(readLaunchParams('')).toEqual({ tab: null, newTask: false })
  })

  it('turns the page URL into take-once intents and cleans the address bar', () => {
    const { win, replaceState } = fakeWindow('https://x.test/app/?new=1&keep=1')
    installLaunchHandling(win)
    expect(takeLaunchTab()).toBe('tasks') // new task implies the Tasks tab
    expect(takeLaunchTab()).toBeNull()
    expect(takeNewTaskIntent()).toBe(true)
    expect(takeNewTaskIntent()).toBe(false)
    expect(String(replaceState.mock.calls[0][2])).toBe('https://x.test/app/?keep=1')
  })

  it('takes later launches and opened files from launchQueue', async () => {
    let consumer: ((p: unknown) => void) | undefined
    const { win } = fakeWindow('https://x.test/', { setConsumer: (c) => (consumer = c) })
    installLaunchHandling(win)
    const notified = vi.fn()
    subscribeLaunch(notified)
    const file = new File(['{}'], 'plan.json', { type: 'application/json' })
    consumer!({ targetURL: 'https://x.test/?tab=tree', files: [{ getFile: () => Promise.resolve(file) }] })
    await vi.waitFor(() => expect(notified).toHaveBeenCalledTimes(1))
    expect(takeLaunchTab()).toBe('tree')
    expect(takeLaunchFiles()).toEqual([file])
    expect(takeLaunchFiles()).toEqual([])
  })
})
