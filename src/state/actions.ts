/**
 * Cross-store game actions. Components (and the Dev tab) call these instead
 * of wiring stores together themselves, so every path follows the same
 * rules: complete → fruit → growth → effects.
 */
import type { NewTaskInput } from '../domain/types'
import { targetStageForFruits } from '../engine/task-ornaments'
import { GROVE_SPECIES } from '../engine/tree-growth'
import { emit } from '../platform/events'
import { useFruitStore } from './fruitStore'
import { useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

/** Grow the season's tree to the stage the fruits earn (never shrinks). */
function growForFruits(): void {
  try {
    const stage = targetStageForFruits(useFruitStore.getState().fruits)
    if (stage > 0) useTreeGrowthStore.getState().grow(stage)
  } catch {
    // Growth problems must never break completing a task.
  }
}

/**
 * Complete an active task: mark it done, root one fruit, grow the tree.
 * Returns true when a fruit actually rooted (and emits `fruit-rooted`).
 * Reads fresh state, so a rapid double call can't strand a ghost fruit.
 */
export function completeTask(id: string): boolean {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task || task.isCompleted) return false
  useTaskStore.getState().toggleTask(id)
  const done = useTaskStore.getState().tasks.find((t) => t.id === id)
  let rooted = false
  try {
    const before = useFruitStore.getState().fruits.length
    useFruitStore.getState().addFruit({
      taskId: task.id,
      taskName: task.name,
      difficulty: task.difficulty,
      completedAt: done?.completedAt ?? new Date().toISOString(),
    })
    rooted = useFruitStore.getState().fruits.length > before
  } catch {
    // never break completion on fruit issues
  }
  growForFruits()
  if (rooted) {
    emit('fruit-rooted', {
      taskId: task.id,
      taskName: task.name,
      difficulty: task.difficulty,
      worldTree: targetStageForFruits(useFruitStore.getState().fruits) >= 10,
    })
  }
  return rooted
}

/**
 * Honest un-complete: the task becomes active again and its latest fruit is
 * removed. The tree keeps its branches (growth never shrinks).
 */
export function uncompleteTask(id: string): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task || !task.isCompleted) return
  useTaskStore.getState().toggleTask(id)
  try {
    useFruitStore.getState().removeLatestForTask(id)
  } catch {
    // never break un-completion on fruit issues
  }
}

/** The checkbox: complete an active task or un-complete a finished one. */
export function toggleTaskCompletion(id: string): void {
  const task = useTaskStore.getState().tasks.find((t) => t.id === id)
  if (!task) return
  if (task.isCompleted) uncompleteTask(id)
  else completeTask(id)
}

/** Add a task and complete it at once (Dev tab simulation). Returns its id. */
export function addAndCompleteTask(input: NewTaskInput): string | null {
  useTaskStore.getState().addTask(input)
  const list = useTaskStore.getState().tasks
  const task = list[list.length - 1]
  if (!task) return null
  completeTask(task.id)
  return task.id
}

/**
 * Archive the season (tree + fruits) to the Grove and plant `nextSpecies`
 * (a locked species falls back to grove). Tasks are not touched.
 * Returns the species actually planted.
 */
export function startSeason(nextSpecies: string): string {
  useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits, nextSpecies)
  useFruitStore.getState().clear()
  const planted = useTreeGrowthStore.getState().tree?.species ?? GROVE_SPECIES
  emit('season-started', { season: useTreeGrowthStore.getState().generation + 1, species: planted })
  return planted
}
