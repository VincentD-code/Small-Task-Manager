import { useState } from 'react'
import { categoryKey, MAX_CATEGORY_NAME } from '../../domain/categories'
import { deleteCategory, moveCategoryToBoard, renameCategory } from '../../state/actions'
import { useCategories } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { fieldInput, fieldLabel } from '../../ui/styles'
import { MoveButtons, type MoveChoice } from './MoveButtons'

interface Props {
  /** The category to edit; null = make a new one. */
  name: string | null
  onClose: () => void
  moves?: readonly MoveChoice[]
  /** The open board ('' = all tasks): a new category belongs to it, and only its tasks move to another. */
  boardId?: string
}

const STAY = 'stay'

/** Make, rename, move or delete a category, from the board or the Category view. */
export function CategoryDialog({ name, onClose, moves, boardId = '' }: Props) {
  const addCategory = useTaskStore((s) => s.addCategory)
  const boards = useTaskStore((s) => s.boards)
  const [text, setText] = useState(name ?? '')
  /** Board to move to; STAY = none chosen. */
  const [to, setTo] = useState(STAY)
  const categories = useCategories()
  const same = categories.find((c) => categoryKey(c.name) === categoryKey(text) && (name === null || categoryKey(c.name) !== categoryKey(name)))

  const save = () => {
    if (!text.trim()) return
    if (name === null) addCategory(text, boardId)
    else {
      const saved = renameCategory(name, text)
      if (saved && to !== STAY) moveCategoryToBoard(saved, boardId, to)
    }
    onClose()
  }

  return (
    <ConfirmDialog
      title={name === null ? 'New category' : 'Edit category'}
      summary={name === null ? 'A category is a column here, and a label on its tasks everywhere.' : 'A new name changes on every task that has it. Deleting a category keeps its tasks.'}
      confirmLabel={name === null ? 'Create' : same ? 'Join them' : 'Save'}
      onConfirm={save}
      onCancel={onClose}
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div>
          <label htmlFor="category-name" className={fieldLabel}>
            Name
          </label>
          {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the dialog is only this field */}
          <input id="category-name" autoFocus value={text} maxLength={MAX_CATEGORY_NAME} onChange={(e) => setText(e.target.value)} className={fieldInput} placeholder="Physics, Health, Chores…" autoComplete="off" />
          {same && (
            <p role="status" className="mt-1 text-xs text-amber-300">
              {name === null ? `"${same.name}" already exists; its column will show here.` : `"${same.name}" already exists: the tasks of both will be in it.`}
            </p>
          )}
        </div>
        {name !== null && boards.length > 0 && (
          <div>
            <label htmlFor="category-board" className={fieldLabel}>
              Move it to a board, with {boardId ? 'its tasks from this one' : 'all its tasks'}
            </label>
            <select id="category-board" value={to} onChange={(e) => setTo(e.target.value)} className={fieldInput}>
              <option value={STAY}>Don't move it</option>
              {boards.filter((b) => b.id !== boardId).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
              {boardId && <option value="">No board</option>}
            </select>
          </div>
        )}
        {name !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {moves ? <MoveButtons moves={moves} /> : <span />}
            <button
              type="button"
              className="text-sm text-red-300 underline hover:text-red-200"
              onClick={() => {
                deleteCategory(name)
                onClose()
              }}
            >
              Delete this category
            </button>
          </div>
        )}
      </form>
    </ConfirmDialog>
  )
}
