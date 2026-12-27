import { useSyncExternalStore } from 'react'
import { isReadOnly, subscribeReadOnly } from '../state/persist'
import { buttonSmall } from '../ui/styles'

/** Shown when the saved data comes from a newer app version than this window. */
export function NewerDataNotice() {
  const show = useSyncExternalStore(subscribeReadOnly, isReadOnly, () => false)
  if (!show) return null
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-amber-700 bg-amber-950/40 px-6 py-3 text-sm text-amber-300">
      <span className="min-w-0 flex-1">
        A newer version of Task Tree saved your data. It is safe, but this window is out of date and saves nothing. Reload to update (you need to be online).
      </span>
      <button type="button" onClick={() => location.reload()} className={buttonSmall}>
        Reload
      </button>
    </div>
  )
}
