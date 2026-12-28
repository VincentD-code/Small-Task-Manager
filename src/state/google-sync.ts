/**
 * Google Tasks sync: fetch, plan (domain/google-tasks.ts), apply, and send
 * completions back. What the last sync saw is a pref, not a store: it only
 * describes Google's side and can be rebuilt from the tasks' externalId.
 */
import { create } from 'zustand'
import { dayKeyOf, localDayKey } from '../domain/dates'
import { googleRef, isGoogleClientId, linkAfterToggle, planGoogleSync, sanitizeGoogleLinks, tasksToLookUp, type FetchedGoogle, type GoogleLinks, type GooglePlan } from '../domain/google-tasks'
import { fetchOpenTasks, isSignedIn, lookUpTask, setTaskDone, signIn, signOut } from '../platform/google'
import { GOOGLE_LINKS_KEY, safeStorage } from '../platform/storage'
import { completeTask } from './actions'
import { useTaskStore } from './taskStore'
import { isFromOtherWindow } from './window-sync'

const CLIENT_KEY = 'task-tree-google-client'
/** Absent = calendar off; otherwise CALENDAR_ON until Hourwood's calendar exists, then its id. */
export const CALENDAR_KEY = 'task-tree-google-calendar'
export const CALENDAR_ON = 'on'
export const calendarPref = (): string => safeStorage.get(CALENDAR_KEY) ?? ''

function readClientId(): string {
  const v = safeStorage.get(CLIENT_KEY) ?? ''
  return isGoogleClientId(v) ? v : ''
}

function readLinks(): GoogleLinks {
  try {
    return sanitizeGoogleLinks(JSON.parse(safeStorage.get(GOOGLE_LINKS_KEY) ?? '{}'))
  } catch {
    return {}
  }
}

const countUnsent = (links: GoogleLinks) => Object.values(links).filter((l) => l.want).length

/** For the UI: '' = not set up; how many ticks Google hasn't been told. */
export const useGoogleSync = create<{ clientId: string; unsent: number; calendar: boolean }>()(() => ({
  calendar: calendarPref() !== '',
  clientId: readClientId(),
  unsent: countUnsent(readLinks()),
}))

function saveLinks(links: GoogleLinks): void {
  if (!safeStorage.set(GOOGLE_LINKS_KEY, JSON.stringify(links))) throw new Error("Couldn't save the sync state (storage full?).")
  useGoogleSync.setState({ unsent: countUnsent(links) })
}

export function setGoogleClientId(raw: string): boolean {
  const id = raw.trim()
  if (!isGoogleClientId(id)) return false
  safeStorage.set(CLIENT_KEY, id)
  useGoogleSync.setState({ clientId: id })
  return true
}

/** Forget Google. Tasks stay on both sides. */
export function disconnectGoogle(): void {
  signOut()
  safeStorage.remove(CLIENT_KEY)
  safeStorage.remove(GOOGLE_LINKS_KEY)
  safeStorage.remove(CALENDAR_KEY)
  useGoogleSync.setState({ clientId: '', unsent: 0, calendar: false })
}

/** Tasks written to Google since the running fetch began. */
let sent = new Set<string>()
let applying = false
let queue: Promise<void> = Promise.resolve()

async function sendAll(): Promise<void> {
  for (const [key, { list, want, status, kids }] of Object.entries(readLinks())) {
    if (!want) continue
    let exists = true
    if (want !== status) {
      sent.add(key)
      // Google's own apps finish the subtasks with the task; so do we.
      if (want === 'done') for (const kid of kids) await setTaskDone(list, kid, true)
      exists = await setTaskDone(list, key, want === 'done')
    }
    // Read again: the user may have changed their mind while it was sent.
    const links = readLinks()
    const link = links[key]
    if (!link) continue
    links[key] = { ...link, status: exists ? want : 'gone' }
    if (!exists || link.want === want) delete links[key].want
    saveLinks(links)
  }
}

/** Send waiting ticks, one run at a time. */
function sendWaiting(): Promise<void> {
  const run = queue.then(sendAll)
  queue = run.catch(() => undefined)
  return run
}

/** Everything a sync needs from Google. Sends waiting ticks first. */
export async function fetchGoogle(): Promise<FetchedGoogle> {
  const { clientId, calendar } = useGoogleSync.getState()
  await signIn(clientId, calendar)
  await sendWaiting()
  sent = new Set()
  const lists = await fetchOpenTasks()
  const missing: FetchedGoogle['missing'] = {}
  for (const { key, list } of tasksToLookUp(useTaskStore.getState().tasks, readLinks(), lists)) {
    missing[key] = await lookUpTask(list, key)
  }
  return { lists, missing }
}

export function planFetched(fetched: FetchedGoogle): GooglePlan & { firstSync: boolean } {
  const links = readLinks()
  return { ...planGoogleSync(useTaskStore.getState().tasks, links, fetched, sent), firstSync: Object.keys(links).length === 0 }
}

export interface SyncResult {
  added: number
  updated: number
  completed: number
  leftOver: number
}

/** Apply a fetch, planned afresh. `confirmed`: tasks done in Google to complete here. */
export async function applyGoogle(fetched: FetchedGoogle, confirmed: ReadonlySet<string>): Promise<SyncResult> {
  const plan = planFetched(fetched)
  const result: SyncResult = { added: 0, updated: 0, completed: 0, leftOver: plan.leftOver }
  applying = true
  try {
    // Save first: if storage is full, nothing has changed yet.
    const links = plan.links
    for (const d of plan.done) {
      if (!confirmed.has(d.key)) continue
      const list = links[d.key]?.list ?? d.list
      links[d.key] = { ...(links[d.key] ?? { kids: [] }), list, status: 'done' }
    }
    saveLinks(links)
    for (const id of plan.toReopen) useTaskStore.getState().toggleTask(id)
    const { added, updated } = useTaskStore.getState().importTasks(plan)
    result.added = added
    result.updated = updated
    for (const d of plan.done) {
      if (!confirmed.has(d.key)) continue
      completeTask(d.taskId)
      result.completed++
    }
  } finally {
    applying = false
  }
  await sendWaiting()
  return result
}

/** Watch for ticks on Google's tasks; send them at once while signed in. */
export function installGoogleSync(): () => void {
  return useTaskStore.subscribe((state, prev) => {
    // The window where it happened (or the running sync) handles it.
    if (state.tasks === prev.tasks || applying || isFromOtherWindow() || !useGoogleSync.getState().clientId) return
    const before = new Map(prev.tasks.map((t) => [t.id, t]))
    let links: GoogleLinks | null = null
    const today = localDayKey(new Date())
    for (const t of state.tasks) {
      const old = before.get(t.id)
      if (!old || old.isCompleted === t.isCompleted) continue
      const key = googleRef(t.externalId)?.key
      if (!key) continue
      const current: GoogleLinks = links ?? readLinks()
      const next = linkAfterToggle(old, t, current[key], (iso) => dayKeyOf(iso) ?? '', today)
      if (!next) continue
      links = { ...current, [key]: next }
    }
    if (!links) return
    try {
      saveLinks(links)
    } catch {
      return // a full disk must never break ticking a task off
    }
    // Offline or refused: it stays waiting and the next Sync sends it.
    if (isSignedIn()) void sendWaiting().catch(() => undefined)
  })
}
