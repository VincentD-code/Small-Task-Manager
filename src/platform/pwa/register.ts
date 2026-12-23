import { emit } from '../events'

/** Look for a new version this often while the app stays open. */
const UPDATE_CHECK_MS = 60 * 60 * 1000

interface WorkerLike {
  state: string
  postMessage(message: unknown): void
  addEventListener(type: 'statechange', listener: () => void): void
}

interface RegistrationLike {
  waiting: WorkerLike | null
  installing: WorkerLike | null
  update(): Promise<unknown>
  addEventListener(type: 'updatefound', listener: () => void): void
}

/**
 * Tell the app when a new version has installed and waits (review I-U8):
 * the `update-ready` event's `apply` lets it take over and reloads.
 * Only when a worker already controls the page: the very first install is
 * not an "update".
 */
export function watchForUpdates(
  reg: RegistrationLike,
  container: Pick<ServiceWorkerContainer, 'controller' | 'addEventListener'>,
  reload: () => void = () => location.reload(),
): void {
  let announced = false
  const announce = (worker: WorkerLike) => {
    if (announced || !container.controller) return
    announced = true
    emit('update-ready', {
      apply: () => {
        container.addEventListener('controllerchange', () => reload(), { once: true })
        // A later update may have replaced the one announced: ask whichever waits now.
        ;(reg.waiting ?? worker).postMessage({ type: 'SKIP_WAITING' })
      },
    })
  }
  if (reg.waiting) announce(reg.waiting)
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing
    if (!worker) return
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') announce(worker)
    })
  })
}

/**
 * Registers the build-generated `sw.js` (production builds only — the dev
 * server has no worker, so HMR is never shadowed by a cache), then watches
 * for updates. Failure is non-fatal: the app is fully usable online without it.
 */
export function registerServiceWorker(
  nav: Pick<Navigator, 'serviceWorker'> | undefined = typeof navigator === 'undefined' ? undefined : navigator,
  base: string = import.meta.env.BASE_URL,
): boolean {
  if (!nav || !('serviceWorker' in nav) || !nav.serviceWorker) return false
  const sw = nav.serviceWorker
  const url = `${base.endsWith('/') ? base : `${base}/`}sw.js`
  sw.register(url)
    .then((reg) => {
      if (!reg || typeof reg.addEventListener !== 'function') return
      watchForUpdates(reg as unknown as RegistrationLike, sw)
      setInterval(() => void reg.update().catch(() => undefined), UPDATE_CHECK_MS)
    })
    .catch(() => {
      // offline support unavailable (private mode, file://, blocked) — ignore
    })
  return true
}
