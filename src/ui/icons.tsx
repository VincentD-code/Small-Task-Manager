/** Line icons (24 px grid), drawn for the dock and toolbars. Decorative. */
const PATHS = {
  tasks: 'M5 19C5 10 10 5 20 4c0 9-4 15-12 15-1 0-2-.3-3-1M5 21c1-5 4-9 9-11',
  focus: 'M6 3h12M6 21h12M7 3c0 5 3 6 5 9 2-3 5-4 5-9M7 21c0-5 3-6 5-9 2 3 5 4 5 9M10 18h4',
  tree: 'M12 21v-9M12 16l-3-2M12 14l3-2M8 14a4 4 0 0 1-1-7.8A5 5 0 0 1 17 6a4 4 0 0 1-1 8M8 21h8',
  stats: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11.5v.5h.5M16 3.5A9 9 0 0 1 20.5 8',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  dev: 'M8 7l-5 5 5 5M16 7l5 5-5 5',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l4.5 4.5',
  bank: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4',
  plus: 'M12 5v14M5 12h14',
  sync: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}
