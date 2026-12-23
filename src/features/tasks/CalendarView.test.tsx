import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CalendarView } from './CalendarView'
import { sanitizeTask } from '../../state/taskStore'
import { localDayKey } from '../../domain/dates'

describe('CalendarView', () => {
  it('shows due tasks on their day, pages months and downloads an .ics', () => {
    const today = new Date()
    const tasks = [1, 2, 3, 4].map((n) => sanitizeTask({ id: `t${n}`, name: `Due ${n}`, dueDate: new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString() }))
    render(<CalendarView tasks={tasks} allTasks={tasks} />)
    const cell = screen.getByRole('cell', { name: /Due 1, Due 2, Due 3, Due 4/ })
    expect(cell).toHaveTextContent('+1 more')
    const title = today.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.queryByRole('heading', { name: title })).toBeNull()

    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Download .ics' }))
    expect(click).toHaveBeenCalledOnce()
    expect(localDayKey(today)).toMatch(/^\d{4}-/)
    createUrl.mockRestore()
    click.mockRestore()
  })
})
