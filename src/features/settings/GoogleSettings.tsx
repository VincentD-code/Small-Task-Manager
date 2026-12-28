import { useState } from 'react'
import { disconnectGoogle, setGoogleClientId, useGoogleSync } from '../../state/google-sync'
import { setCalendarOn } from '../../state/google-calendar'
import { buttonSmall, fieldInput, fieldLabel, toggleSmall } from '../../ui/styles'
import { toast } from '../../ui/toast-store'
import { GoogleSyncButton } from '../tasks/GoogleSync'

const GUIDE = 'https://github.com/VincentD-code/Small-Task-Manager/blob/main/docs/google-tasks-setup.md'

/** Set up, run and disconnect the Google Tasks sync. */
export function GoogleSettings() {
  const clientId = useGoogleSync((s) => s.clientId)
  const calendar = useGoogleSync((s) => s.calendar)
  const [draft, setDraft] = useState('')

  if (clientId) {
    return (
      <>
        <p className="text-xs text-stone-400">
          Sync brings in new and changed Google tasks. Finishing one here ticks it off in Google. No task is ever deleted on
          either side, and tasks you create here stay here.
        </p>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-stone-200">Google Calendar</p>
            <p className="text-xs text-stone-400">
              Tasks with a due date appear in a separate Hourwood calendar, and your own events show in the Calendar view. Your
              own calendars are only read, never changed. Press Sync after turning this on.
            </p>
          </div>
          <button type="button" role="switch" aria-checked={calendar} aria-label="Google Calendar" onClick={() => setCalendarOn(!calendar)} className={toggleSmall(calendar)}>
            {calendar ? 'On' : 'Off'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <GoogleSyncButton wide />
          <button
            type="button"
            className={buttonSmall}
            onClick={() => {
              disconnectGoogle()
              toast({ text: 'Disconnected from Google Tasks. Your tasks stay.', tone: 'info' })
            }}
          >
            Disconnect
          </button>
        </div>
      </>
    )
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!setGoogleClientId(draft)) toast({ text: 'That is not a client ID. It ends in .apps.googleusercontent.com', tone: 'error' })
      }}
    >
      <p className="text-xs text-stone-400">
        Bring your Google tasks in and tick them off in Google by finishing them here. It needs a free client ID of your own,
        once:{' '}
        <a href={GUIDE} target="_blank" rel="noreferrer" className="underline text-emerald-300">
          setup steps
        </a>
        .
      </p>
      <label className={fieldLabel}>
        Google client ID
        <input
          className={fieldInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="….apps.googleusercontent.com"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <button type="submit" className={buttonSmall}>
        Save
      </button>
    </form>
  )
}
