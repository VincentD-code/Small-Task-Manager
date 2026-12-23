/**
 * Registers the build-generated `sw.js` (production builds only — the dev
 * server has no worker, so HMR is never shadowed by a cache).
 * Failure is non-fatal: the app is fully usable online without it.
 */
export function registerServiceWorker(
  nav: Pick<Navigator, 'serviceWorker'> | undefined = typeof navigator === 'undefined' ? undefined : navigator,
  base: string = import.meta.env.BASE_URL,
): boolean {
  if (!nav || !('serviceWorker' in nav) || !nav.serviceWorker) return false
  const url = `${base.endsWith('/') ? base : `${base}/`}sw.js`
  nav.serviceWorker.register(url).catch(() => {
    // offline support unavailable (private mode, file://, blocked) — ignore
  })
  return true
}
