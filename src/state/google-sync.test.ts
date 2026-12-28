import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signOut } from '../platform/google'
import { GOOGLE_LINKS_KEY } from '../platform/storage'
import { deleteTask, toggleTaskCompletion } from './actions'
import { useFruitStore } from './fruitStore'
import { applyGoogle, disconnectGoogle, fetchGoogle, installGoogleSync, planFetched, setGoogleClientId, useGoogleSync } from './google-sync'
import { useTaskStore } from './taskStore'

interface Remote { id: string; title: string; status: string; parent?: string }
let remote: Remote[]
let online: boolean
let stop: () => void

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

/** A tiny Google Tasks: one list, two tasks a page. */
const server = vi.fn(async (input: string, init: RequestInit = {}) => {
  if (!online) throw new TypeError('offline')
  const url = new URL(input)
  if (url.pathname.endsWith('/users/@me/lists')) return json({ items: [{ id: 'L', title: 'Study' }] })
  const id = url.pathname.split('/tasks/').at(-1)!
  if (url.pathname.endsWith('/tasks')) {
    const open = remote.filter((t) => t.status !== 'completed')
    const from = Number(url.searchParams.get('pageToken') ?? 0)
    return json({ items: open.slice(from, from + 2), ...(open.length > from + 2 ? { nextPageToken: String(from + 2) } : {}) })
  }
  const task = remote.find((t) => t.id === id)
  if (!task) return json({}, 404)
  if (init.method === 'PATCH') Object.assign(task, JSON.parse(String(init.body)))
  return json(task)
})

const sync = async (confirmed: string[] = []) => applyGoogle(await fetchGoogle(), new Set(confirmed))
const taskNamed = (name: string) => useTaskStore.getState().tasks.find((t) => t.name === name)!
const status = (id: string) => remote.find((t) => t.id === id)!.status

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  useFruitStore.getState().clear()
  online = true
  remote = ['a', 'b', 'c'].map((id) => ({ id, title: id, status: 'needsAction' }))
  vi.stubGlobal('fetch', server)
  vi.stubGlobal('google', {
    accounts: {
      oauth2: {
        initTokenClient: (c: { callback: (r: unknown) => void }) => ({ requestAccessToken: () => c.callback({ access_token: 't', expires_in: 3600 }) }),
        hasGrantedAllScopes: () => true,
        revoke: vi.fn(),
      },
    },
  })
  setGoogleClientId('1-x.apps.googleusercontent.com')
  stop = installGoogleSync()
})
afterEach(() => {
  stop()
  disconnectGoogle()
  vi.unstubAllGlobals()
})

describe('google sync', () => {
  it('imports every page once', async () => {
    expect(await sync()).toMatchObject({ added: 3 })
    expect(await sync()).toMatchObject({ added: 0, updated: 0 })
    expect(useTaskStore.getState().tasks).toHaveLength(3)
  })

  it('ticks off in Google at once, subtasks too, and undoes it', async () => {
    remote.push({ id: 'kid', title: 'kid', status: 'needsAction', parent: 'a' })
    await sync()
    toggleTaskCompletion(taskNamed('a').id)
    await vi.waitFor(() => expect([status('a'), status('kid')]).toEqual(['completed', 'completed']))
    toggleTaskCompletion(taskNamed('a').id)
    await vi.waitFor(() => expect(status('a')).toBe('needsAction'))
    await vi.waitFor(() => expect(useGoogleSync.getState().unsent).toBe(0))
  })

  it('keeps a tick made offline until the next sync, even when cleared here', async () => {
    await sync()
    online = false
    toggleTaskCompletion(taskNamed('b').id)
    useTaskStore.getState().clearCompleted()
    expect(useGoogleSync.getState().unsent).toBe(1)
    online = true
    await sync()
    expect(status('b')).toBe('completed')
    expect(useGoogleSync.getState().unsent).toBe(0)
    expect(useTaskStore.getState().tasks).toHaveLength(2)
  })

  it('completes a task done in Google only when confirmed, with a fruit', async () => {
    await sync()
    remote[0].status = 'completed'
    expect(await sync()).toMatchObject({ completed: 0 })
    expect(taskNamed('a').isCompleted).toBe(false)
    expect(planFetched(await fetchGoogle()).done.map((d) => d.key)).toEqual(['a'])
    expect(await sync(['a'])).toMatchObject({ completed: 1 })
    expect(taskNamed('a').isCompleted).toBe(true)
    expect(useFruitStore.getState().fruits).toHaveLength(1)
    expect(await sync()).toMatchObject({ added: 0, completed: 0 })
  })

  it('never deletes in Google, and a task deleted here stays away', async () => {
    await sync()
    deleteTask(taskNamed('a').id)
    await sync()
    expect(useTaskStore.getState().tasks).toHaveLength(2)
    expect(status('a')).toBe('needsAction')
    expect(server.mock.calls.every(([, init]) => init?.method !== 'DELETE')).toBe(true)
  })

  it('matches tasks again after its sync state is lost (Restore)', async () => {
    await sync()
    localStorage.removeItem(GOOGLE_LINKS_KEY)
    expect(await sync()).toMatchObject({ added: 0 })
    expect(useTaskStore.getState().tasks).toHaveLength(3)
  })

  it('says so when offline and changes nothing', async () => {
    signOut()
    online = false
    await expect(sync()).rejects.toThrow(/online/)
    expect(useTaskStore.getState().tasks).toHaveLength(0)
  })
})
