import { useState } from 'react'
import type { DoneInGoogle, FetchedGoogle } from '../../domain/google-tasks'
import { applyGoogle, fetchGoogle, planFetched, useGoogleSync, type SyncResult } from '../../state/google-sync'
import { syncCalendar } from '../../state/google-calendar'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { iconButton, buttonSmall } from '../../ui/styles'
import { Icon } from '../../ui/icons'
import { toast } from '../../ui/toast-store'

const plural = (n: number) => `${n} task${n === 1 ? '' : 's'}`

function describe(r: SyncResult): string {
  const parts = [r.added && `${r.added} added`, r.updated && `${r.updated} updated`, r.completed && `${r.completed} completed`].filter(Boolean)
  const text = parts.length > 0 ? `Google Tasks: ${parts.join(', ')}.` : 'Google Tasks: up to date.'
  return r.leftOver > 0 ? `${text} ${plural(r.leftOver)} left; press Sync again.` : text
}

interface Pending {
  fetched: FetchedGoogle
  /** New tasks to announce (first sync only). */
  adding: number
  done: DoneInGoogle[]
}

/**
 * "Sync Google" button; nothing until a client ID is set. Asks first before
 * the first import, and before tasks ticked off in Google grow fruits.
 */
export function GoogleSyncButton({ wide = false }: { wide?: boolean }) {
  const clientId = useGoogleSync((s) => s.clientId)
  const unsent = useGoogleSync((s) => s.unsent)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
    } catch (err) {
      toast({ text: err instanceof Error ? err.message : 'Google sync failed.', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const apply = async (fetched: FetchedGoogle, confirmed: ReadonlySet<string>) => {
    toast({ text: describe(await applyGoogle(fetched, confirmed)), tone: 'info' })
    if (!useGoogleSync.getState().calendar) return
    const changed = await syncCalendar()
    if (changed > 0) toast({ text: `Google Calendar: ${changed} event${changed === 1 ? '' : 's'} updated.`, tone: 'info' })
  }

  const sync = () =>
    run(async () => {
      const fetched = await fetchGoogle()
      const plan = planFetched(fetched)
      const adding = plan.firstSync ? plan.toAdd.length : 0
      if (adding === 0 && plan.done.length === 0) return apply(fetched, new Set())
      setSkipped(new Set())
      setPending({ fetched, adding, done: plan.done })
    })

  const confirm = () => {
    if (!pending) return
    const { fetched, done } = pending
    setPending(null)
    void run(() => apply(fetched, new Set(done.filter((d) => !skipped.has(d.key)).map((d) => d.key))))
  }

  if (!clientId) return null
  const text = `Sync Google${unsent > 0 ? ` (${unsent} to send)` : ''}`
  return (
    <>
      <button
        type="button"
        className={wide ? buttonSmall : `${iconButton} relative`}
        aria-label={busy ? 'Syncing…' : text}
        disabled={busy}
        onClick={() => void sync()}
        title={`${text}. Bring in new and changed Google tasks, and tick off there what you finished here`}
      >
        {wide ? (busy ? 'Syncing…' : text) : <Icon name="sync" className={`h-5 w-5 ${busy ? 'animate-spin' : ''}`} />}
        {!wide && unsent > 0 && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />}
      </button>
      {pending && (
        <ConfirmDialog
          title="Sync with Google Tasks?"
          summary={
            pending.adding > 0
              ? `This adds ${plural(pending.adding)} from Google. New tasks get difficulty 5, which you can change.`
              : `You ticked off ${plural(pending.done.length)} in Google.`
          }
          confirmLabel="Sync"
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        >
          {pending.done.length > 0 && (
            <fieldset className="text-sm text-stone-300">
              <legend className="mb-1">Done in Google. Complete here too, each growing a fruit:</legend>
              <div className="max-h-60 overflow-y-auto space-y-1">
                {pending.done.map((d) => (
                  <label key={d.key} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!skipped.has(d.key)}
                      onChange={(e) => {
                        const next = new Set(skipped)
                        if (e.target.checked) next.delete(d.key)
                        else next.add(d.key)
                        setSkipped(next)
                      }}
                    />
                    {d.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}
