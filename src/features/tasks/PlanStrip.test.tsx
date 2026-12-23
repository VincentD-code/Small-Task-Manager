import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PlanStrip } from './PlanStrip'
import { Toaster } from '../../ui/Toaster'
import { installEffects } from '../../app/effects'
import { useTaskStore } from '../../state/taskStore'
import { localDayKey } from '../../domain/dates'

const now = new Date(2026, 11, 23, 10).getTime()
const day = (d: number) => new Date(2026, 11, d).toISOString()

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  for (const [name, d, est] of [['late A', 20, 60], ['late B', 21, 30], ['today', 23, 45]] as const) {
    useTaskStore.getState().addTask({
      name, description: '', category: '', difficulty: 3, estimatedTime: est, dueDate: day(d),
      reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [],
    })
  }
})

describe('PlanStrip', () => {
  it('shows planned time and moves overdue tasks to tomorrow, with Undo', () => {
    const off = installEffects()
    render(<><PlanStrip now={now} /><Toaster /></>)
    expect(screen.getByLabelText('Plan')).toHaveTextContent('Today: 3 tasks · 2 h 15 min planned')
    expect(screen.getByText('2 overdue')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Move all overdue tasks to tomorrow' }))
    const dueDays = () => useTaskStore.getState().tasks.map((t) => localDayKey(new Date(t.dueDate!)))
    expect(dueDays()).toEqual(['2026-12-24', '2026-12-24', '2026-12-23'])
    expect(screen.getByText('Moved 2 overdue tasks to tomorrow')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(dueDays()).toEqual(['2026-12-20', '2026-12-21', '2026-12-23'])
    off()
  })
})
