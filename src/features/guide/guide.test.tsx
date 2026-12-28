import { beforeEach, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { parseQuickAdd } from '../../domain/quick-parse'
import { on } from '../../platform/events'
import { safeStorage } from '../../platform/storage'
import { closeGuide, useGuide } from '../../state/guide'
import { useTaskStore } from '../../state/taskStore'
import { Guide } from './Guide'
import { TOUR } from './tour-stops'

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const title = (at: number) => screen.findByRole('dialog', { name: TOUR[at].title })

beforeEach(() => {
  localStorage.clear()
  closeGuide()
  useGuide.setState({ seen: false })
})

it('Help opens from the header, and starts the tour', async () => {
  render(<Guide />)
  click('Help')
  expect(await screen.findByRole('dialog', { name: 'Help' })).toHaveTextContent('Where do I')
  expect(safeStorage.get('task-tree-guide')).toBe('seen')
  click('Show me around')
  expect(await title(0)).toBeInTheDocument()
})

it('walks through every stop on its tab, back and forth, and ends on Tasks without changing anything', async () => {
  const tabs: string[] = []
  const off = on('show-tab', ({ tab }) => tabs.push(tab))
  const before = useTaskStore.getState().tasks
  useGuide.setState({ open: 'tour' })
  render(<Guide />)
  await title(0)
  click('Next')
  await title(1)
  click('Back')
  await title(0)
  for (let i = 1; i < TOUR.length; i++) {
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })
    await title(i)
    expect(tabs.at(-1)).toBe(TOUR[i].tab)
  }
  click('Done')
  off()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tabs.at(-1)).toBe('tasks')
  expect(useTaskStore.getState().tasks).toBe(before)
})

it('Escape leaves at any time', async () => {
  useGuide.setState({ open: 'tour' })
  render(<Guide />)
  await title(0)
  // Also after a click on the dimmed page.
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('its examples are really understood', () => {
  for (const example of TOUR.flatMap((t) => t.examples ?? [])) {
    const p = parseQuickAdd(example, new Date())
    expect(p.name).not.toBe(example)
  }
})
