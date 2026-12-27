/**
 * How the installed app is opened: from a manifest shortcut ("New task",
 * "Tree"), from a .json file ("Open with Task Tree"), or plainly.
 *
 * With `launch_handler: focus-existing`, a second launch focuses the open
 * window instead of opening another, and arrives through `launchQueue`
 * instead of a page load. Both paths become the same take-once intents, so
 * the first page's URL arriving twice (load + launchQueue) is harmless.
 */

export type LaunchTab = 'tasks' | 'focus' | 'tree' | 'stats'

export interface LaunchParams {
  /** Tab to show (`?tab=`). */
  tab: LaunchTab | null
  /** Focus the quick-add field (`?new=1`). */
  newTask: boolean
}

/** Pure: read launch parameters from a URL query string. */
export function readLaunchParams(search: string): LaunchParams {
  const q = new URLSearchParams(search)
  const t = q.get('tab')
  return {
    tab: t === 'tasks' || t === 'focus' || t === 'tree' || t === 'stats' ? t : null,
    newTask: q.get('new') === '1',
  }
}

/*
 * Launch intents wait here until the part of the app that handles them
 * takes them, once: the shell takes the tab, quick add takes "new task"
 * (it may mount only after the tab switch), Import tasks takes files.
 */
let tabIntent: LaunchTab | null = null
let newTaskIntent = false
let fileIntent: File[] = []
const subscribers = new Set<() => void>()

function deliver(params: LaunchParams, files: File[]): void {
  if (params.tab) tabIntent = params.tab
  else if (params.newTask) tabIntent = 'tasks'
  if (params.newTask) newTaskIntent = true
  if (files.length > 0) fileIntent = files
  for (const s of subscribers) s()
}

/** Call `callback` whenever a launch arrives. */
export function subscribeLaunch(callback: () => void): () => void {
  subscribers.add(callback)
  return () => {
    subscribers.delete(callback)
  }
}

/** The tab a launch asked for, once. */
export function takeLaunchTab(): LaunchTab | null {
  const t = tabIntent
  tabIntent = null
  return t
}

/** Whether a launch asked to add a task, once. */
export function takeNewTaskIntent(): boolean {
  const n = newTaskIntent
  newTaskIntent = false
  return n
}

/** Whether files are waiting (without taking them). */
export function hasLaunchFiles(): boolean {
  return fileIntent.length > 0
}

/** Files the app was opened with, once. */
export function takeLaunchFiles(): File[] {
  const f = fileIntent
  fileIntent = []
  return f
}

interface LaunchQueueParams {
  targetURL?: string
  files?: readonly { getFile(): Promise<File> }[]
}
interface LaunchQueueLike {
  setConsumer(consumer: (params: LaunchQueueParams) => void): void
}

/**
 * Boot once: deliver this page's own URL, then take later launches from
 * `launchQueue` where the browser has it. Launch query parameters are
 * dropped from the address bar so a reload doesn't repeat them.
 */
export function installLaunchHandling(win: Window & { launchQueue?: LaunchQueueLike } = window): void {
  const first = readLaunchParams(win.location.search)
  if (first.tab || first.newTask) {
    deliver(first, [])
    const url = new URL(win.location.href)
    url.searchParams.delete('tab')
    url.searchParams.delete('new')
    win.history.replaceState(win.history.state, '', url)
  }
  win.launchQueue?.setConsumer((p) => {
    const params = p.targetURL ? readLaunchParams(new URL(p.targetURL).search) : { tab: null, newTask: false }
    Promise.all((p.files ?? []).map((h) => h.getFile()))
      .then((files) => {
        if (files.length > 0 || params.tab || params.newTask) deliver(params, files)
      })
      .catch(() => {
        // A file that can't be read is the same as no file.
      })
  })
}

/** Test helper: forget subscribers and waiting intents. */
export function resetLaunchHandling(): void {
  subscribers.clear()
  tabIntent = null
  newTaskIntent = false
  fileIntent = []
}
