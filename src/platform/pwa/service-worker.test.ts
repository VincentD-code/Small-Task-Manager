import { describe, expect, it, vi } from 'vitest'
import { buildServiceWorker, hashVersion, SW_CACHE_PREFIX } from './service-worker'
import { registerServiceWorker, watchForUpdates } from './register'
import { on } from '../events'

type Handler = (event: { data?: unknown; request?: unknown; waitUntil: (p: Promise<unknown>) => void; respondWith: (p: Promise<unknown>) => void }) => void

/** Minimal fake SW global: in-memory CacheStorage + mock fetch. */
function runWorker(script: string, fetchImpl: (req: unknown) => Promise<unknown>) {
  const stores = new Map<string, Map<string, unknown>>()
  const keyOf = (r: unknown) => (typeof r === 'string' ? new URL(r, ORIGIN + '/app/sw.js').href : (r as { url: string }).url)
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map())
    const m = stores.get(name)!
    return {
      addAll: async (urls: string[]) => urls.forEach((u) => m.set(keyOf(u), { cached: keyOf(u) })),
      put: async (req: unknown, res: unknown) => void m.set(keyOf(req), res),
    }
  }
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
    // Mimics Vary: Origin on every cached response: a request carrying an
    // Origin header (module scripts) only matches with ignoreVary.
    match: async (req: unknown, opts?: { ignoreVary?: boolean }) => {
      const hasOrigin = typeof req === 'object' && req !== null && 'origin' in (req as object)
      if (hasOrigin && !opts?.ignoreVary) return undefined
      for (const m of stores.values()) if (m.has(keyOf(req))) return m.get(keyOf(req))
      return undefined
    },
  }
  const handlers: Record<string, Handler> = {}
  const self = {
    location: { href: ORIGIN + '/app/sw.js', origin: ORIGIN },
    clients: { claim: vi.fn(async () => {}) },
    skipWaiting: vi.fn(),
    addEventListener: (type: string, h: Handler) => void (handlers[type] = h),
  }
  const ResponseStub = { error: () => ({ error: true }) }
  new Function('self', 'caches', 'fetch', 'Response', script)(self, caches, fetchImpl, ResponseStub)

  const fire = async (type: string, request?: unknown) => {
    let waited: Promise<unknown> | undefined
    let responded: Promise<unknown> | undefined
    handlers[type]({ request, waitUntil: (p) => void (waited = p), respondWith: (p) => void (responded = p) })
    await waited
    return responded ? await responded : undefined
  }
  return { fire, stores, self, handlers }
}

const ORIGIN = 'https://example.test'
const req = (path: string, mode = 'no-cors', method = 'GET') => ({ url: ORIGIN + path, mode, method })

describe('service worker generator', () => {
  const files = ['assets/index-abc.js', 'assets/pixi-x.js', 'icon-192.png', '/manifest.webmanifest']

  it('precaches the shell and every build file, relative to the worker', async () => {
    const { fire, stores } = runWorker(buildServiceWorker('v1', files), vi.fn())
    await fire('install')
    const cached = [...stores.get(`${SW_CACHE_PREFIX}v1`)!.keys()].sort()
    expect(cached).toEqual(
      ['', 'assets/index-abc.js', 'assets/pixi-x.js', 'icon-192.png', 'index.html', 'manifest.webmanifest']
        .map((p) => `${ORIGIN}/app/${p}`)
        .sort(),
    )
  })

  it('activate drops only older task-tree caches and claims clients', async () => {
    const w = runWorker(buildServiceWorker('v2', files), vi.fn())
    w.stores.set(`${SW_CACHE_PREFIX}v1`, new Map())
    w.stores.set('someone-else', new Map())
    await w.fire('install')
    await w.fire('activate')
    expect([...w.stores.keys()].sort()).toEqual(['someone-else', `${SW_CACHE_PREFIX}v2`])
    expect(w.self.clients.claim).toHaveBeenCalled()
  })

  it('navigations go network-first and fall back to the cached shell offline', async () => {
    const online = { ok: true, type: 'basic', clone: () => ({}) }
    const fetchImpl = vi.fn().mockResolvedValueOnce(online).mockRejectedValueOnce(new TypeError('offline'))
    const w = runWorker(buildServiceWorker('v1', files), fetchImpl)
    await w.fire('install')
    expect(await w.fire('fetch', req('/app/', 'navigate'))).toBe(online)
    expect(await w.fire('fetch', req('/app/', 'navigate'))).toEqual({ cached: `${ORIGIN}/app/index.html` })
  })

  it('assets are cache-first; misses are fetched and cached', async () => {
    const fresh = { ok: true, type: 'basic', clone: () => ({ copy: true }) }
    const fetchImpl = vi.fn().mockResolvedValue(fresh)
    const w = runWorker(buildServiceWorker('v1', files), fetchImpl)
    await w.fire('install')
    expect(await w.fire('fetch', req('/app/assets/index-abc.js'))).toEqual({ cached: `${ORIGIN}/app/assets/index-abc.js` })
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(await w.fire('fetch', req('/app/late.png'))).toBe(fresh)
    await Promise.resolve()
    expect(w.stores.get(`${SW_CACHE_PREFIX}v1`)!.get(`${ORIGIN}/app/late.png`)).toEqual({ copy: true })
  })

  it('serves module-script requests (Origin header, Vary: Origin) offline', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('offline'))
    const w = runWorker(buildServiceWorker('v1', files), fetchImpl)
    await w.fire('install')
    const moduleReq = { ...req('/app/assets/pixi-x.js', 'cors'), origin: ORIGIN }
    expect(await w.fire('fetch', moduleReq)).toEqual({ cached: `${ORIGIN}/app/assets/pixi-x.js` })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('ignores non-GET and cross-origin requests', async () => {
    const w = runWorker(buildServiceWorker('v1', files), vi.fn())
    expect(await w.fire('fetch', req('/app/x', 'cors', 'POST'))).toBeUndefined()
    expect(await w.fire('fetch', { url: 'https://cdn.other/x.js', mode: 'cors', method: 'GET' })).toBeUndefined()
  })
})

describe('reminder notifications', () => {
  function clickNotification(windows: { focus: () => Promise<unknown> }[]) {
    const { handlers, self } = runWorker(buildServiceWorker('v1', []), vi.fn())
    const s = self as typeof self & { clients: Record<string, unknown> }
    s.clients.matchAll = vi.fn(async () => windows)
    s.clients.openWindow = vi.fn(async () => undefined)
    const close = vi.fn()
    let waited: Promise<unknown> | undefined
    const event = { notification: { close }, waitUntil: (p: Promise<unknown>) => void (waited = p), respondWith: () => {} }
    ;(handlers.notificationclick as unknown as (e: typeof event) => void)(event)
    return { close, done: () => waited, openWindow: s.clients.openWindow as ReturnType<typeof vi.fn> }
  }

  it('a click closes the notification and focuses the open app', async () => {
    const focus = vi.fn(async () => undefined)
    const { close, done, openWindow } = clickNotification([{ focus }])
    await done()
    expect(close).toHaveBeenCalled()
    expect(focus).toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('opens the app when no window is open', async () => {
    const { done, openWindow } = clickNotification([])
    await done()
    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/app/`)
  })
})

describe('updates', () => {
  it('the worker skips waiting only when the page asks', () => {
    const { handlers, self } = runWorker(buildServiceWorker('v1', []), vi.fn())
    const noop = () => {}
    handlers.message({ data: { type: 'other' }, waitUntil: noop, respondWith: noop })
    expect(self.skipWaiting).not.toHaveBeenCalled()
    handlers.message({ data: { type: 'SKIP_WAITING' }, waitUntil: noop, respondWith: noop })
    expect(self.skipWaiting).toHaveBeenCalledOnce()
  })

  function fakes(controlled: boolean) {
    const listeners: Record<string, () => void> = {}
    const worker = { state: 'installing', postMessage: vi.fn(), addEventListener: (_: string, l: () => void) => void (listeners.state = l) }
    const reg: { waiting: typeof worker | null; installing: typeof worker; update: () => Promise<void>; addEventListener: (t: string, l: () => void) => void } = {
      waiting: null,
      installing: worker,
      update: vi.fn(async () => {}),
      addEventListener: (_: string, l: () => void) => void (listeners.found = l),
    }
    const container = {
      controller: controlled ? ({} as ServiceWorker) : null,
      addEventListener: vi.fn((_: string, l: () => void) => void (listeners.change = l)),
    }
    return { listeners, worker, reg, container }
  }

  it('announces an installed update; Reload switches workers and reloads', () => {
    const { listeners, worker, reg, container } = fakes(true)
    const reload = vi.fn()
    const seen: Array<() => void> = []
    const off = on('update-ready', ({ apply }) => seen.push(apply))
    watchForUpdates(reg, container as never, reload)
    listeners.found()
    worker.state = 'installed'
    listeners.state()
    expect(seen).toHaveLength(1)
    seen[0]()
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    listeners.change()
    expect(reload).toHaveBeenCalledOnce()
    off()
  })

  it('Reload asks the newest waiting worker when a later update replaced the announced one', () => {
    const { listeners, worker, reg, container } = fakes(true)
    const seen: Array<() => void> = []
    const off = on('update-ready', ({ apply }) => seen.push(apply))
    watchForUpdates(reg, container as never, vi.fn())
    listeners.found()
    worker.state = 'installed'
    listeners.state()
    const newer = { ...worker, postMessage: vi.fn() }
    reg.waiting = newer
    seen[0]()
    expect(newer.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(worker.postMessage).not.toHaveBeenCalled()
    off()
  })

  it('stays quiet on the very first install', () => {
    const { listeners, worker, reg, container } = fakes(false)
    const seen = vi.fn()
    const off = on('update-ready', seen)
    watchForUpdates(reg, container as never, vi.fn())
    listeners.found()
    worker.state = 'installed'
    listeners.state()
    expect(seen).not.toHaveBeenCalled()
    off()
  })
})

describe('hashVersion', () => {
  it('is stable and boundary-sensitive', () => {
    expect(hashVersion(['a', 'b'])).toBe(hashVersion(['a', 'b']))
    expect(hashVersion(['ab', 'c'])).not.toBe(hashVersion(['a', 'bc']))
    expect(hashVersion(['x'])).not.toBe(hashVersion(['y']))
  })
})

describe('registerServiceWorker', () => {
  it('registers sw.js under the base path', () => {
    const register = vi.fn().mockResolvedValue({})
    expect(registerServiceWorker({ serviceWorker: { register } } as never, './')).toBe(true)
    expect(register).toHaveBeenCalledWith('./sw.js')
  })

  it('is a no-op without service-worker support', () => {
    expect(registerServiceWorker({} as never, './')).toBe(false)
    expect(registerServiceWorker(undefined, './')).toBe(false)
  })

  it('swallows registration failure', async () => {
    const register = vi.fn().mockRejectedValue(new Error('blocked'))
    expect(registerServiceWorker({ serviceWorker: { register } } as never, '/base')).toBe(true)
    expect(register).toHaveBeenCalledWith('/base/sw.js')
    await Promise.resolve()
  })
})
