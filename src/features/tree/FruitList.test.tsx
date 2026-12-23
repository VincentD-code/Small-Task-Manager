import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { FruitList } from './FruitList'

const fruit = (id: string, difficulty: number, completedAt: string) => ({
  id, taskId: id, taskName: `Task ${id}`, difficulty: difficulty as 1, completedAt,
})

describe('FruitList (tree text alternative)', () => {
  it('groups by difficulty, hardest first, newest first inside a group', () => {
    render(
      <FruitList fruits={[fruit('a', 3, '2026-12-01T10:00:00Z'), fruit('b', 9, '2026-12-02T10:00:00Z'), fruit('c', 3, '2026-12-05T10:00:00Z')]} />,
    )
    expect(screen.getByText('Fruits on this tree (3), as a list')).toBeInTheDocument()
    const groups = screen.getAllByRole('region')
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['Difficulty 9 · Violet (1)', 'Difficulty 3 · Gold (2)'])
    const items = within(groups[1]).getAllByRole('listitem').map((li) => li.textContent)
    expect(items[0]).toMatch(/^Task c/)
    expect(items[1]).toMatch(/^Task a/)
  })

  it('renders nothing without fruits', () => {
    const { container } = render(<FruitList fruits={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
