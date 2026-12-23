import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { NotificationHistory } from './NotificationHistory'
import { toast, useToastStore } from './toast-store'

beforeEach(() => useToastStore.setState({ toasts: [], history: [] }))

describe('NotificationHistory', () => {
  it('counts unseen notifications, lists them newest first, and clears', () => {
    render(<NotificationHistory />)
    act(() => {
      toast({ text: 'First fruit', tone: 'success' })
      toast({ text: 'Reminder: GEE', tone: 'reminder' })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Notifications, 2 new' }))
    const items = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(items[0]).toMatch(/^Reminder: GEE/)
    expect(items[1]).toMatch(/^First fruit/)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(useToastStore.getState().history).toEqual([])
  })
})
