import { lazy, Suspense } from 'react'
import { openHelp, useGuide } from '../../state/guide'

// Opened now and then, so not part of the first load.
const HelpDialog = lazy(() => import('./HelpDialog'))
const AiImportDialog = lazy(() => import('./AiImportDialog'))
const Tour = lazy(() => import('./Tour'))

/** The Help button in the header, with what it opens. A dot until it was used once. */
export function Guide() {
  const open = useGuide((s) => s.open)
  const seen = useGuide((s) => s.seen)
  return (
    <>
      <button type="button" data-tour="help" onClick={openHelp} aria-label="Help" title="Help and tour" className="glass relative inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-200 hover:text-stone-50">
        <span aria-hidden="true" className="text-base font-semibold">?</span>
        {!seen && <span aria-hidden="true" className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500" />}
      </button>
      <Suspense fallback={null}>
        {open === 'help' && <HelpDialog />}
        {open === 'import' && <AiImportDialog />}
        {open === 'tour' && <Tour />}
      </Suspense>
    </>
  )
}
