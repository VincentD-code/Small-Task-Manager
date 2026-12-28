import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { CalendarView } from './CalendarView'
import { sanitizeTask } from '../../state/taskStore'
import { localDayKey } from '../../domain/dates'

beforeEach(() => localStorage.clear())

describe('CalendarView', () => {
  it('shows due tasks on their day, pages months and downloads an .ics', () => {
    const today = new Date()
    const tasks = [1, 2, 3, 4, 5, 6, 7].map((n) => sanitizeTask({ id: `t${n}`, name: `Due ${n}`, dueDate: new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString() }))
    render(<CalendarView tasks={tasks} allTasks={tasks} />)
    const cell = screen.getByRole('cell', { name: /Due 1, Due 2, Due 3, Due 4/ })
    expect(cell).toHaveTextContent('+2 more')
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

  it('shows everything on a busy day in Week and Day, and remembers the range', () => {
    const due = new Date()
    due.setHours(0, 0, 0, 0)
    const tasks = Array.from({ length: 15 }, (_, i) => sanitizeTask({ id: `t${i}`, name: `Due ${i}`, dueDate: due.toISOString() }))
    const { unmount } = render(<CalendarView tasks={tasks} allTasks={tasks} />)
    const long = due.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

    fireEvent.click(screen.getByRole('button', { name: 'Week' }))
    expect(within(screen.getByRole('region', { name: long })).getByText('+11 more')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all tasks' }))
    expect(within(screen.getByRole('region', { name: long })).getAllByRole('listitem')).toHaveLength(15)

    fireEvent.click(screen.getByRole('button', { name: `Open ${long}` }))
    expect(screen.getByRole('heading', { name: long })).toHaveFocus()
    expect(within(screen.getByRole('region', { name: long })).getAllByRole('listitem')).toHaveLength(15)
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
    expect(screen.queryByText('Due 0')).toBeNull()

    unmount()
    render(<CalendarView tasks={tasks} allTasks={tasks} />)
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true')
  })
})
