import { flushSync } from 'react-dom'
import { prefersReducedMotion } from '../platform/motion'

/**
 * Run a change so the browser glides from the old layout to the new one
 * (View Transitions). Elsewhere, and with reduced motion, it just happens.
 */
export function withTransition(change: () => void): void {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion() || document.hidden) {
    change()
    return
  }
  const t = document.startViewTransition(() => flushSync(change))
  // A newer change skips this one's animation; the change itself still runs.
  t.ready.catch(() => undefined)
  t.finished.catch(() => undefined)
}
