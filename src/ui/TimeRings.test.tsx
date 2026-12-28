import { expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TimeRings } from './TimeRings'

it('pressing the clock switches between 24 and 12 hours, and it is remembered', () => {
  localStorage.clear()
  render(<TimeRings season={0.5} />)
  const clock = screen.getByRole('button', { name: /24-hour|12-hour/ })
  expect(clock).toHaveTextContent(/^\d\d:\d\d$/)
  fireEvent.click(clock)
  expect(localStorage.getItem('task-tree-clock')).toBe('12')
  expect(clock).toHaveAccessibleName(/[AP]M/)
  fireEvent.click(clock)
  expect(localStorage.getItem('task-tree-clock')).toBe('24')
})
