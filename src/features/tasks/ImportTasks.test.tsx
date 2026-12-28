import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import fixtureText from '../../../docs/examples/study-plan-tasks.json?raw'
import { ImportTasks } from './ImportTasks'
import { useTaskStore } from '../../state/taskStore'
import { useFruitStore } from '../../state/fruitStore'

function chooseFile(text: string) {
  const input = screen.getByLabelText('Choose task list file') as HTMLInputElement
  const file = new File([text], 'plan.json', { type: 'application/json' })
  fireEvent.change(input, { target: { files: [file] } })
}

describe('ImportTasks', () => {
  beforeEach(() => {
    localStorage.clear()
    useTaskStore.setState({ tasks: [] })
    useFruitStore.setState({ fruits: [] })
  })

  it('confirms with plan counts, imports 107 tasks, and a re-import changes nothing', async () => {
    useTaskStore.getState().addTask({
      name: 'mine', description: '', category: '', difficulty: 3, estimatedTime: 10,
      dueDate: null, reminder: null, repeatType: 'none', repeatInterval: 0, subtasks: [],
    })
    const onError = vi.fn()
    const onStatus = vi.fn()
    render(<ImportTasks onError={onError} onStatus={onStatus} />)
    expect(screen.getByRole('button', { name: 'Import tasks from JSON' })).toBeInTheDocument()

    chooseFile(fixtureText)
    const dialog = await screen.findByRole('dialog', { name: 'Import tasks?' })
    expect(dialog).toHaveTextContent('Add 107 · Update 0 · Skip 0 — from Exam prep WiSe 26/27 study plan')
    // Focus (and the Escape listener) are set in an effect after the async
    // file read, so wait for them instead of asserting on the first render.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    expect(useTaskStore.getState().tasks).toHaveLength(1) // nothing written before confirming

    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    expect(useTaskStore.getState().tasks).toHaveLength(108)
    expect(useTaskStore.getState().tasks[0].name).toBe('mine')
    expect(useFruitStore.getState().fruits).toEqual([])
    expect(onStatus).toHaveBeenCalledWith('Imported 107 tasks.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    chooseFile(fixtureText)
    const again = await screen.findByRole('dialog')
    expect(again).toHaveTextContent('Add 0 · Update 0 · Skip 0')
    expect(again).toHaveTextContent('107 already up to date')
    expect(screen.queryByRole('button', { name: 'Import' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(useTaskStore.getState().tasks).toHaveLength(108)
    expect(onError).not.toHaveBeenCalledWith(expect.stringContaining('failed'))
  })

  it('puts tasks imported earlier onto the board their categories got since', async () => {
    useTaskStore.setState({ boards: [], categories: [] })
    render(<ImportTasks onError={vi.fn()} onStatus={vi.fn()} />)
    chooseFile(fixtureText)
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }))
    expect(useTaskStore.getState().tasks.every((t) => t.boardId === '')).toBe(true)

    useTaskStore.setState({ boards: [{ id: 'uni', name: 'Uni' }], categories: ['NV', 'GEE', 'TM3', 'QMM', 'GSM'].map((name) => ({ name, boardId: 'uni', under: false })) })
    chooseFile(fixtureText)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Add 0 · Update 107')
    expect(dialog).toHaveTextContent('107 go onto their boards')
    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    expect(useTaskStore.getState().tasks.every((t) => t.boardId === 'uni')).toBe(true)

    chooseFile(fixtureText)
    expect(await screen.findByRole('dialog')).toHaveTextContent('Add 0 · Update 0')
  })

  it('reports a bad file through onError and opens no dialog', async () => {
    const onError = vi.fn()
    render(<ImportTasks onError={onError} onStatus={vi.fn()} />)
    chooseFile(JSON.stringify({ format: 'task-tree-backup', version: 1 }))
    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringMatching(/^Import failed: Not a task import file/)))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Escape cancels without writing', async () => {
    render(<ImportTasks onError={vi.fn()} onStatus={vi.fn()} />)
    chooseFile(fixtureText)
    await screen.findByRole('dialog')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useTaskStore.getState().tasks).toHaveLength(0)
  })
})
