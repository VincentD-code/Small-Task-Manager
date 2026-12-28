import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GoogleSettings } from '../settings/GoogleSettings'
import { applyGoogle } from '../../state/google-sync'

vi.mock('../../state/google-sync', async (original) => ({
  ...(await original<typeof import('../../state/google-sync')>()),
  fetchGoogle: vi.fn(async () => ({ lists: [], missing: {} })),
  planFetched: vi.fn(() => ({ firstSync: false, toAdd: [], done: [{ key: 'a', list: 'L', taskId: '1', name: 'Essay' }, { key: 'b', list: 'L', taskId: '2', name: 'Lab' }] })),
  applyGoogle: vi.fn(async () => ({ added: 0, updated: 0, completed: 1, leftOver: 0 })),
}))

beforeEach(() => localStorage.clear())

describe('Google Tasks settings', () => {
  it('takes a client ID, then asks before completing tasks done in Google', async () => {
    render(<GoogleSettings />)
    const field = screen.getByLabelText('Google client ID')
    fireEvent.change(field, { target: { value: 'nope' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.queryByRole('button', { name: 'Sync Google' })).toBeNull()
    fireEvent.change(field, { target: { value: ' 1-x.apps.googleusercontent.com ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    fireEvent.click(screen.getByRole('button', { name: 'Sync Google' }))
    await screen.findByRole('dialog', { name: 'Sync with Google Tasks?' })
    expect(applyGoogle).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lab' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(applyGoogle).toHaveBeenCalledWith(expect.anything(), new Set(['a'])))

    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
    expect(screen.getByLabelText('Google client ID')).toBeInTheDocument()
  })
})
