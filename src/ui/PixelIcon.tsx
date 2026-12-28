/**
 * Tiny pixel pictures in the tree's style (8×8), for boards and the calendar.
 * `f` is the caller's colour. Decorative: say the meaning in text beside it.
 */
const COLORS: Readonly<Record<string, string>> = {
  g: '#5fae4e', d: '#3b7a3a', b: '#8a5a33', s: '#5b3b23', l: '#c99a5b', y: '#f6c945', h: '#fff3b8', m: '#dfe6f5', f: 'currentColor',
}

const SPRITES = {
  seed: ['........', '....g...', '...gg...', '...bb...', '..blbb..', '..bbbb..', 'ssssssss', '.ssssss.'],
  sprout: ['........', '.gg..gg.', '.ggg.gg.', '..ggdg..', '....d...', '....d...', 'ssssssss', '.ssssss.'],
  sapling: ['..gggg..', '.gggdgg.', '.gdgggg.', '..gggg..', '...bb...', '...bb...', 'ssssssss', '.ssssss.'],
  bud: ['..gfgg..', '.ggggfg.', '.fgdggg.', '..ggfg..', '...bb...', '...bb...', 'ssssssss', '.ssssss.'],
  fruit: ['....d...', '...dgg..', '..ffff..', '.fhffff.', '.ffffff.', '.ffffff.', '..ffff..', '........'],
  basket: ['..bbbb..', '.b....b.', '.bfgyfb.', 'llllllll', 'blblblbl', 'lblblblb', 'blblblbl', '.bbbbbb.'],
  leaf: ['......gg', '...ggggg', '..gggdgg', '.gggdgg.', '.ggdggg.', '.gdggg..', '.dgg....', 'd.......'],
  sun: ['y..yy..y', '..yyyy..', '.yyhhyy.', 'yyhhhhyy', 'yyhhhhyy', '.yyhhyy.', '..yyyy..', 'y..yy..y'],
  moon: ['..mmm...', '.mm.....', 'mm......', 'mm......', 'mm.....m', '.mm..mm.', '..mmmm..', '........'],
} as const

export type PixelName = keyof typeof SPRITES

export function PixelIcon({ name, color, className = 'h-4 w-4' }: { name: PixelName; color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges" className={`shrink-0 ${className}`} style={color ? { color } : undefined}>
      {SPRITES[name].flatMap((row, y) =>
        [...row].map((c, x) => (c === '.' ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={COLORS[c]} />)),
      )}
    </svg>
  )
}
