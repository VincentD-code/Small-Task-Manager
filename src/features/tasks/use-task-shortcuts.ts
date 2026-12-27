import { useEffect, type RefObject } from 'react'
import { startFocusSession } from '../../state/focus-session'

/**
 * Task list keyboard shortcuts (review I-T9), active while the list is on
 * screen: N new task, / search, J/K next/previous task, X complete the
 * focused task, F start a focus session on it, ? show the list. Typing in a field, a modifier key or an
 * open dialog turns them off, so they never steal real input.
 */
export const TASK_SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: 'N', does: 'New task (focus quick add)' },
  { keys: '/', does: 'Search tasks' },
  { keys: 'J / K', does: 'Next / previous task' },
  { keys: 'X', does: 'Complete the focused task' },
  { keys: 'F', does: 'Start a focus session on the focused task' },
  { keys: '?', does: 'Show these shortcuts' },
  { keys: 'Esc', does: 'Clear the search, close a dialog' },
]

function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

export function useTaskShortcuts(root: RefObject<HTMLElement | null>, onHelp: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      if (isTyping(e.target) || document.querySelector('[role="dialog"]')) return
      const box = root.current
      if (!box) return
      const toggles = [...box.querySelectorAll<HTMLElement>('[data-row-toggle]')]
      const current = toggles.findIndex((t) => t.closest('li')?.contains(document.activeElement))
      const focusAt = (i: number) => toggles[Math.max(0, Math.min(toggles.length - 1, i))]?.focus()
      switch (e.key) {
        case 'n':
        case 'N':
          box.querySelector<HTMLElement>('input[aria-label="Task name"]')?.focus()
          break
        case '/':
          box.querySelector<HTMLElement>('input[aria-label="Search tasks"]')?.focus()
          break
        case 'j':
        case 'J':
          focusAt(current === -1 ? 0 : current + 1)
          break
        case 'k':
        case 'K':
          focusAt(current === -1 ? 0 : current - 1)
          break
        case 'x':
        case 'X':
          if (current === -1) return
          toggles[current].click()
          // Keep the place in the list: the next row moves up into this slot.
          requestAnimationFrame(() => focusAt(current))
          break
        case 'f':
        case 'F': {
          const id = current === -1 ? undefined : toggles[current].dataset.rowToggle
          if (!id) return
          startFocusSession(id)
          break
        }
        case '?':
          onHelp()
          break
        default:
          return
      }
      e.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [root, onHelp])
}
