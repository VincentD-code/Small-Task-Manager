import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { STORE_SCHEMA_VERSION } from '../state/persist'

beforeEach(() => localStorage.clear())

describe('Restore', () => {
  it('previews what the backup holds and changes nothing on Cancel', async () => {
    render(<App />)
    const backup = {
      app: 'task-tree',
      version: 1,
      exportedAt: '2026-12-01T10:00:00.000Z',
      stores: { 'task-store': JSON.stringify({ state: { tasks: [{ id: 'x' }, { id: 'y' }, { id: 'z' }] }, version: STORE_SCHEMA_VERSION }) },
    }
    const file = new File([JSON.stringify(backup)], 'b.json', { type: 'application/json' })
    fireEvent.change(screen.getByLabelText('Choose backup file'), { target: { files: [file] } })
    const dialog = await screen.findByRole('dialog', { name: 'Replace everything with this backup?' })
    expect(dialog).toHaveTextContent('3 tasks, 0 fruits this season')
    expect(dialog).toHaveTextContent('Now on this device: 0 tasks')
    const before = localStorage.getItem('task-store')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem('task-store')).toBe(before)
  })

  it('the Restore button offers a file or automatic snapshots', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Restore progress from a backup file or snapshot' }))
    const dialog = screen.getByRole('dialog', { name: 'Restore' })
    expect(dialog).toHaveTextContent('From a backup file…')
    // jsdom has no IndexedDB, so there are no snapshots to list.
    expect(dialog).toHaveTextContent('None yet.')
  })
})
