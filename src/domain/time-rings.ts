/** The tree-ring clock: how far the day and the week have come (local time). Pure. */

/** Share of the local day gone, 0 to 1. */
export function dayShare(d: Date): number {
  return (d.getHours() * 60 + d.getMinutes()) / 1440
}

/** Share of the week gone, Monday first, 0 to 1. */
export function weekShare(d: Date): number {
  return (((d.getDay() + 6) % 7) + dayShare(d)) / 7
}

export function greeting(d: Date): string {
  const h = d.getHours()
  if (h < 5) return 'Still up?'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}
