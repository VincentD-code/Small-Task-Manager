import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { durableGet, flushDurable, isDurable, loadDurable, memoryBackend, resetDurable, type DurableBackend } from './durable'
import { safeStorage } from './storage'
import { on } from './events'
import { useTaskStore } from '../state/taskStore'
import { STORE_SCHEMA_VERSION } from '../state/persist'

const KEYS = ['task-store', 'fruit-store'] as const

beforeEach(() => localStorage.clear())
afterEach(() => resetDurable())

describe('durable storage (IndexedDB mirror)', () => {
  it('moves localStorage stores over once, then removes the old copies', async () => {
    localStorage.setItem('task-store', 'old-tasks')
    localStorage.setItem('task-tree-sound', 'on')
    const b = memoryBackend()
    expect(await loadDurable(b, KEYS, localStorage)).toBe(true)
    expect(b.data.get('task-store')).toBe('old-tasks')
    expect(localStorage.getItem('task-store')).toBeNull()
    expect(localStorage.getItem('task-tree-sound')).toBe('on') // prefs stay
    expect(safeStorage.get('task-store')).toBe('old-tasks')
  })

  it('prefers what IndexedDB already has over a leftover localStorage copy', async () => {
    localStorage.setItem('task-store', 'stale')
    await loadDurable(memoryBackend({ 'task-store': 'fresh' }), KEYS, localStorage)
    expect(durableGet('task-store')).toBe('fresh')
    expect(localStorage.getItem('task-store')).toBeNull()
  })

  it('routes store keys through the mirror and writes them on', async () => {
    const b = memoryBackend()
    await loadDurable(b, KEYS, localStorage)
    expect(safeStorage.set('fruit-store', 'f1')).toBe(true)
    expect(localStorage.getItem('fruit-store')).toBeNull()
    await flushDurable()
    expect(b.data.get('fruit-store')).toBe('f1')
    safeStorage.remove('fruit-store')
    await flushDurable()
    expect(b.data.has('fruit-store')).toBe(false)
    expect(isDurable('task-tree-tab')).toBe(false)
  })

  it('keeps localStorage untouched when loading fails', async () => {
    localStorage.setItem('task-store', 'keep-me')
    const broken: DurableBackend = { ...memoryBackend(), loadAll: () => Promise.reject(new Error('blocked')) }
    expect(await loadDurable(broken, KEYS, localStorage)).toBe(false)
    expect(localStorage.getItem('task-store')).toBe('keep-me')
    expect(safeStorage.get('task-store')).toBe('keep-me')
  })

  it('keeps the localStorage copy when the first copy into IndexedDB fails', async () => {
    localStorage.setItem('task-store', 'keep-me')
    const full: DurableBackend = { ...memoryBackend(), put: () => Promise.reject(new Error('quota')) }
    expect(await loadDurable(full, KEYS, localStorage)).toBe(false)
    expect(localStorage.getItem('task-store')).toBe('keep-me')
  })

  it('reports a failed write as storage-failed', async () => {
    const b = memoryBackend()
    await loadDurable(b, KEYS, localStorage)
    b.put = () => Promise.reject(new Error('quota'))
    const failed = vi.fn()
    const off = on('storage-failed', failed)
    safeStorage.set('task-store', 'x')
    await flushDurable()
    off()
    expect(failed).toHaveBeenCalledWith({ key: 'task-store' })
  })

  it('feeds the stores: a task saved in IndexedDB hydrates the task list', async () => {
    const saved = JSON.stringify({ state: { tasks: [{ id: 't1', name: 'From IDB' }] }, version: STORE_SCHEMA_VERSION })
    await loadDurable(memoryBackend({ 'task-store': saved }), KEYS, localStorage)
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState().tasks.map((t) => t.name)).toEqual(['From IDB'])
    useTaskStore.setState({ tasks: [] })
  })
})
