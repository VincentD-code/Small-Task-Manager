import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { WeeklyReviewCard } from './WeeklyReviewCard'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { useTaskStore } from '../../state/taskStore'

const now = new Date(2026, 11, 23, 15).getTime()

beforeEach(() => {
  useTaskStore.setState({ tasks: [] })
  useTreeGrowthStore.setState({ reflections: { '2026-12-14': 'Slow start' } })
})

describe('WeeklyReviewCard', () => {
  it("shows the week, last week's line, and saves a reflection on blur", () => {
    render(<WeeklyReviewCard fruits={[{ id: 'a', taskId: 'a', taskName: 'Laundry', difficulty: 3, completedAt: new Date(2026, 11, 22, 9).toISOString() }]} now={now} />)
    expect(screen.getByText(/Last week you wrote: “Slow start”/)).toBeInTheDocument()
    expect(screen.getByText(/Hardest:/)).toHaveTextContent('Hardest: Laundry (D3)')
    const input = screen.getByLabelText(/One line about this week/)
    fireEvent.change(input, { target: { value: 'Better than last week' } })
    fireEvent.blur(input)
    expect(useTreeGrowthStore.getState().reflections['2026-12-21']).toBe('Better than last week')
  })
})
