import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { SettingsPanel } from './SettingsPanel'
import { BackupReminder } from '../../app/BackupReminder'
import { Toaster } from '../../ui/Toaster'
import { STORE_SCHEMA_VERSION } from '../../state/persist'
import { useTaskStore } from '../../state/taskStore'
import { useToastStore } from '../../ui/toast-store'

beforeEach(() => localStorage.clear())

const renderSection = (name: string) => {
  render(<SettingsPanel />)
  fireEvent.click(within(screen.getByRole('group', { name: 'Settings sections' })).getByRole('button', { name }))
}

describe('Settings: data', () => {
  it('previews what the backup holds and changes nothing on Cancel', async () => {
    renderSection('Data')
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
    renderSection('Data')
    fireEvent.click(screen.getByRole('button', { name: 'Restore progress from a backup file or snapshot' }))
    const dialog = screen.getByRole('dialog', { name: 'Restore' })
    expect(dialog).toHaveTextContent('From a backup file…')
    // jsdom has no IndexedDB, so there are no snapshots to list.
    expect(dialog).toHaveTextContent('None yet.')
  })

  it('reminds once about a backup when the data is two weeks old', async () => {
    useTaskStore.getState().addTask({
      name: 'Old', description: '', category: '', difficulty: 2, estimatedTime: 0, dueDate: null,
      reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [],
    })
    const old = new Date(Date.now() - 20 * 86_400_000).toISOString()
    useTaskStore.setState((s) => ({ tasks: s.tasks.map((t) => ({ ...t, createdAt: old })) }))
    const { unmount } = render(<><BackupReminder /><Toaster /></>)
    expect(await screen.findByText(/never downloaded a Backup/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Backup now' })).toBeInTheDocument()
    unmount()
    useToastStore.setState({ toasts: [] })
    render(<><BackupReminder /><Toaster /></>)
    expect(screen.queryByText(/never downloaded a Backup/)).toBeNull() // not again this week
    useTaskStore.setState({ tasks: [] })
  })

  it('switches save as prefs and push render options', () => {
    renderSection('Tree')
    const wind = screen.getByRole('switch', { name: 'Wind' })
    expect(wind).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(wind)
    expect(localStorage.getItem('task-tree-wind')).toBe('off')
    fireEvent.click(screen.getByRole('switch', { name: 'Light from the right' }))
    expect(localStorage.getItem('task-tree-light')).toBe('right')
  })

  it('the Sky choice is Auto by default and saves Day or Night', () => {
    renderSection('Tree')
    const group = screen.getByRole('radiogroup', { name: 'Sky' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(screen.getByRole('radio', { name: 'Night' }))
    expect(localStorage.getItem('task-tree-sky')).toBe('night')
    fireEvent.click(within(group).getByRole('radio', { name: 'Auto' }))
    expect(localStorage.getItem('task-tree-sky')).toBeNull()
  })

  it('asks for notification permission only from the Allow button', async () => {
    const requestPermission = vi.fn(async () => 'granted' as NotificationPermission)
    const N = Object.assign(function Notification() {}, { permission: 'default', requestPermission })
    vi.stubGlobal('Notification', N)
    try {
      renderSection('Look')
      expect(requestPermission).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }))
      expect(requestPermission).toHaveBeenCalledOnce()
      const toggle = await screen.findByRole('switch', { name: 'System notifications for reminders' })
      expect(toggle).toHaveAttribute('aria-checked', 'true')
      fireEvent.click(toggle)
      expect(localStorage.getItem('task-tree-notify')).toBe('off')
    } finally {
      vi.unstubAllGlobals()
      localStorage.removeItem('task-tree-notify')
    }
  })
})
