import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushDurable, loadDurable, memoryBackend, resetDurable } from '../platform/durable'
import { BACKUP_KEYS, safeStorage } from '../platform/storage'
import { completeTask } from './actions'
import { useFruitStore } from './fruitStore'
import { STORE_SCHEMA_VERSION, isReadOnly, resetReadOnly } from './persist'
import { sanitizeTask, useTaskStore } from './taskStore'
import { installWindowSync, isFromOtherWindow, type SyncChannel } from './window-sync'

const sent: Record<string, string | null>[] = []
let channel: SyncChannel
let stop: () => void
let backend: ReturnType<typeof memoryBackend>

const tasksJson = (names: string[], version = STORE_SCHEMA_VERSION) =>
  JSON.stringify({ state: { tasks: names.map((name) => sanitizeTask({ id: name, name })) }, version })
const receive = (saves: Record<string, string | null>) => channel.onmessage?.({ data: saves } as MessageEvent)

beforeEach(async () => {
  localStorage.clear()
  resetReadOnly()
  sent.length = 0
  backend = memoryBackend()
  await loadDurable(backend, BACKUP_KEYS, null)
  useTaskStore.setState({ tasks: [] })
  useFruitStore.setState({ fruits: [] })
  channel = { postMessage: (m) => void sent.push(structuredClone(m) as Record<string, string | null>), onmessage: null, close: vi.fn() }
  stop = installWindowSync(channel)
})
afterEach(async () => {
  stop()
  await flushDurable()
  resetDurable()
  resetReadOnly()
})

describe('window sync', () => {
  it('takes over a task added in another window, so adding here keeps both', () => {
    receive({ 'task-store': tasksJson(['from A']) })
    expect(useTaskStore.getState().tasks.map((t) => t.name)).toEqual(['from A'])
    useTaskStore.getState().addTask({ ...sanitizeTask({}), name: 'from B' })
    expect(JSON.parse(safeStorage.get('task-store')!).state.tasks.map((t: { name: string }) => t.name)).toEqual(['from A', 'from B'])
  })

  it('sends a completion as one message with every store it changed, and never echoes', async () => {
    useTaskStore.setState({ tasks: [sanitizeTask({ id: 'x', name: 'x' })] })
    await Promise.resolve()
    sent.length = 0
    completeTask('x')
    await Promise.resolve()
    expect(sent).toHaveLength(1)
    expect(Object.keys(sent[0]).sort()).toEqual(['fruit-store', 'task-store', 'tree-growth-store'])
    sent.length = 0
    receive({ 'task-store': tasksJson(['y']) })
    await Promise.resolve()
    expect(sent).toHaveLength(0)
  })

  it('marks the reaction to another window until the next timer', async () => {
    receive({ 'task-store': tasksJson(['y']) })
    expect(isFromOtherWindow()).toBe(true)
    await new Promise((r) => setTimeout(r, 1))
    expect(isFromOtherWindow()).toBe(false)
  })

  it('goes read-only when the other window runs a newer version', () => {
    receive({ 'task-store': tasksJson(['new shape'], STORE_SCHEMA_VERSION + 1) })
    expect(isReadOnly()).toBe(true)
    useTaskStore.getState().addTask({ ...sanitizeTask({}), name: 'late' })
    expect(safeStorage.get('task-store')).toContain('new shape')
  })
})
