import { beforeEach, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { localDayKey } from '../../domain/dates'
import { on } from '../../platform/events'
import { collectStores } from '../../platform/backup'
import { ICS_KEY, safeStorage } from '../../platform/storage'
import { reloadIcsCalendars, useIcsCalendars } from '../../state/ics-calendars'
import { CalendarView } from './CalendarView'

const day = localDayKey(new Date()).replaceAll('-', '')
const file = (title: string, name = 'Home') =>
  new File([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:${name}\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:${title}\r\nDTSTART;VALUE=DATE:${day}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`], `${name}.ics`)
const choose = (...files: File[]) => fireEvent.change(screen.getByLabelText('Calendar files'), { target: { files } })
const calendars = () => useIcsCalendars.getState().calendars

beforeEach(() => {
  localStorage.clear()
  reloadIcsCalendars()
})

it('imports a file into the calendar, replaces it, and undoes both', async () => {
  let undo = () => {}
  const off = on('tasks-undoable', (e) => (undo = e.undo))
  render(<CalendarView tasks={[]} allTasks={[]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Import .ics' }))
  choose(file('Dentist'), file('Match', 'Sport'))
  expect(await screen.findByRole('button', { name: 'Remove calendar Sport' })).toBeInTheDocument()
  expect(await screen.findByRole('cell', { name: /events:.*Dentist.*Match/ })).toBeInTheDocument()

  const { id, color } = calendars()[0]
  choose(file('Dentist, later'))
  expect(await screen.findByRole('cell', { name: /Dentist, later/ })).toBeInTheDocument()
  expect(calendars()).toHaveLength(2)
  expect(calendars()[0]).toMatchObject({ id, color })
  undo()
  expect(await screen.findByRole('cell', { name: /events: Dentist, Match/ })).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Remove calendar Home' }))
  await waitFor(() => expect(screen.queryByRole('cell', { name: /Dentist/ })).toBeNull())
  undo()
  expect(await screen.findByRole('cell', { name: /Dentist/ })).toBeInTheDocument()
  off()

  // Kept on this device, but not part of a backup.
  reloadIcsCalendars()
  expect(calendars().map((c) => c.name).sort()).toEqual(['Home', 'Sport'])
  expect(Object.keys(collectStores())).not.toContain(ICS_KEY)
})

it('says what is wrong with a file and keeps what was there', async () => {
  render(<CalendarView tasks={[]} allTasks={[]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Import .ics' }))
  choose(new File(['hello'], 'notes.txt'), file('Dentist'))
  expect(await screen.findByRole('alert')).toHaveTextContent('"notes.txt" is not a calendar file')
  expect(calendars()).toHaveLength(1)
})

it('damaged saved data loads as no calendars', () => {
  for (const bad of ['nope', '[]', '{"calendars":[{"id":1}]}']) {
    safeStorage.set(ICS_KEY, bad)
    reloadIcsCalendars()
    expect(calendars()).toEqual([])
  }
})
