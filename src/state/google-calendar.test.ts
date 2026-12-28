import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signIn, signOut } from '../platform/google'
import { dayKeyToDate } from '../domain/dates'
import { fetchEvents } from '../platform/google-calendar'
import { disconnectGoogle, setGoogleClientId, useGoogleSync } from './google-sync'
import { installCalendarSync, setCalendarOn, syncCalendar } from './google-calendar'
import { sanitizeTask, useTaskStore } from './taskStore'

type Event = { id: string; summary?: string; status?: string } & Record<string, unknown>
/** calendar id -> its events; deleted ids stay taken, as at Google. */
let calendars: Map<string, { info: Record<string, unknown>; events: Map<string, Event> }>
let writes: string[]

const answer = (status: number, body: unknown = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status })

async function server(input: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input)
  const method = init.method ?? 'GET'
  const body = init.body ? (JSON.parse(init.body as string) as Event) : null
  const path = url.pathname.replace('/calendar/v3', '').split('/').filter(Boolean).map(decodeURIComponent)
  if (method !== 'GET') writes.push(`${method} ${path.join('/')}`)
  if (path[0] === 'users') return answer(200, { items: [...calendars.values()].map((c) => c.info) })
  if (path.length === 1) {
    calendars.set('ours', { info: { ...body, id: 'ours', accessRole: 'owner', selected: true }, events: new Map() })
    return answer(200, { id: 'ours' })
  }
  const cal = calendars.get(path[1])
  if (!cal) return answer(404)
  if (method === 'GET') return answer(200, { items: [...cal.events.values()].filter((e) => e.status !== 'cancelled') })
  if (method === 'POST') {
    if (cal.events.has(body!.id)) return answer(409, { error: { message: 'exists' } })
    cal.events.set(body!.id, body!)
  } else if (method === 'PUT') cal.events.set(path[3], body!)
  else {
    cal.events.set(path[3], { id: path[3], status: 'cancelled' })
    return answer(204)
  }
  return answer(200, body)
}

const live = () => [...(calendars.get('ours')?.events.values() ?? [])].filter((e) => e.status !== 'cancelled').map((e) => e.summary)
const task = (id: string, name: string, over = {}) => sanitizeTask({ id, name, difficulty: 3, dueDate: dayKeyToDate('2026-12-31').toISOString(), ...over })

beforeEach(async () => {
  localStorage.clear()
  signOut()
  writes = []
  calendars = new Map([['me', { info: { id: 'me', selected: true, accessRole: 'owner', backgroundColor: '#ff0000' }, events: new Map([['own', { id: 'own', summary: 'Lecture', start: { date: '2026-12-30' }, end: { date: '2026-12-31' } }]]) }]])
  vi.stubGlobal('fetch', server)
  vi.stubGlobal('google', {
    accounts: {
      oauth2: {
        initTokenClient: (o: { callback: (r: unknown) => void }) => ({ requestAccessToken: () => o.callback({ access_token: 't', expires_in: 3600 }) }),
        hasGrantedAllScopes: () => true,
        revoke: () => undefined,
      },
    },
  })
  setGoogleClientId('1-x.apps.googleusercontent.com')
  setCalendarOn(true)
  await signIn('1-x.apps.googleusercontent.com', true)
  useTaskStore.setState({ tasks: [task('a', 'Essay'), task('b', 'Undated', { dueDate: null })] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  disconnectGoogle()
})

describe('google calendar sync', () => {
  it('writes dated tasks to its own calendar only, and nothing when nothing changed', async () => {
    expect(await syncCalendar()).toBe(1)
    expect(live()).toEqual(['Essay'])
    writes = []
    expect(await syncCalendar()).toBe(0)
    expect(writes).toEqual([])
    expect(calendars.get('me')!.events.size).toBe(1)
  })

  it('removes the event when the task is done and brings it back when reopened', async () => {
    await syncCalendar()
    useTaskStore.setState({ tasks: [task('a', 'Essay', { isCompleted: true })] })
    await syncCalendar()
    expect(live()).toEqual([])
    useTaskStore.setState({ tasks: [task('a', 'Essay')] })
    await syncCalendar()
    expect(live()).toEqual(['Essay'])
  })

  it('finds its calendar again on another device, and makes a new one if it was deleted', async () => {
    await syncCalendar()
    localStorage.setItem('task-tree-google-calendar', 'on')
    writes = []
    await syncCalendar()
    expect(writes).toEqual([])
    calendars.delete('ours')
    expect(await syncCalendar()).toBe(1)
    expect(live()).toEqual(['Essay'])
  })

  it('two syncs at once make one calendar', async () => {
    await Promise.all([syncCalendar(), syncCalendar()])
    expect(writes.filter((w) => w === 'POST calendars')).toHaveLength(1)
  })

  it('sends changes by itself while signed in, and nothing once off', async () => {
    vi.useFakeTimers()
    const off = installCalendarSync()
    useTaskStore.setState({ tasks: [task('a', 'Renamed')] })
    await vi.advanceTimersByTimeAsync(6000)
    expect(live()).toEqual(['Renamed'])
    setCalendarOn(false)
    writes = []
    useTaskStore.setState({ tasks: [] })
    await vi.advanceTimersByTimeAsync(6000)
    expect(writes).toEqual([])
    off()
  })

  it("reads the user's events but not its own", async () => {
    await syncCalendar()
    expect((await fetchEvents('2026-12-28', '2027-01-03')).map((e) => [e.title, e.color])).toEqual([['Lecture', '#ff0000']])
  })

  it('disconnecting turns the calendar off', () => {
    disconnectGoogle()
    expect(useGoogleSync.getState().calendar).toBe(false)
    expect(localStorage.getItem('task-tree-google-calendar')).toBeNull()
  })
})
