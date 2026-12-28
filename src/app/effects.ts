import { emit, on } from '../platform/events'
import { requestSeasonDialog } from '../platform/intents'
import { completionNotes, fanfareNotes, focusNotes, play, seasonNotes } from '../platform/sound'
import { notifyFocusDone } from '../platform/notify'
import { completeTask } from '../state/actions'
import { spectrumFor } from '../domain/difficulty-spectrum'
import { estimateLabel } from '../domain/task-dates'
import { toast, useToastStore } from '../ui/toast-store'

/** A finished tree offers the next season. */
function worldTreePrompt(): void {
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

/**
 * How events look and sound: toasts and chimes (the tree itself shows new
 * growth, fruits and sparks when it is next on screen). Installed
 * once at boot (main.tsx); returns an uninstall for tests.
 */
export function installEffects(): () => void {
  let warnedSave = false
  // The "Focus complete" toast goes once its task is done another way.
  let focusToast: { taskId: string; id: number } | null = null
  const offs = [
    on('fruit-rooted', ({ taskId, taskName, difficulty, growth, fromSteps, reachedWorldTree, returns, undo }) => {
      if (focusToast?.taskId === taskId) useToastStore.getState().dismiss(focusToast.id)
      const spec = spectrumFor(difficulty)
      toast({ text: `${taskName} rooted on the tree (+${growth - fromSteps} growth${fromSteps > 0 ? `, ${growth} with its steps` : ''})${returns ? `, ${returns}` : ''}`, tone: 'success', swatch: spec.css, action: { label: 'Undo', run: undo } })
      play(completionNotes(difficulty))
      // Season prompt (review I-G2): a finished tree offers the next season.
      if (reachedWorldTree) {
        worldTreePrompt()
      }
    }),
    on('world-tree-reached', worldTreePrompt),
    on('focus-finished', ({ taskId, taskName, minutes }) => {
      const id = toast({ text: `Focus complete: ${estimateLabel(minutes)} on ${taskName}. Take a short break.`, tone: 'success', ms: 15_000, action: { label: 'Task done', run: () => void completeTask(taskId) } })
      focusToast = { taskId, id }
      play(focusNotes())
      void notifyFocusDone(taskName, minutes)
    }),
    on('tasks-undoable', ({ text, undo }) => toast({ text, tone: 'info', action: { label: 'Undo', run: undo } })),
    on('season-started', () => play(seasonNotes())),
    on('unlocked', ({ kind, text }) => {
      toast({ text, tone: kind === 'scene' ? 'species' : kind })
      play(fanfareNotes())
    }),
    on('update-ready', ({ apply }) =>
      toast({ text: 'A new version of Hourwood is ready.', tone: 'info', ms: 120_000, action: { label: 'Reload', run: apply } }),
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
