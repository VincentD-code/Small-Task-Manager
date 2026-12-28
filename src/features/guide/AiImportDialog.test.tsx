import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { exampleTaskFile } from '../../domain/ai-import'
import { closeGuide, openHelp } from '../../state/guide'
import { useTaskStore } from '../../state/taskStore'
import { Guide } from './Guide'

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const setClipboard = (writeText: unknown) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined })

beforeEach(async () => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [], boards: [{ id: 'u', name: 'Uni' }], categories: [{ name: 'Physics', under: false, boardId: 'u' }] })
  openHelp()
  render(<Guide />)
  await screen.findByRole('dialog', { name: 'Help' })
  click('Import with an AI')
  await screen.findByRole('dialog', { name: 'Import with an AI' })
})
afterEach(() => {
  closeGuide()
  setClipboard(undefined)
})

it('copies instructions with my own names', async () => {
  const write = vi.fn((_text: string) => Promise.resolve())
  setClipboard(write)
  click('Copy instructions')
  expect(await screen.findByText('Copied.')).toBeInTheDocument()
  expect(write.mock.calls[0][0]).toContain('My categories: "Physics"')
})

it('says how to copy by hand when the browser refuses', async () => {
  click('Copy instructions')
  expect(await screen.findByText(/select it and copy it/)).toBeInTheDocument()
  expect((screen.getByLabelText('Instructions for the AI') as HTMLTextAreaElement).value).toContain('task-tree-tasks')
})

it('takes the pasted answer, shows what it will do, and imports it onto the board', async () => {
  const field = screen.getByLabelText("The AI's answer")
  fireEvent.change(field, { target: { value: 'I need your deadlines first.' } })
  click('Check the list')
  expect(screen.getByRole('alert')).toHaveTextContent('Tell the AI this')

  fireEvent.change(field, { target: { value: `Done!\n\`\`\`json\n${JSON.stringify(exampleTaskFile('2026-12-28'))}\n\`\`\`` } })
  click('Check the list')
  expect(screen.getByRole('dialog', { name: 'Import tasks?' })).toHaveTextContent('Add 2 · Update 0')
  // Going back keeps the answer.
  click('Cancel')
  expect((screen.getByLabelText("The AI's answer") as HTMLTextAreaElement).value).toContain('Done!')
  expect(useTaskStore.getState().tasks).toHaveLength(0)

  click('Check the list')
  click('Import')
  expect(useTaskStore.getState().tasks.map((t) => [t.name, t.boardId])).toEqual([
    ['Physics: chapter 1, forces', 'u'],
    ['Go through the flashcards', 'u'],
  ])
  expect(screen.queryByRole('dialog')).toBeNull()
})
