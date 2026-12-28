/**
 * Categories (courses, areas of life) as a first-class list (review I-T4).
 * A category is just the task's `category` text; the list is derived from
 * the tasks, plus the ones the user made or ordered (`categories` in the
 * task store, v20), which stay when they are empty. Each name gets a stable colour from its letters, so
 * "GEE" is the same colour everywhere without storing anything.
 */
import type { Task } from './types'
import { asRecord } from './sanitize'
import { isActive } from './task-dates'

export const MAX_CATEGORIES = 200
export const MAX_CATEGORY_NAME = 40

export interface CategoryInfo {
  name: string
  /** Active (not completed) tasks in it. */
  active: number
  total: number
}

/** Same name, same key: case and outer spaces don't make a new category. */
export const categoryKey = (name: string) => name.trim().toLowerCase()

/** One line, trimmed and capped; '' = not a name. */
export function cleanCategoryName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CATEGORY_NAME).trim() : ''
  // Loading a task reads 'general' as "no category" (schema v7).
  return name === 'general' ? 'General' : name
}

/** A category the user made, ordered or moved (v22; only names in v20 and v21). */
export interface CategoryEntry {
  name: string
  /** Its column stands under the previous entry's instead of beside it. */
  under: boolean
  /** The board it was made on or moved to, where it shows even without tasks; '' = none. */
  boardId: string
}

/** Columns from left to right, each a stack of categories from top to bottom. */
export type CategoryStacks = CategoryEntry[][]

/** The user's own list, repaired: names once each, capped. */
export function sanitizeCategories(raw: unknown): CategoryEntry[] {
  const byKey = new Map<string, CategoryEntry>()
  for (const entry of Array.isArray(raw) ? raw : []) {
    const r = asRecord(entry)
    const name = cleanCategoryName(typeof entry === 'string' ? entry : r.name)
    if (!name || byKey.has(categoryKey(name)) || byKey.size >= MAX_CATEGORIES) continue
    byKey.set(categoryKey(name), { name, under: r.under === true && byKey.size > 0, boardId: typeof r.boardId === 'string' ? r.boardId : '' })
  }
  return [...byKey.values()]
}

/** Every category in the board's places: the user's list first, then the others by name, so columns stay put. */
export function categoryStacks(tasks: readonly Pick<Task, 'category' | 'isCompleted' | 'paused'>[], kept: readonly CategoryEntry[]): CategoryStacks {
  const stacks: CategoryStacks = []
  for (const entry of kept) {
    if (entry.under && stacks.length > 0) stacks[stacks.length - 1].push(entry)
    else stacks.push([entry])
  }
  const own = new Set(kept.map((c) => categoryKey(c.name)))
  const others = categoriesOf(tasks).map((c) => c.name).filter((n) => !own.has(categoryKey(n)))
  return [...stacks, ...others.sort((a, b) => a.localeCompare(b)).map((name) => [{ name, under: false, boardId: '' }])]
}

/** The list to save for these places. */
export const entriesOf = (stacks: CategoryStacks): CategoryEntry[] => sanitizeCategories(stacks.flatMap((stack) => stack.map((c, i) => ({ ...c, under: i > 0 }))))

export type CategorySide = 'before' | 'after' | 'above' | 'below'

/** Take a category out and put it beside another one's column, or above or below it. */
export function placeCategory(stacks: CategoryStacks, name: string, side: CategorySide, other: string): CategoryStacks {
  const is = (n: string) => (c: CategoryEntry) => categoryKey(c.name) === categoryKey(n)
  const moved = stacks.flat().find(is(name))
  if (!moved || is(other)(moved) || !stacks.flat().some(is(other))) return stacks
  const rest = stacks.map((stack) => stack.filter((c) => c !== moved)).filter((stack) => stack.length > 0)
  const at = rest.findIndex((stack) => stack.some(is(other)))
  if (side === 'before' || side === 'after') return rest.toSpliced(side === 'before' ? at : at + 1, 0, [moved])
  const row = rest[at].findIndex(is(other))
  return rest.with(at, rest[at].toSpliced(side === 'above' ? row : row + 1, 0, moved))
}

/** Categories in use and `kept` ones, most active first, then by name. "" (none) excluded. */
export function categoriesOf(tasks: readonly Pick<Task, 'category' | 'isCompleted' | 'paused'>[], kept: readonly string[] = []): CategoryInfo[] {
  const byKey = new Map<string, CategoryInfo>(kept.map((name) => [categoryKey(name), { name, active: 0, total: 0 }]))
  for (const t of tasks) {
    const name = t.category.trim()
    if (!name) continue
    const key = categoryKey(name)
    const info = byKey.get(key) ?? { name, active: 0, total: 0 }
    info.total++
    if (isActive(t)) info.active++
    byKey.set(key, info)
  }
  return [...byKey.values()].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name))
}

/**
 * Stable hue (0–359) for a category name. Hues are spread with the golden
 * angle so short course codes that differ by one letter still look apart.
 */
export function categoryHue(name: string): number {
  let h = 0
  for (const ch of categoryKey(name)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0
  return Math.round((h * 137.508) % 360)
}

/** Text and background colours for a category chip on the dark theme. */
export function categoryColors(name: string): { text: string; background: string; border: string } {
  const hue = categoryHue(name)
  return {
    text: `hsl(${hue} 70% 78%)`,
    background: `hsl(${hue} 45% 18%)`,
    border: `hsl(${hue} 40% 32%)`,
  }
}

/** The board a category belongs to ('' = none): new tasks in it go there. */
export const boardOfCategory = (kept: readonly CategoryEntry[], name: string): string => kept.find((c) => categoryKey(c.name) === categoryKey(name))?.boardId ?? ''
