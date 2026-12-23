/**
 * In-app take-once intents: a request made in one place (a toast button)
 * and honoured by a screen that may not be mounted yet (the lazy Tree tab).
 */

type Listener = () => void

let seasonDialog = false
const listeners = new Set<Listener>()

/** Ask the Tree tab to open its new-season dialog. */
export function requestSeasonDialog(): void {
  seasonDialog = true
  for (const l of listeners) l()
}

/** True once per request. */
export function takeSeasonDialog(): boolean {
  const v = seasonDialog
  seasonDialog = false
  return v
}

export function subscribeIntents(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
