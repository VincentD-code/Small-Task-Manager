import { emit, on } from '../platform/events'
import { requestSeasonDialog } from '../platform/intents'
import { completionNotes, fanfareNotes, play, seasonNotes } from '../platform/sound'
import { dispatchCompletionBurst } from '../engine/render/particles'
import { hueToHex, spectrumFor } from '../domain/difficulty-spectrum'
import { toast } from '../ui/toast-store'

/**
 * How events look and sound: toasts, chimes, particle bursts. Installed
 * once at boot (main.tsx); returns an uninstall for tests.
 */
export function installEffects(): () => void {
  let warnedSave = false
  const offs = [
    on('fruit-rooted', ({ taskName, difficulty, worldTree, reachedWorldTree, undo }) => {
      const spec = spectrumFor(difficulty)
      toast({ text: `${taskName} rooted on the tree`, tone: 'success', swatch: spec.css, action: { label: 'Undo', run: undo } })
      play(completionNotes(difficulty))
      // Hard tasks burst in their own colour; a finished World Tree always celebrates.
      if (spec.glow) dispatchCompletionBurst([hueToHex(spec.hue), 0xffffff])
      else if (worldTree) dispatchCompletionBurst()
      // Season prompt (review I-G2): a finished tree offers the next season.
      if (reachedWorldTree) {
        play(fanfareNotes())
        toast({
          text: 'World Tree! This season is complete. Plant the next one when you are ready.',
          tone: 'achievement',
          ms: 20_000,
          action: {
            label: 'Plant next season',
            run: () => {
              requestSeasonDialog()
              emit('show-tab', { tab: 'tree' })
            },
          },
        })
      }
    }),
    on('tasks-undoable', ({ text, undo }) => toast({ text, tone: 'info', action: { label: 'Undo', run: undo } })),
    on('season-started', () => play(seasonNotes())),
    on('unlocked', ({ kind, text }) => {
      toast({ text, tone: kind })
      play(fanfareNotes())
    }),
    on('update-ready', ({ apply }) =>
      toast({ text: 'A new version of Task Tree is ready.', tone: 'info', ms: 120_000, action: { label: 'Reload', run: apply } }),
    ),
    // Say it once per session: every later write would fail the same way.
    on('storage-failed', () => {
      if (warnedSave) return
      warnedSave = true
      toast({ text: "Couldn't save your progress (storage full or blocked). Download a Backup to keep it safe.", tone: 'error' })
    }),
  ]
  return () => offs.forEach((off) => off())
}
