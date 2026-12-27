import { useState } from 'react'
import type { Task } from '../../domain/types'
import { CLAUDE_QUIZ, linksOfCategory, makeStudyLink, MAX_LINK_LABEL, MAX_STUDY_LINKS, type StudyLink } from '../../domain/study-links'
import { useTaskStore } from '../../state/taskStore'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { buttonPrimary, buttonSmall, fieldInput, fieldLabel, sectionHeading } from '../../ui/styles'

function LinkList({ heading, links, onRemove }: { heading: string; links: readonly StudyLink[]; onRemove: (link: StudyLink) => void }) {
  if (links.length === 0) return null
  return (
    <section>
      <h3 className={sectionHeading}>{heading}</h3>
      <ul className="space-y-1">
        {links.map((link) => (
          <li key={link.url} className="flex items-center gap-2 text-sm">
            <span className="flex-shrink-0 text-stone-200">{link.label}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-stone-400" title={link.url}>{link.url}</span>
            <button type="button" className={buttonSmall} aria-label={`Remove ${link.label}`} onClick={() => onRemove(link)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Edit what a task is studied with. Changes are saved at once. */
export function StudyLinksDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const categoryLinks = useTaskStore((s) => s.categoryLinks)
  const setTaskLinks = useTaskStore((s) => s.setTaskLinks)
  const setCategoryLinks = useTaskStore((s) => s.setCategoryLinks)
  const category = task.category.trim()
  const shared = linksOfCategory(categoryLinks, category)
  const [label, setLabel] = useState('')
  const [address, setAddress] = useState('')
  const [forCategory, setForCategory] = useState(category !== '')
  const [error, setError] = useState('')

  const add = (link: StudyLink | null): boolean => {
    const list = forCategory ? shared : task.links
    if (!link) setError('Use a web address, or a file or folder path such as C:\\code\\lab.')
    else if (list.some((l) => l.url === link.url)) setError('That link is already in the list.')
    else if (list.length >= MAX_STUDY_LINKS) setError(`A list holds ${MAX_STUDY_LINKS} links. Remove one first.`)
    else {
      if (forCategory) setCategoryLinks(category, [...list, link])
      else setTaskLinks(task.id, [...list, link])
      setError('')
      return true
    }
    return false
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!add(makeStudyLink(label, address))) return
    setLabel('')
    setAddress('')
  }

  return (
    <ConfirmDialog
      title={`Study with · ${task.name}`}
      summary="These open from the bar during a focus session."
      confirmLabel=""
      hideConfirm
      cancelLabel="Close"
      size="wide"
      onConfirm={onClose}
      onCancel={onClose}
    >
      <LinkList heading="This task" links={task.links} onRemove={(link) => setTaskLinks(task.id, task.links.filter((l) => l.url !== link.url))} />
      <LinkList heading={`All ${category} tasks`} links={shared} onRemove={(link) => setCategoryLinks(category, shared.filter((l) => l.url !== link.url))} />
      <form onSubmit={submit} className="space-y-3">
        <label className={fieldLabel}>
          Web address, file or folder
          <input className={fieldInput} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="moodle.example.org or C:\code\lab" />
        </label>
        <p className="text-xs text-stone-400">Files and folders open in VS Code.</p>
        <label className={fieldLabel}>
          Name (optional)
          <input className={fieldInput} value={label} maxLength={MAX_LINK_LABEL} onChange={(e) => setLabel(e.target.value)} />
        </label>
        {category && (
          <label className="flex items-center gap-2 text-sm text-stone-300">
            <input type="checkbox" className="accent-emerald-600" checked={forCategory} onChange={(e) => setForCategory(e.target.checked)} />
            For all {category} tasks
          </label>
        )}
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={buttonPrimary}>Add</button>
          <button type="button" className={buttonSmall} onClick={() => add(CLAUDE_QUIZ)} title="Opens a new Claude chat with a prompt to quiz you on the task">
            Add "{CLAUDE_QUIZ.label}"
          </button>
        </div>
      </form>
    </ConfirmDialog>
  )
}
