import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ConfirmDialog } from './ConfirmDialog'

describe('ConfirmDialog', () => {
  it('focuses Cancel, confirms, cancels on Escape and backdrop', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmDialog title="Start season 2?" summary="Season 1 moves to the Grove." confirmLabel="Archive and plant" onConfirm={onConfirm} onCancel={onCancel} />)
    const dialog = screen.getByRole('dialog', { name: 'Start season 2?' })
    expect(dialog).toHaveAccessibleDescription('Season 1 moves to the Grove.')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Archive and plant' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.mouseDown(dialog.parentElement!)
    expect(onCancel).toHaveBeenCalledTimes(2)
  })

  it('returns focus to the opener when closed', () => {
    function Host({ open }: { open: boolean }) {
      return (
        <>
          <button>Open</button>
          {open && <ConfirmDialog title="T" summary="S" confirmLabel="OK" onConfirm={() => {}} onCancel={() => {}} />}
        </>
      )
    }
    const { rerender } = render(<Host open={false} />)
    screen.getByRole('button', { name: 'Open' }).focus()
    rerender(<Host open />)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    rerender(<Host open={false} />)
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus()
  })
})
