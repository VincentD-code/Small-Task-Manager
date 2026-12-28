import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { parseGoogleEvent, type CalendarEvent } from '../../domain/google-calendar'
import { EventDetails } from './EventDetails'
import { TimeGrid } from './TimeGrid'

const event = (over: object = {}) =>
  parseGoogleEvent({ id: 'a', summary: 'Lecture', location: 'Room 4', start: { dateTime: new Date(2026, 11, 30, 9).toISOString() }, end: { dateTime: new Date(2026, 11, 30, 11).toISOString() }, ...over }, { name: 'Uni', color: '#123456' }) as CalendarEvent

afterEach(() => vi.useRealTimers())

describe('time grid', () => {
  it('fades what is over and marks today', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 12) })
    const later = event({ id: 'b', summary: 'Lab', start: { dateTime: new Date(2026, 11, 30, 11).toISOString() }, end: { dateTime: new Date(2026, 11, 30, 13).toISOString() } })
    render(<TimeGrid days={[{ day: '2026-12-30', label: 'Wed', tasks: [], events: [event(), later], fruits: [] }, { day: '2026-12-31', label: 'Thu', tasks: [], events: [], fruits: [] }]} onOpenDay={() => {}} onOpenEvent={() => {}} />)
    const [lecture, lab] = within(screen.getByRole('list', { name: 'Events on Wed' })).getAllByRole('listitem')
    expect(lecture).toHaveClass('is-past')
    expect(lab).not.toHaveClass('is-past')
    expect(screen.getByRole('button', { name: 'Open Wed' })).toHaveAttribute('aria-current', 'date')
    expect(screen.getByRole('button', { name: 'Open Thu' })).not.toHaveAttribute('aria-current')
  })

  it('shows a timed event at its hours with its place, and opens it', () => {
    const open = vi.fn()
    const lecture = event()
    render(<TimeGrid days={[{ day: '2026-12-30', label: 'Wed', tasks: [], events: [lecture], fruits: [] }]} onOpenEvent={open} />)
    const item = within(screen.getByRole('list', { name: 'Events on Wed' })).getByRole('listitem')
    expect(item).toHaveTextContent('Room 4')
    expect(item).toHaveStyle({ top: '468px', height: '104px' })
    fireEvent.click(within(item).getByRole('button'))
    expect(open).toHaveBeenCalledWith(lecture)
  })

  it('details link the place to a map, or straight to it when it is an address', () => {
    const { rerender } = render(<EventDetails event={event()} onClose={() => {}} />)
    expect(screen.getByRole('link', { name: 'Room 4' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=Room%204')
    rerender(<EventDetails event={event({ location: 'https://zoom.us/j/1' })} onClose={() => {}} />)
    expect(screen.getByRole('link', { name: 'https://zoom.us/j/1' })).toHaveAttribute('href', 'https://zoom.us/j/1')
  })

  it('the sun and the moon are changed by pressing them, and stay', () => {
    localStorage.clear()
    const grid = () => <TimeGrid days={[{ day: '2026-12-30', label: 'Wed', tasks: [], events: [], fruits: [] }]} onOpenEvent={() => {}} />
    const { unmount } = render(grid())
    fireEvent.click(screen.getByRole('button', { name: /^Go to sleep/ }))
    const moon = screen.getByLabelText('Go to sleep (moon)')
    expect(moon).toHaveFocus()
    // Unusable times are not saved.
    fireEvent.change(moon, { target: { value: '07:30' } })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(localStorage.getItem('task-tree-day-hours')).toBeNull()
    fireEvent.change(moon, { target: { value: '23:15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    unmount()
    render(grid())
    expect(screen.getByRole('button', { name: /^Go to sleep/ })).toHaveStyle({ top: '1209px' })
    expect(localStorage.getItem('task-tree-day-hours')).toBe('450-1395')
  })
})
