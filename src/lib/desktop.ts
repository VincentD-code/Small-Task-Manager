/**
 * Desktop (Tauri) integration helpers.
 *
 * Every function is safe to call in a plain browser: plugin modules are
 * dynamically imported only when running inside the Tauri shell, and all
 * failures are swallowed because native extras are best-effort.
 */

export function isDesktop(): boolean {
  if (typeof window === 'undefined') return false
  const w = window as unknown as Record<string, unknown>
  // Public `__TAURI__` first (stable API surface); internal marker as fallback.
  return w.__TAURI__ !== undefined || '__TAURI_INTERNALS__' in window
}

export async function isAutostartEnabled(): Promise<boolean> {
  if (!isDesktop()) return false
  const { isEnabled } = await import('@tauri-apps/plugin-autostart')
  return isEnabled()
}

export async function setAutostartEnabled(on: boolean): Promise<void> {
  if (!isDesktop()) return
  const mod = await import('@tauri-apps/plugin-autostart')
  if (on) {
    await mod.enable()
  } else {
    await mod.disable()
  }
}

export async function notifyDesktop(title: string, body: string): Promise<void> {
  if (!isDesktop()) return
  try {
    const n = await import('@tauri-apps/plugin-notification')
    if (!(await n.isPermissionGranted())) {
      await n.requestPermission()
    }
    if (await n.isPermissionGranted()) {
      n.sendNotification({ title, body })
    }
  } catch {
    // notifications are best-effort; never break the game loop
  }
}

export interface UpdateStatus {
  available: boolean
  version: string | null
}

export async function checkForAppUpdate(): Promise<UpdateStatus> {
  if (!isDesktop()) return { available: false, version: null }
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const update = await check()
    if (!update) return { available: false, version: null }
    return { available: true, version: update.version }
  } catch {
    return { available: false, version: null }
  }
}

export async function installAppUpdate(): Promise<void> {
  if (!isDesktop()) return
  const { check } = await import('@tauri-apps/plugin-updater')
  const update = await check()
  if (!update) return
  await update.downloadAndInstall()
  const { relaunch } = await import('@tauri-apps/plugin-process')
  await relaunch()
}
