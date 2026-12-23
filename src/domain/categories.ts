/**
 * Categories (courses, areas of life) as a first-class list (review I-T4).
 * A category is just the task's `category` text; the list is derived from
 * the tasks, and each name gets a stable colour from its letters, so
 * "GEE" is the same colour everywhere without storing anything.
 */
import type { Task } from './types'

export interface CategoryInfo {
  name: string
  /** Active (not completed) tasks in it. */
  active: number
  total: number
}

/** Same name, same key: case and outer spaces don't make a new category. */
export const categoryKey = (name: string) => name.trim().toLowerCase()

/** Categories in use, most active first, then by name. "" (none) excluded. */
export function categoriesOf(tasks: readonly Pick<Task, 'category' | 'isCompleted'>[]): CategoryInfo[] {
  const byKey = new Map<string, CategoryInfo>()
  for (const t of tasks) {
    const name = t.category.trim()
    if (!name) continue
    const key = categoryKey(name)
    const info = byKey.get(key) ?? { name, active: 0, total: 0 }
    info.total++
    if (!t.isCompleted) info.active++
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
