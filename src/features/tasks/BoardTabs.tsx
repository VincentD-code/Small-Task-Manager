import { useState } from 'react'
import { MAX_BOARD_NAME, MAX_BOARDS } from '../../domain/board'
import { isActive } from '../../domain/task-dates'
import { createBoard, deleteBoard } from '../../state/actions'
import { useCategories } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { fieldInput, fieldLabel, iconButton } from '../../ui/styles'
import { Icon } from '../../ui/icons'
import { MoveButtons } from './MoveButtons'

interface Props {
  /** '' = every task. */
  current: string
  onOpen: (id: string) => void
  /** A card or a category is being dragged: tabs take it. */
  dragging: boolean
  onDropOn: (boardId: string) => void
}

/** The row of boards: All, the user's own, and New board. */
export function BoardTabs({ current, onOpen, dragging, onDropOn }: Props) {
  const boards = useTaskStore((s) => s.boards)
  const tasks = useTaskStore((s) => s.tasks)
  const moveBoard = useTaskStore((s) => s.moveBoard)
  const categories = useCategories()
  const renameBoard = useTaskStore((s) => s.renameBoard)
  const [editing, setEditing] = useState<'new' | 'rename' | null>(null)
  const [name, setName] = useState('')
  const [from, setFrom] = useState('')
  const [over, setOver] = useState<string | null>(null)
  const open = tasks.filter(isActive)
  const at = boards.findIndex((b) => b.id === current)
  const board = boards[at] as (typeof boards)[number] | undefined

  const start = (what: 'new' | 'rename') => {
    setName(what === 'rename' ? (board?.name ?? '') : '')
    setFrom('')
    setEditing(what)
  }
  const save = () => {
    if (!name.trim()) return
    if (editing === 'rename') renameBoard(current, name)
    else {
      const id = createBoard(name, from)
      if (id) onOpen(id)
    }
    setEditing(null)
  }

  return (
    <div data-tour="boards" className="flex min-w-0 items-center gap-1">
      <div role="group" aria-label="Boards" className="glass flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full p-1 text-sm [scrollbar-width:none]">
        {[{ id: '', name: 'All' }, ...boards].map((b) => {
          const count = b.id === '' ? open.length : open.filter((t) => t.boardId === b.id).length
          return (
            <button
              key={b.id || 'all'}
              type="button"
              aria-pressed={current === b.id}
              onClick={() => onOpen(b.id)}
              // Entering answers too: a quick flick drops before the first dragover.
              onDragEnter={(e) => dragging && e.preventDefault()}
              onDragOver={(e) => {
                if (!dragging) return
                e.preventDefault()
                setOver(b.id)
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault()
                setOver(null)
                if (dragging) onDropOn(b.id)
              }}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 transition-colors ${current === b.id ? 'bg-stone-700 text-stone-50' : 'text-stone-300 hover:text-stone-50'} ${over === b.id ? 'ring-2 ring-emerald-500' : ''}`}
            >
              {b.name}
              <span className="text-xs tabular-nums text-stone-400">{count}</span>
            </button>
          )
        })}
      </div>
      <div className="glass flex shrink-0 items-center rounded-full p-0.5">
        {boards.length < MAX_BOARDS && (
          <button type="button" className={iconButton} aria-label="New board" title="New board" onClick={() => start('new')}>
            <Icon name="plus" />
          </button>
        )}
        {board && (
          <button type="button" className={iconButton} aria-label={`Edit board ${board.name}`} title="Rename, move or delete this board" onClick={() => start('rename')}>
            <Icon name="settings" />
          </button>
        )}
      </div>
      {editing && (
        <ConfirmDialog
          title={editing === 'new' ? 'New board' : 'Edit board'}
          summary={editing === 'new' ? 'A board has its own Seeds, Growing and Harvest. Everything still grows the same tree.' : 'Deleting a board keeps its tasks.'}
          confirmLabel={editing === 'new' ? 'Create' : 'Save'}
          onConfirm={save}
          onCancel={() => setEditing(null)}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <div>
              <label htmlFor="board-name" className={fieldLabel}>
                Name
              </label>
              {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the dialog is only this field */}
              <input id="board-name" autoFocus value={name} maxLength={MAX_BOARD_NAME} onChange={(e) => setName(e.target.value)} className={fieldInput} placeholder="Exams, Home, Summer job…" autoComplete="off" />
            </div>
            {editing === 'new' && categories.length > 0 && (
              <div>
                <label htmlFor="board-from" className={fieldLabel}>
                  Start with the tasks of a category
                </label>
                <select id="board-from" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldInput}>
                  <option value="">None, an empty board</option>
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.active})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {editing === 'rename' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
              <MoveButtons
                moves={[
                  { label: '← Move left', run: at > 0 ? () => moveBoard(current, -1) : null },
                  { label: 'Move right →', run: at < boards.length - 1 ? () => moveBoard(current, 1) : null },
                ]}
              />
              <button
                type="button"
                className="text-sm text-red-300 underline hover:text-red-200"
                onClick={() => {
                  deleteBoard(current)
                  onOpen('')
                  setEditing(null)
                }}
              >
                Delete this board
              </button>
              </div>
            )}
          </form>
        </ConfirmDialog>
      )}
    </div>
  )
}
