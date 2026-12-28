/**
 * Google sign-in and the Google Tasks API, straight from the browser: no
 * server and no secret. Google's sign-in script loads only when the user
 * presses a sync button. The access token (about an hour) stays in memory.
 */
import { parseGoogleTask, type GoogleList, type GoogleTask, type MissingState } from '../domain/google-tasks'
import { asRecord } from '../domain/sanitize'

const SCRIPT = 'https://accounts.google.com/gsi/client'
const SCOPE = 'https://www.googleapis.com/auth/tasks'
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
  hasGrantedAllScopes(r: TokenResponse, scope: string): boolean
  revoke(token: string, done?: () => void): void
}

const oauth = () => (globalThis as { google?: { accounts?: { oauth2?: GoogleOauth } } }).google?.accounts?.oauth2

let token: { value: string; until: number } | null = null
let loading: Promise<GoogleOauth> | null = null

export const isSignedIn = (nowMs = Date.now()): boolean => token !== null && nowMs < token.until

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
export async function signIn(clientId: string): Promise<void> {
  if (isSignedIn()) return
  const api = await loadScript()
  await new Promise<void>((resolve, reject) => {
    api
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        prompt: '',
        callback: (r) => {
          if (r.error || !r.access_token) reject(new Error(r.error === 'access_denied' ? 'Google access was not allowed.' : `Google sign-in failed (${r.error ?? 'no token'}).`))
          else if (!api.hasGrantedAllScopes(r, SCOPE)) reject(new Error('Google Tasks access was not ticked. Try again and allow it.'))
          else {
            // A minute early, so a sync doesn't run into the end.
            token = { value: r.access_token, until: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60_000 }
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

/** One API call. Null when Google doesn't have the thing (404). */
async function call(path: string, params: Record<string, string> = {}, body?: unknown): Promise<Record<string, unknown> | null> {
  if (!token || !isSignedIn()) throw new Error('Signed out of Google. Press Sync again.')
  const query = new URLSearchParams(params).toString()
  let res: Response
  try {
    res = await fetch(`${API}${path}${query ? `?${query}` : ''}`, {
      method: body === undefined ? 'GET' : 'PATCH',
      headers: { Authorization: `Bearer ${token.value}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: 'no-store',
    })
  } catch {
    throw new Error("Couldn't reach Google Tasks. Are you online?")
  }
  if (res.status === 404) return null
  if (res.status === 401) {
    token = null
    throw new Error('Google sign-in ran out. Press Sync again.')
  }
  const data = asRecord(await res.json().catch(() => null))
  if (!res.ok) {
    const why = asRecord(data.error).message
    throw new Error(`Google Tasks said no (${res.status})${typeof why === 'string' ? `: ${why.slice(0, 200)}` : '.'}`)
  }
  return data
}

async function allPages(path: string, params: Record<string, string>): Promise<unknown[]> {
  const items: unknown[] = []
  let pageToken = ''
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await call(path, pageToken ? { ...params, pageToken } : params)
    if (Array.isArray(data?.items)) items.push(...(data.items as unknown[]))
    if (typeof data?.nextPageToken !== 'string' || !data.nextPageToken) return items
    pageToken = data.nextPageToken
  }
  throw new Error('Too many tasks in one Google list (over 10,000).')
}

const listPath = (list: string) => `/lists/${encodeURIComponent(list)}/tasks`

/** Every list with its open tasks. */
export async function fetchOpenTasks(): Promise<GoogleList[]> {
  const lists: GoogleList[] = []
  for (const raw of await allPages('/users/@me/lists', { maxResults: '100' })) {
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
  const r = await call(`${listPath(list)}/${encodeURIComponent(id)}`)
  if (!r) return 'gone'
  if (r.status === 'completed') return 'done'
  return r.deleted === true ? 'gone' : 'open'
}

/** Tick a task off in Google, or open it again. False when it's gone there. */
export async function setTaskDone(list: string, id: string, done: boolean): Promise<boolean> {
  const body = done ? { status: 'completed' } : { status: 'needsAction', completed: null }
  return (await call(`${listPath(list)}/${encodeURIComponent(id)}`, {}, body)) !== null
}
