/**
 * Desktop/mobile install support (review I-P1, I-D1).
 *
 * - Asks the browser to keep this site's storage (`persist()`), so the
 *   saved tree is never evicted under disk pressure. Chrome grants it to
 *   installed apps without a prompt; elsewhere it may be declined quietly.
 * - Keeps the browser's install prompt so the header can offer an
 *   "Install app" button where installing is possible.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
const subscribers = new Set<() => void>()
const notify = () => {
  for (const s of subscribers) s()
}

/** Ask for persistent storage; resolves to whether it is (now) granted. */
export async function requestPersistentStorage(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator): Promise<boolean> {
  const storage = nav?.storage
  if (!storage?.persist) return false
  try {
    if (storage.persisted && (await storage.persisted())) return true
    return await storage.persist()
  } catch {
    return false
  }
}

/** Boot once: remember the install prompt and forget it after installing. */
export function installPromptCapture(win: Window = window): void {
  win.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // we show our own button instead of the mini-infobar
    deferred = e as InstallPromptEvent
    notify()
  })
  win.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

/** True when the browser will install the app if asked. */
export function canInstall(): boolean {
  return deferred !== null
}

/** For `useSyncExternalStore`. */
export function subscribeInstall(callback: () => void): () => void {
  subscribers.add(callback)
  return () => {
    subscribers.delete(callback)
  }
}

/** Show the browser's install dialog. Resolves to whether the user installed. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred
  if (!e) return false
  deferred = null // a prompt can be shown only once
  notify()
  await e.prompt()
  const { outcome } = await e.userChoice
  return outcome === 'accepted'
}
