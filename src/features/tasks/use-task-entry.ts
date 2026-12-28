import { useId, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { boardOfCategory } from '../../domain/categories'
import { dayKeyToDate } from '../../domain/dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { parseQuickAdd, quickTaskInput, type QuickParse } from '../../domain/quick-parse'
import { repeatLabel } from '../../domain/recurrence'
import { bankKey, suggestFromBank, type BankItem } from '../../domain/task-bank'
import { estimateLabel, isActive } from '../../domain/task-dates'
import { newFieldSubtaskId } from '../../domain/task-fields'
import { linesOf } from '../../domain/typed-details'
import type { Difficulty, NewTaskInput } from '../../domain/types'
import { useCategories, useSuggestTime, useTaskBank } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'

/** What the parser understood, as short chips. */
function understood(p: QuickParse, boardName: string | undefined): string[] {
  const out: string[] = []
  if (p.dueDay) out.push(`Due ${dayKeyToDate(p.dueDay).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`)
  const est = p.estimatedTime !== null ? estimateLabel(p.estimatedTime) : null
  if (est) out.push(est)
  if (p.difficulty) out.push(`D${p.difficulty} · ${spectrumFor(p.difficulty).name}`)
  const rep = repeatLabel(p)
  if (rep) out.push(rep)
  if (p.category) out.push(p.category)
  if (boardName) out.push(`Board: ${boardName}`)
  return out
}

/**
 * Typing a new task: the one way it works in quick add, a board column and the
 * Focus tab. Reads details from the text, offers tasks done before, suggests
 * a time and steps. `boardId` is where it goes unless it says otherwise.
 */
export function useTaskEntry({ boardId = '', onPasteMany }: { boardId?: string; onPasteMany?: (inputs: NewTaskInput[]) => void } = {}) {
  const [text, setTextState] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>(5)
  /** The name whose suggested time was turned down. */
  const [declined, setDeclined] = useState<string | null>(null)
  const [withSteps, setWithSteps] = useState(false)
  /** A task from the bank whose details the new one gets, and the difficulty from before it was picked. */
  const [picked, setPicked] = useState<{ item: BankItem; difficulty: Difficulty } | null>(null)
  /** The highlighted offer (-1 = none), and the text its offers were closed for. */
  const [at, setAt] = useState(-1)
  const [closedFor, setClosedFor] = useState<string | null>(null)
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const bank = useTaskBank()
  const suggestTime = useSuggestTime()
  const tasks = useTaskStore((s) => s.tasks)
  const boards = useTaskStore((s) => s.boards)
  const kept = useTaskStore((s) => s.categories)
  const categories = useCategories()
  const known = useMemo(() => categories.map((c) => c.name), [categories])
  const parsed = useMemo(() => parseQuickAdd(text, new Date(), known, boards), [text, known, boards])
  // It holds as long as the name does.
  const from = picked && bankKey(parsed.name) === bankKey(picked.item.name) ? picked.item : null
  const onList = useMemo(() => new Set(tasks.filter(isActive).map((t) => bankKey(t.name))), [tasks])
  const offers = useMemo(() => (from || closedFor === text ? [] : suggestFromBank(bank, parsed.name, onList)), [from, closedFor, text, bank, parsed.name, onList])
  const guess = useMemo(() => (parsed.name && parsed.estimatedTime === null && !from?.minutes ? suggestTime(parsed.name) : null), [parsed, suggestTime, from])
  const suggestion = guess && declined !== parsed.name ? guess : null
  const steps = from?.steps.length ? [] : (guess?.steps ?? [])
  const boardFor = (p: QuickParse, category: string, other = '') => p.boardId ?? (boardId || other || boardOfCategory(kept, category))
  const goesTo = boardFor(parsed, parsed.category ?? from?.category ?? '', from?.boardId)
  const chips = understood(parsed, text !== '' ? boards.find((b) => b.id === goesTo)?.name : undefined)

  const setText = (next: string) => {
    setTextState(next)
    setAt(-1)
  }

  const reset = () => {
    setText('')
    if (picked) setDifficulty(picked.difficulty)
    setPicked(null)
    setClosedFor(null)
    setDeclined(null)
    setWithSteps(false)
  }

  const pick = (item: BankItem) => {
    // Quoted when a word of the name would be read as a detail ("Friday review").
    const plain = parseQuickAdd(item.name, new Date(), known, boards).name === item.name
    setText(`${plain ? item.name : `"${item.name.replaceAll('"', '')}"`} `)
    setPicked({ item, difficulty: picked?.difficulty ?? difficulty })
    setDifficulty(item.difficulty)
    inputRef.current?.focus()
  }

  return {
    text,
    setText,
    parsed,
    /** What it will be: typed, or chosen. */
    difficulty: parsed.difficulty ?? difficulty,
    setDifficulty,
    /** Minutes it will take as far as anyone knows; 0 = unknown. */
    minutes: parsed.estimatedTime ?? (from?.minutes || (suggestion?.minutes ?? 0)),
    boards,
    chips,
    from,
    unpick: () => {
      if (picked) setDifficulty(picked.difficulty)
      setPicked(null)
      setClosedFor(text)
    },
    suggestion,
    declineTime: () => setDeclined(parsed.name),
    steps,
    withSteps,
    toggleSteps: () => setWithSteps(!withSteps),
    offers,
    at,
    pick,
    listId,
    inputRef,
    reset,
    /** The new task, and an empty field again; null without a name. `minutes`: its time unless one was typed. */
    take: (minutes?: number): NewTaskInput | null => {
      if (!parsed.name) return null
      const input = { ...quickTaskInput(parsed, difficulty, minutes ?? (from?.minutes || (suggestion?.minutes ?? 0))), boardId: goesTo }
      if (from) {
        input.description = from.description
        input.category = parsed.category ?? from.category
        input.subtasks = from.steps.map((s) => ({ ...s, id: newFieldSubtaskId(), isCompleted: false }))
      }
      if (withSteps && steps.length > 0) input.subtasks = steps.map((name) => ({ id: newFieldSubtaskId(), name, isCompleted: false }))
      reset()
      return input
    },
    /** For the text field; its label and look are the caller's. */
    field: {
      ref: inputRef,
      type: 'text',
      value: text,
      onChange: (e: { target: { value: string } }) => setText(e.target.value),
      onKeyDown: (e: KeyboardEvent) => {
        if (offers.length === 0 || e.nativeEvent.isComposing) return
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const count = offers.length + 1
          setAt(((at + 1 + (e.key === 'ArrowDown' ? 1 : -1) + count) % count) - 1)
        } else if (e.key === 'Enter' && offers[at]) {
          e.preventDefault()
          pick(offers[at])
        } else if (e.key === 'Escape') {
          // Closes the offers only.
          e.preventDefault()
          setClosedFor(text)
          setAt(-1)
        }
      },
      onPaste: (e: ClipboardEvent) => {
        const lines = linesOf(e.clipboardData.getData('text'))
        if (!onPasteMany || lines.length < 2) return
        e.preventDefault()
        onPasteMany(
          lines
            .map((l) => parseQuickAdd(l, new Date(), known, boards))
            .filter((p) => p.name)
            .map((p) => ({ ...quickTaskInput(p, difficulty, suggestTime(p.name)?.minutes ?? 0), boardId: boardFor(p, p.category ?? '') })),
        )
      },
      role: 'combobox',
      'aria-expanded': offers.length > 0,
      'aria-controls': listId,
      'aria-autocomplete': 'list',
      'aria-activedescendant': offers[at] ? `${listId}-${at}` : undefined,
      autoComplete: 'off',
    } as const,
  }
}

export type TaskEntry = ReturnType<typeof useTaskEntry>
