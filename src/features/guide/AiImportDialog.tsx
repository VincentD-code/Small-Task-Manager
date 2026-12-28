import { useRef, useState } from 'react'
import { aiInstructions } from '../../domain/ai-import'
import { localDayKey } from '../../domain/dates'
import { parseTaskImport, type ParsedImport } from '../../domain/task-import'
import { MAX_JSON_FILE_BYTES } from '../../state/persist'
import { closeGuide } from '../../state/guide'
import { useCategories } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { buttonPrimary, buttonSmall, fieldInput } from '../../ui/styles'
import { toast } from '../../ui/toast-store'
import { ImportConfirm } from '../tasks/ImportConfirm'

const step = 'rounded-xl border border-stone-700 px-3 py-3 space-y-2'

/** Let an AI write a task list: instructions to copy, and a place for its answer. */
export default function AiImportDialog() {
  const categories = useCategories()
  const boards = useTaskStore((s) => s.boards)
  const instructions = aiInstructions({ today: localDayKey(new Date()), categories: categories.map((c) => c.name).filter(Boolean), boards: boards.map((b) => b.name) })
  const [copied, setCopied] = useState<boolean | null>(null)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [parsed, setParsed] = useState<ParsedImport | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const copy = () => {
    const write = navigator.clipboard ? navigator.clipboard.writeText(instructions) : Promise.reject(new Error('no clipboard'))
    write.then(
      () => setCopied(true),
      () => setCopied(false),
    )
  }

  const check = (text: string) => {
    const result = parseTaskImport(text)
    if (!result.ok) {
      setError(`${result.error} Tell the AI this, and ask it for the whole list again.`)
      return
    }
    setError(null)
    setParsed(result)
  }

  const checkFile = (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_JSON_FILE_BYTES) {
      setError('File too large (>20MB).')
      return
    }
    file.text().then(check, () => setError('The file could not be read.'))
  }

  if (parsed) {
    return (
      <ImportConfirm
        parsed={parsed}
        onDone={(text) => {
          toast({ text, tone: 'success' })
          closeGuide()
        }}
        // Back to the pasted answer, which is still there.
        onCancel={() => setParsed(null)}
      />
    )
  }

  return (
    <ConfirmDialog
      title="Import with an AI"
      summary="Let an AI chat such as Claude or ChatGPT turn a syllabus, an exam plan or a messy list into tasks for you."
      size="wide"
      confirmLabel=""
      hideConfirm
      cancelLabel="Close"
      onConfirm={closeGuide}
      onCancel={closeGuide}
    >
      <ol className="space-y-2 text-left text-sm text-stone-300">
        <li className={step}>
          <h3 className="font-medium text-stone-100">1. Copy the instructions</h3>
          <p>They tell the AI exactly how a task list has to look, and include the names of your categories and boards.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={copy} className={buttonPrimary}>
              Copy instructions
            </button>
            <span role="status" className="text-xs text-emerald-300">
              {copied === true && 'Copied.'}
              {copied === false && 'Your browser did not allow it. Open the text below, select it and copy it.'}
            </span>
          </div>
          <details open={copied === false}>
            <summary className="cursor-pointer text-stone-400 hover:text-stone-100">See the instructions and the format</summary>
            <textarea readOnly aria-label="Instructions for the AI" value={instructions} rows={10} onFocus={(e) => e.target.select()} className={`${fieldInput} font-mono text-xs`} />
          </details>
        </li>
        <li className={step}>
          <h3 className="font-medium text-stone-100">2. Give them to the AI</h3>
          <p>Paste them into a chat, then add what you need to do: type it, paste it, or attach the file. Say how much time you have per day and which days are free.</p>
        </li>
        <li className={step}>
          <h3 className="font-medium text-stone-100">3. Paste its answer here</h3>
          <textarea aria-label="The AI's answer" value={answer} rows={4} spellCheck={false} placeholder={'{ "format": "task-tree-tasks", …'} onChange={(e) => setAnswer(e.target.value)} className={`${fieldInput} font-mono text-xs`} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={answer.trim() === ''} onClick={() => check(answer)} className={`${buttonPrimary} disabled:opacity-50`}>
              Check the list
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className={buttonSmall}>
              It gave me a file
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json,.txt"
              className="hidden"
              aria-label="Task list file from the AI"
              onChange={(e) => {
                checkFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
          {error && <p role="alert" className="text-amber-300">{error}</p>}
          <p className="text-xs text-stone-400">You see what will be added before anything changes. If the AI sends a changed list later, import it the same way: tasks you have are updated, finished ones stay as they are.</p>
        </li>
      </ol>
    </ConfirmDialog>
  )
}
