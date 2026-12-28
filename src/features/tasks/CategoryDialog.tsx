import { useState } from 'react'
import { categoryKey, MAX_CATEGORY_NAME } from '../../domain/categories'
import { deleteCategory, renameCategory } from '../../state/actions'
import { useCategories } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { fieldInput, fieldLabel } from '../../ui/styles'
import { MoveButtons } from './MoveButtons'

interface Props {
  /** The category to edit; null = make a new one. */
  name: string | null
  onClose: () => void
  /** Called with the name after it was made or renamed. */
  onSaved?: (name: string) => void
  onMove?: (by: -1 | 1) => void
  canMoveLeft?: boolean
  canMoveRight?: boolean
}

/** Make, rename, move or delete a category, from the board or the Category view. */
export function CategoryDialog({ name, onClose, onSaved, onMove, canMoveLeft = false, canMoveRight = false }: Props) {
  const addCategory = useTaskStore((s) => s.addCategory)
  const [text, setText] = useState(name ?? '')
  const categories = useCategories()
  const same = categories.find((c) => categoryKey(c.name) === categoryKey(text) && (name === null || categoryKey(c.name) !== categoryKey(name)))

  const save = () => {
    if (!text.trim()) return
    const saved = name === null ? addCategory(text) : renameCategory(name, text)
    if (saved) onSaved?.(saved)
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
        {name !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {onMove ? <MoveButtons onMove={onMove} canMoveLeft={canMoveLeft} canMoveRight={canMoveRight} /> : <span />}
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
