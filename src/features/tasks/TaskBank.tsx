import { useEffect, useMemo, useRef, useState } from 'react'
import { bankKey, searchBank, type BankItem } from '../../domain/task-bank'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { estimateLabel, isActive } from '../../domain/task-dates'
import { addFromBank, removeFromBank } from '../../state/actions'
import { useTaskBank } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { buttonSmall, fieldInput } from '../../ui/styles'

const AT_ONCE = 50

function details(i: BankItem): string {
  const last = new Date(i.lastDone).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  return [i.times > 1 ? `Done ${i.times} times, last ${last}` : `Done ${last}`, i.category, estimateLabel(i.minutes), i.steps.length > 0 && `${i.steps.length} step${i.steps.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')
}

/** Everything done before, to add again. `boardId` is where it goes; '' = the board it was on. */
export function TaskBank({ boardId, onClose }: { boardId: string; onClose: () => void }) {
  const items = useTaskBank()
  const tasks = useTaskStore((s) => s.tasks)
  const [text, setText] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  // The dialog puts the focus on Close; this one is for searching.
  useEffect(() => searchRef.current?.focus(), [])
  const [shown, setShown] = useState(AT_ONCE)
  const found = useMemo(() => searchBank(items, text), [items, text])
  const open = useMemo(() => new Set(tasks.filter(isActive).map((t) => bankKey(t.name))), [tasks])
  return (
    <ConfirmDialog title="Task bank" summary="Everything you have finished. Add one again with its details and fresh steps." size="wide" confirmLabel="" hideConfirm cancelLabel="Close" onConfirm={onClose} onCancel={onClose}>
      <input ref={searchRef} type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search the task bank" placeholder="Search by name, category or step" className={fieldInput} />
      {found.length === 0 ? (
        <p className="py-6 text-center text-sm text-stone-400">{items.length === 0 ? 'Empty so far. Tasks you finish are kept here.' : 'Nothing in the bank matches.'}</p>
      ) : (
        <ul aria-label="Finished before" className="max-h-[50vh] divide-y divide-stone-700/50 overflow-y-auto">
          {found.slice(0, shown).map((i) => (
            <li key={bankKey(i.name)} className="flex items-center gap-2 py-2 pr-1 text-sm">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: spectrumFor(i.difficulty).css }} />
              <span className="min-w-0 flex-1 break-words text-stone-100">
                {i.name}
                <span className="block text-xs text-stone-400">{details(i)}</span>
              </span>
              {open.has(bankKey(i.name)) ? (
                <span className="text-xs text-stone-400">On your list</span>
              ) : (
                <button type="button" className={buttonSmall} aria-label={`Add ${i.name}`} onClick={() => addFromBank(i, boardId)}>
                  Add
                </button>
              )}
              <button type="button" className={buttonSmall} aria-label={`Remove ${i.name} from the bank`} title="Remove from the bank; its fruits stay" onClick={() => removeFromBank(i)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {found.length > shown && (
        <button type="button" className={`${buttonSmall} w-full`} onClick={() => setShown(shown + AT_ONCE)}>
          Show {Math.min(AT_ONCE, found.length - shown)} more of {found.length - shown}
        </button>
      )}
    </ConfirmDialog>
  )
}
