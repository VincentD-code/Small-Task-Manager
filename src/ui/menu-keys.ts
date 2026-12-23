import { useEffect, useRef, type KeyboardEvent } from 'react'

const items = (menu: HTMLElement | null): HTMLElement[] =>
  menu ? [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')] : []

/**
 * Keyboard behaviour of an ARIA menu button (review I-A1): opening focuses
 * the first item; Arrow Up/Down (wrapping), Home and End move between
 * enabled items; Escape closes and returns focus to the button; Tab closes.
 * Arrow Down/Up on the closed button opens the menu.
 */
export function useMenuKeys(open: boolean, setOpen: (open: boolean) => void) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const startAt = useRef<'first' | 'last'>('first')

  useEffect(() => {
    if (!open) return
    const list = items(menuRef.current)
    ;(startAt.current === 'last' ? list[list.length - 1] : list[0])?.focus()
    startAt.current = 'first'
  }, [open])

  /** Close the menu and put focus back on its button. */
  const closeToButton = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  const onButtonKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      startAt.current = e.key === 'ArrowUp' ? 'last' : 'first'
      setOpen(true)
    }
  }

  const onMenuKeyDown = (e: KeyboardEvent) => {
    const list = items(menuRef.current)
    const at = list.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => {
      e.preventDefault()
      list[(i + list.length) % list.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at < 0 ? -1 : at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(-1)
    else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closeToButton()
    } else if (e.key === 'Tab') setOpen(false)
  }

  return { buttonRef, menuRef, onButtonKeyDown, onMenuKeyDown, closeToButton }
}
