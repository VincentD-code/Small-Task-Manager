import { useEffect, useRef, useState } from 'react'
import { subscribeLaunch, takeLaunchFiles } from '../../platform/pwa/launch'
import { MAX_JSON_FILE_BYTES } from '../../state/persist'
import { parseTaskImport, type ParsedImport } from '../../domain/task-import'
import { buttonSmall } from '../../ui/styles'
import { ImportConfirm } from './ImportConfirm'

interface Props {
  /** Shown in the header's role="alert" line. */
  onError: (message: string | null) => void
  /** Shown in the header's role="status" line. */
  onStatus: (message: string) => void
}

/**
 * Header "Import tasks" button + confirm dialog. Merge-only: adds and updates
 * tasks keyed by externalId; never touches the tree, fruits or achievements,
 * and never reloads the page (unlike Restore).
 */
export function ImportTasks({ onError, onStatus }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<ParsedImport | null>(null)

  const handleFile = (file: File | undefined) => {
    if (!file) return
    onError(null)
    if (file.size > MAX_JSON_FILE_BYTES) {
      onError('Import file too large (>20MB).')
      return
    }
    file
      .text()
      .then((text) => {
        const parsed = parseTaskImport(text)
        if (!parsed.ok) {
          onError(`Import failed: ${parsed.error}`)
          return
        }
        setPending(parsed)
      })
      .catch(() => onError('Import failed: the file could not be read.'))
  }

  // "Open with Hourwood" on a .json file goes through the same confirm step.
  const handleFileRef = useRef(handleFile)
  handleFileRef.current = handleFile
  useEffect(() => {
    const openLaunched = () => {
      const [file] = takeLaunchFiles()
      if (file) handleFileRef.current(file)
    }
    openLaunched()
    return subscribeLaunch(openLaunched)
  }, [])

  return (
    <>
      <button
        onClick={() => fileRef.current?.click()}
        aria-label="Import tasks from JSON"
        title="Add or update tasks from a task list file. Your tree and fruits are not touched."
        className={buttonSmall}
      >
        Import tasks
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Choose task list file"
        onChange={(e) => {
          handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {pending && (
        <ImportConfirm
          parsed={pending}
          onDone={(status) => {
            setPending(null)
            onStatus(status)
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  )
}
