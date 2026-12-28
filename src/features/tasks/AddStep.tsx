import { useState } from 'react'
import { stepFromText, linesOf, stepsFromText } from '../../domain/typed-details'
import { useTaskStore } from '../../state/taskStore'
import { StepDetails } from './StepDetails'

/** A field for the next step, right on the task's row. Enter adds and stays; Escape or leaving it empty closes. */
export function AddStep({ taskId, taskName, onClose }: { taskId: string; taskName: string; onClose: () => void }) {
  const addSteps = useTaskStore((s) => s.addSteps)
  const [text, setText] = useState('')
  const typed = stepFromText(text, new Date())
  const add = (raw: string) => {
    addSteps(taskId, stepsFromText(raw, new Date()))
    setText('')
  }
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1">
      <input
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the user just asked for it
        autoFocus
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            if (typed) add(text)
          } else if (e.key === 'Escape') onClose()
        }}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text')
          if (linesOf(pasted).length < 2) return
          e.preventDefault()
          add(pasted)
        }}
        // What was typed counts, as in the editor.
        onBlur={() => {
          if (typed) add(text)
          onClose()
        }}
        aria-label={`New step for ${taskName}`}
        placeholder="Step, then Enter (friday 2h d6)"
        autoComplete="off"
        className="min-w-40 flex-1 rounded-lg border border-stone-600 bg-stone-900/70 px-2 py-1 text-sm text-stone-100"
      />
      {typed && <StepDetails step={typed} />}
    </div>
  )
}
