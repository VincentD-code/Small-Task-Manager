import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ExportTasks } from './ExportTasks'
import { useTaskStore } from '../../state/taskStore'
import { sanitizeTask } from '../../state/taskStore'

describe('ExportTasks', () => {
  it('offers one file per source and downloads it', () => {
    useTaskStore.setState({
      tasks: [
        sanitizeTask({ id: 'a', name: 'Plan item', externalId: 'plan:S1', isCompleted: true }),
        sanitizeTask({ id: 'b', name: 'Mine' }),
      ],
    })
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const onStatus = vi.fn()
    render(<ExportTasks onStatus={onStatus} />)
    fireEvent.click(screen.getByRole('button', { name: 'Export tasks' }))
    const dialog = screen.getByRole('dialog', { name: 'Export tasks' })
    expect(dialog).toHaveTextContent('plan · 1 task, 1 done')
    expect(dialog).toHaveTextContent('Tasks made here · 1 task, 0 done')
    fireEvent.click(screen.getByRole('button', { name: 'Download plan' }))
    expect(click).toHaveBeenCalledOnce()
    expect(onStatus).toHaveBeenCalledWith('Exported 1 task.')
    createUrl.mockRestore()
    click.mockRestore()
    useTaskStore.setState({ tasks: [] })
  })
})
