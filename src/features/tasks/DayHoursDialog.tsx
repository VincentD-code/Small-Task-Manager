import { useState } from 'react'
import type { SkyHours } from '../../domain/sky'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { DayHoursFields } from '../../ui/DayHoursFields'

/** Opened from the sun or the moon in the calendar. */
export function DayHoursDialog({ hours, field, onSave, onClose }: { hours: SkyHours; field: 'sun' | 'moon'; onSave: (hours: SkyHours) => void; onClose: () => void }) {
  const [next, setNext] = useState<SkyHours | null>(hours)
  const save = () => {
    if (!next) return
    onSave(next)
    onClose()
  }
  return (
    <ConfirmDialog title="Your day" summary="The sun marks when you get up, the moon when you go to sleep. The sky behind your tree follows them too." confirmLabel="Save" onConfirm={save} onCancel={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <DayHoursFields initial={hours} onChange={setNext} focusOn={field} />
        {/* Enter in a time field saves. */}
        <button type="submit" hidden aria-label="Save" />
      </form>
    </ConfirmDialog>
  )
}
