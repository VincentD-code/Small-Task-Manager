import { SOURCE_LABEL } from '../../domain/estimates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { bankKey } from '../../domain/task-bank'
import { estimateLabel } from '../../domain/task-dates'
import { chipOff, chipOn } from '../../ui/styles'
import type { TaskEntry } from './use-task-entry'

const stepCount = (n: number) => n > 0 && `${n} step${n === 1 ? '' : 's'}`

/** Tasks done before that match what is being typed. */
export function EntryOffers({ entry: { offers, at, listId, pick } }: { entry: TaskEntry }) {
  if (offers.length === 0) return null
  return (
    <div id={listId} role="listbox" aria-label="Done before" className="mx-2 mb-1 overflow-hidden rounded-2xl border border-stone-700 bg-stone-900/70 py-1 text-sm">
      {offers.map((o, i) => (
        // The field keeps the focus: arrows and Enter are its keyboard path.
        // oxlint-disable-next-line jsx-a11y/click-events-have-key-events
        <div
          key={bankKey(o.name)}
          id={`${listId}-${i}`}
          role="option"
          tabIndex={-1}
          aria-selected={i === at}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => pick(o)}
          className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-stone-100 hover:bg-stone-700/60 ${i === at ? 'bg-stone-700/60' : ''}`}
        >
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: spectrumFor(o.difficulty).css }} />
          <span className="min-w-0 flex-1 truncate">{o.name}</span>
          <span className="shrink-0 text-xs text-stone-400">{[o.category, estimateLabel(o.minutes), stepCount(o.steps.length)].filter(Boolean).join(' · ') || 'done before'}</span>
        </div>
      ))}
    </div>
  )
}

/** What was understood, and what is suggested, under the field. */
export function EntryHints({ entry }: { entry: TaskEntry }) {
  const { chips, from, suggestion, steps, parsed, withSteps } = entry
  if (chips.length === 0 && !from && !suggestion && steps.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-stone-400" aria-live="polite">
      <span className="sr-only">Understood:</span>
      {chips.map((c) => (
        <span key={c} className="px-2 py-0.5 rounded-full bg-stone-900 border border-stone-700 text-stone-300">
          {c}
        </span>
      ))}
      {from && (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600 bg-emerald-900/50 py-0.5 pl-2 pr-1 text-emerald-100">
          {['Like last time', !parsed.category && from.category, parsed.estimatedTime === null && estimateLabel(from.minutes), stepCount(from.steps.length)].filter(Boolean).join(' · ')}
          <button type="button" aria-label="Don't use its details" title="Don't use its details" onClick={entry.unpick} className="h-4 w-4 rounded-full leading-none hover:bg-emerald-800">
            ×
          </button>
        </span>
      )}
      {suggestion && (
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-emerald-600 bg-emerald-900/30 py-0.5 pl-2 pr-1 text-emerald-100">
          About {estimateLabel(suggestion.minutes)}, {SOURCE_LABEL[suggestion.source]}
          <button type="button" aria-label="Don't use this time" title="Don't use this time" onClick={entry.declineTime} className="h-4 w-4 rounded-full leading-none hover:bg-emerald-800">
            ×
          </button>
        </span>
      )}
      {steps.length > 0 && (
        <button type="button" aria-pressed={withSteps} title={steps.join(' · ')} onClick={entry.toggleSteps} className={withSteps ? chipOn : chipOff}>
          {withSteps ? `${steps.length} steps added` : `+ ${steps.length} steps`}
        </button>
      )}
    </div>
  )
}
