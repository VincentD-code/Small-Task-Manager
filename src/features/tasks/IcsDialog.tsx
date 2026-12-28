import { useRef, useState } from 'react'
import { importIcs, removeIcsCalendar, useIcsCalendars } from '../../state/ics-calendars'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { buttonPrimary } from '../../ui/styles'

const importedOn = (iso: string) => (Number.isNaN(Date.parse(iso)) ? '' : `, imported ${new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`)

/** Import calendar files, and see or remove the imported calendars. */
export function IcsDialog({ onClose }: { onClose: () => void }) {
  const calendars = useIcsCalendars((s) => s.calendars)
  const fileRef = useRef<HTMLInputElement>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const add = async (files: File[]) => {
    setBusy(true)
    const failed: string[] = []
    // One after the other: each adds to the list the last one left.
    for (const f of files) {
      const error = await importIcs(f)
      if (error) failed.push(error)
    }
    setErrors(failed)
    setBusy(false)
  }

  return (
    <ConfirmDialog
      title="Calendars from files"
      summary="Show events from Apple Calendar or another app here. They are read-only and don't update by themselves: import the file again and it replaces the old one."
      confirmLabel=""
      hideConfirm
      cancelLabel="Close"
      onConfirm={onClose}
      onCancel={onClose}
    >
      <div className="space-y-3 text-sm text-stone-300">
        {calendars.length > 0 && (
          <ul aria-label="Imported calendars" className="max-h-52 space-y-1 overflow-y-auto">
            {calendars.map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-lg bg-stone-800/60 px-2 py-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-stone-100">{c.name}</span>
                  <span className="text-xs text-stone-400">
                    {c.count} event{c.count === 1 ? '' : 's'}
                    {importedOn(c.importedAt)}
                  </span>
                </span>
                <button type="button" onClick={() => removeIcsCalendar(c.id)} aria-label={`Remove calendar ${c.name}`} className="shrink-0 rounded-full px-2 py-1 text-xs text-stone-300 hover:bg-stone-700 hover:text-stone-50">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={buttonPrimary}>
          {busy ? 'Reading…' : 'Choose .ics file'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".ics,text/calendar"
          multiple
          className="hidden"
          aria-label="Calendar files"
          onChange={(e) => {
            void add([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
        {errors.length > 0 && (
          <p role="alert" className="whitespace-pre-line text-amber-300">
            {errors.join('\n')}
          </p>
        )}
        <details>
          <summary className="cursor-pointer text-stone-100">How do I get the file from Apple?</summary>
          <p className="mt-1">On a Mac: open Calendar, click a calendar in the list, then File, Export, Export…</p>
          <p className="mt-1">With only an iPhone there is no export. You can make the calendar public for a moment, copy its link, open it in a browser with https:// in place of webcal://, and turn public off again.</p>
        </details>
      </div>
    </ConfirmDialog>
  )
}
