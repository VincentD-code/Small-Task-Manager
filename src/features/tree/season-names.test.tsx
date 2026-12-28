import { beforeEach, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore, type ArchivedTree } from '../../state/treeGrowthStore'
import { StatsPanel } from '../stats/StatsPanel'
import { TreeDisplay } from './TreeDisplay'

const season = (generation: number): ArchivedTree => ({
  seed: generation + 1, generation, species: 'grove', fruits: [], finalPoints: 4, carry: 0, finalGrowthStage: 2, archivedAt: 1000 + generation, scene: 'meadow', goal: null,
})
const trees = () => useTreeGrowthStore.getState()
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  localStorage.clear()
  useFruitStore.setState({ fruits: [] })
  const { seed: _seed, finalPoints: _points, carry: _carry, scene: _scene, ...treeless } = season(0)
  useTreeGrowthStore.setState({ tree: { species: 'grove', seed: 5, grownPoints: 20 }, generation: 2, seasonGoal: null, archive: [season(1)], pastSeasons: [treeless] })
})

it('names the current season, and Enter saves', () => {
  render(<TreeDisplay />)
  click('Name this season')
  const field = screen.getByLabelText('Name')
  expect(field).toHaveFocus()
  type('Name', 'Exam block')
  fireEvent.keyDown(field, { key: 'Enter' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('Season 3 · Exam block')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Rename season' })).toBeInTheDocument()
})

it('starting a season asks for both names', () => {
  useTreeGrowthStore.setState({ seasonGoal: { name: 'Exams', endDay: '2027-02-12' } })
  render(<TreeDisplay />)
  click(/Start new season/)
  expect(screen.getByLabelText(/Name of season 3/)).toHaveValue('Exams')
  type(/Name of season 3/, 'Winter exams')
  type(/Name of season 4/, 'Spring')
  click('Archive and plant')
  expect(trees().archive[0].goal).toEqual({ name: 'Winter exams', endDay: '2027-02-12' })
  expect(trees().seasonGoal).toEqual({ name: 'Spring', endDay: null })
  expect(screen.getByRole('status')).toHaveTextContent('Season 3 · Winter exams archived')
})

it('without names, a new season starts unnamed and the old one keeps its own', () => {
  useTreeGrowthStore.setState({ seasonGoal: { name: 'Exams', endDay: null } })
  render(<TreeDisplay />)
  click(/Start new season/)
  click('Archive and plant')
  expect(trees().archive[0].goal?.name).toBe('Exams')
  expect(trees().seasonGoal).toBeNull()
})

it('renames a past season from the Grove', () => {
  render(<TreeDisplay />)
  click('Open Season 2 full size')
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Name this season' }))
  type('Name', 'First summer')
  click('Save')
  expect(screen.getByRole('button', { name: 'Open Season 2 · First summer full size' })).toBeInTheDocument()
})

it('names any season in Stats, also one without a tree, and takes the name off again', () => {
  useFruitStore.setState({ fruits: [{ id: 'f', taskId: 't', taskName: 'Essay', difficulty: 3, completedAt: new Date().toISOString() }] })
  render(<StatsPanel />)
  click('Name season 1')
  type('Name', 'The start')
  click('Save')
  expect(trees().pastSeasons[0].goal).toEqual({ name: 'The start', endDay: null })
  expect(trees().archive[0].goal).toBeNull()
  click('Rename season 1: The start')
  type('Name', ' ')
  click('Save')
  expect(trees().pastSeasons[0].goal).toBeNull()
  click('Name season 3')
  type('Name', 'Now')
  click('Save')
  expect(trees().seasonGoal?.name).toBe('Now')
})
