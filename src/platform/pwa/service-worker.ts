/**
 * Build-time service-worker generator (pure: no DOM, no Node APIs), used by
 * the `taskTreeServiceWorker` Vite plugin in `vite.config.ts`.
 *
 * Strategy (kept deliberately small, CSP-safe — served as same-origin
 * `sw.js`, no eval):
 *  - install: precache every build asset + the app shell (`./`, index.html).
 *    No automatic `skipWaiting`: a new version waits until every old tab is
 *    closed, or until the page asks (message SKIP_WAITING) because the user
 *    pressed "Reload" on the update toast.
 *  - activate: drop caches from older versions, claim clients.
 *  - fetch (same-origin GET only):
 *      navigations → network-first, offline falls back to the cached shell;
 *      everything else → cache-first, network fill-in (cached on success).
 *  - Paths are relative to the worker's own URL, so the build works under
 *    any base path (GitHub Pages project sites included).
 *  - Lookups use `ignoreVary`: hosts send `Vary: Origin` (Vite preview,
 *    many CDNs) and module-script requests carry an Origin header the
 *    precache requests lacked, so a Vary-respecting match misses offline.
 *    Precached files are content-hashed, so ignoring Vary is safe.
 */

export const SW_CACHE_PREFIX = 'task-tree-'

export function buildServiceWorker(version: string, files: readonly string[]): string {
  const precache = Array.from(new Set(['./', './index.html', ...files.map((f) => `./${f.replace(/^\.?\//, '')}`)])).sort()
  const cacheName = `${SW_CACHE_PREFIX}${version}`
  return `/* Task Tree service worker — generated at build time, do not edit. */
const CACHE = ${JSON.stringify(cacheName)};
const PREFIX = ${JSON.stringify(SW_CACHE_PREFIX)};
const PRECACHE = ${JSON.stringify(precache)};
const SHELL = new URL('./index.html', self.location.href).href;
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Reminder notifications (I-P2): a click focuses the open app, or opens it.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      if (open) return open.focus();
      return self.clients.openWindow ? self.clients.openWindow(new URL('./', self.location.href).href) : undefined;
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match(SHELL, MATCH).then((r) => r || Response.error())),
    );
    return;
  }
  event.respondWith(
    caches.match(req, MATCH).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })),
  );
});
`
}

/** Stable short content hash (FNV-1a, 32-bit) for the cache version. */
export function hashVersion(parts: readonly string[]): string {
  let h = 0x811c9dc5
  for (const p of parts) {
    for (let i = 0; i < p.length; i++) {
      h ^= p.charCodeAt(i)
      h = Math.imul(h, 0x01000193)
    }
    h ^= 0x2c // separator so ['ab','c'] != ['a','bc']
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}
