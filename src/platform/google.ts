/**
 * Google sign-in and the Google Tasks API, straight from the browser: no
 * server and no secret. Google's sign-in script loads only when the user
 * presses a sync button. The access token (about an hour) stays in memory.
 */
import { parseGoogleTask, type GoogleList, type GoogleTask, type MissingState } from '../domain/google-tasks'
import { asRecord } from '../domain/sanitize'

const SCRIPT = 'https://accounts.google.com/gsi/client'
const TASKS_SCOPE = 'https://www.googleapis.com/auth/tasks'
/** Read the user's calendars; write only to calendars this app made. */
const CALENDAR_SCOPES = ['calendar.app.created', 'calendar.events.readonly', 'calendar.calendarlist.readonly'].map((s) => `https://www.googleapis.com/auth/${s}`)
const API = 'https://tasks.googleapis.com/tasks/v1'
/** 100 tasks a page: 10,000 open tasks in one list. */
const MAX_PAGES = 100

interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  error?: string
}
interface GoogleOauth {
  initTokenClient(config: {
    client_id: string
    scope: string
    prompt: string
    callback: (r: TokenResponse) => void
    error_callback: (e: { type?: string }) => void
  }): { requestAccessToken(): void }
  hasGrantedAllScopes(r: TokenResponse, scope: string, ...rest: string[]): boolean
  revoke(token: string, done?: () => void): void
}

const oauth = () => (globalThis as { google?: { accounts?: { oauth2?: GoogleOauth } } }).google?.accounts?.oauth2

let token: { value: string; until: number; calendar: boolean } | null = null
let loading: Promise<GoogleOauth> | null = null

/** `calendar`: also for the calendar, not only tasks. */
export const isSignedIn = (calendar = false): boolean => token !== null && Date.now() < token.until && (!calendar || token.calendar)

function loadScript(): Promise<GoogleOauth> {
  const ready = oauth()
  if (ready) return Promise.resolve(ready)
  loading ??= new Promise<GoogleOauth>((resolve, reject) => {
    const el = document.createElement('script')
    const fail = () => {
      loading = null // so the next press tries again
      el.remove()
      reject(new Error("Couldn't load Google sign-in. Check your connection or ad blocker."))
    }
    el.src = SCRIPT
    el.async = true
    el.addEventListener('load', () => {
      const api = oauth()
      if (api) resolve(api)
      else fail()
    })
    el.addEventListener('error', fail)
    document.head.append(el)
  })
  return loading
}

const POPUP_ERRORS: Record<string, string> = {
  popup_closed: 'Google sign-in was closed.',
  popup_failed_to_open: 'The browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
}

/** Make sure there is a token; opens Google's window if not (needs a click). */
export async function signIn(clientId: string, calendar = false): Promise<void> {
  if (isSignedIn(calendar)) return
  const scopes = calendar ? CALENDAR_SCOPES : []
  const api = await loadScript()
  await new Promise<void>((resolve, reject) => {
    api
      .initTokenClient({
        client_id: clientId,
        scope: [TASKS_SCOPE, ...scopes].join(' '),
        prompt: '',
        callback: (r) => {
          if (r.error || !r.access_token) reject(new Error(r.error === 'access_denied' ? 'Google access was not allowed.' : `Google sign-in failed (${r.error ?? 'no token'}).`))
          else if (!api.hasGrantedAllScopes(r, TASKS_SCOPE, ...scopes)) reject(new Error(`Some access was not ticked (${calendar ? 'Tasks and Calendar' : 'Tasks'}). Try again and allow all of it.`))
          else {
            // A minute early, so a sync doesn't run into the end.
            token = { value: r.access_token, until: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60_000, calendar }
            resolve()
          }
        },
        error_callback: (e) => reject(new Error(POPUP_ERRORS[e.type ?? ''] ?? 'Google sign-in failed.')),
      })
      .requestAccessToken()
  })
}

/** Give the access back (when signed in) and forget it. */
export function signOut(): void {
  if (token) oauth()?.revoke(token.value)
  token = null
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  params?: Record<string, string>
  body?: unknown
  /** 409 (the id is taken) answers null instead of failing. */
  conflictIsNull?: boolean
}

/** One API call. Null when Google doesn't have the thing (any more). */
export async function googleRequest(url: string, { method = 'GET', params = {}, body, conflictIsNull = false }: RequestOptions = {}): Promise<Record<string, unknown> | null> {
  if (!token || !isSignedIn()) throw new Error('Signed out of Google. Press Sync again.')
  const query = new URLSearchParams(params).toString()
  let res: Response
  try {
    res = await fetch(`${url}${query ? `?${query}` : ''}`, {
      method,
      headers: { Authorization: `Bearer ${token.value}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: 'no-store',
    })
  } catch {
    throw new Error("Couldn't reach Google. Are you online?")
  }
  if (res.status === 404 || res.status === 410 || (conflictIsNull && res.status === 409)) return null
  if (res.status === 401) {
    token = null
    throw new Error('Google sign-in ran out. Press Sync again.')
  }
  const data = asRecord(await res.json().catch(() => null))
  if (!res.ok) {
    const why = asRecord(data.error).message
    throw new Error(`Google said no (${res.status})${typeof why === 'string' ? `: ${why.slice(0, 200)}` : '.'}`)
  }
  return data
}

export async function allPages(url: string, params: Record<string, string>): Promise<unknown[]> {
  const items: unknown[] = []
  let pageToken = ''
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await googleRequest(url, { params: pageToken ? { ...params, pageToken } : params })
    if (Array.isArray(data?.items)) items.push(...(data.items as unknown[]))
    if (typeof data?.nextPageToken !== 'string' || !data.nextPageToken) return items
    pageToken = data.nextPageToken
  }
  throw new Error('Google sent too much in one list (over 100 pages).')
}

const listPath = (list: string) => `${API}/lists/${encodeURIComponent(list)}/tasks`

/** Every list with its open tasks. */
export async function fetchOpenTasks(): Promise<GoogleList[]> {
  const lists: GoogleList[] = []
  for (const raw of await allPages(`${API}/users/@me/lists`, { maxResults: '100' })) {
    const r = asRecord(raw)
    if (typeof r.id !== 'string') continue
    const tasks = await allPages(listPath(r.id), { maxResults: '100', showCompleted: 'false', showAssigned: 'true' })
    lists.push({
      id: r.id,
      title: typeof r.title === 'string' ? r.title : '',
      tasks: tasks.map(parseGoogleTask).filter((t): t is GoogleTask => t !== null),
    })
  }
  return lists
}

export async function lookUpTask(list: string, id: string): Promise<MissingState> {
  const r = await googleRequest(`${listPath(list)}/${encodeURIComponent(id)}`)
  if (!r) return 'gone'
  if (r.status === 'completed') return 'done'
  return r.deleted === true ? 'gone' : 'open'
}

/** Tick a task off in Google, or open it again. False when it's gone there. */
export async function setTaskDone(list: string, id: string, done: boolean): Promise<boolean> {
  const body = done ? { status: 'completed' } : { status: 'needsAction', completed: null }
  return (await googleRequest(`${listPath(list)}/${encodeURIComponent(id)}`, { method: 'PATCH', body })) !== null
}
