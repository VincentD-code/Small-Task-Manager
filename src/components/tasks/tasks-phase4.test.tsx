import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TaskForm } from './TaskForm'
import { TaskRow } from './TaskRow'
import { useTaskStore } from '../../store/taskStore'

const HIDDEN_LABELS = ['Category', 'Description', 'Est. minutes', 'Reminder', 'Repeat', 'Subtasks']

function renderForm() {
  const onSubmit = vi.fn()
  const onCancel = vi.fn()
  render(<TaskForm onSubmit={onSubmit} onCancel={onCancel} />)
  return { onSubmit, onCancel }
}

beforeEach(() => {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
})

describe('TaskForm slim mode (Phase 4)', () => {
  it('shows Name + difficulty + due date up front, everything else hidden', () => {
    renderForm()
    expect(screen.getByLabelText('Task Name')).toBeVisible()
    expect(screen.getByRole('radiogroup', { name: /Difficulty/ })).toBeVisible()
    expect(screen.getByLabelText('Due date')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Create Task' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible()
    for (const label of HIDDEN_LABELS) {
      expect(screen.queryByLabelText(label)).toBeNull()
    }
    expect(screen.getByRole('button', { name: /More options/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('reveals the rest behind More options and collapses again', () => {
    renderForm()
    const toggle = screen.getByRole('button', { name: /More options/ })
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveTextContent('Fewer options')
    for (const label of HIDDEN_LABELS) {
      expect(screen.getByLabelText(label)).toBeVisible()
    }
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('Category')).toBeNull()
  })

  it('submits slim values and keeps More-options values after collapsing', () => {
    const { onSubmit } = renderForm()
    fireEvent.change(screen.getByLabelText('Task Name'), { target: { value: 'Slim task' } })
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-11-05' } })
    fireEvent.click(screen.getByRole('radio', { name: /Difficulty 7/ }))
    fireEvent.click(screen.getByRole('button', { name: /More options/ }))
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Work' } })
    // Collapse again — values must survive and still submit.
    fireEvent.click(screen.getByRole('button', { name: /Fewer options/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    const payload = onSubmit.mock.calls[0][0]
    expect(payload.name).toBe('Slim task')
    expect(payload.category).toBe('Work')
    expect(payload.difficulty).toBe(7)
    expect(payload.dueDate).toBe(new Date('2026-11-05T00:00:00').toISOString())
  })

  it('still ignores empty names', () => {
    const { onSubmit } = renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('TaskRow editor stays full (Phase 4)', () => {
  it('shows all fields without a More options gate', () => {
    useTaskStore.getState().addTask({
      name: 'Seeded task',
      description: '',
      category: '',
      difficulty: 5,
      estimatedTime: 30,
      dueDate: null,
      reminder: null,
      repeatType: 'none',
      repeatInterval: 0,
      subtasks: [],
    } as never)
    const task = useTaskStore.getState().tasks[0]
    render(<TaskRow task={task} onToggle={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show details for Seeded task' }))
    for (const label of ['Task Name', ...HIDDEN_LABELS]) {
      expect(screen.getByLabelText(label)).toBeVisible()
    }
    expect(screen.queryByRole('button', { name: /More options|Fewer options/ })).toBeNull()
  })
})
