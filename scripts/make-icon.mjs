/**
 * Draws the app icon (a tree growing through an hourglass) on a 32 × 32
 * pixel grid and writes every file in public/ from it:
 *   node scripts/make-icon.mjs [output folder]
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'

const N = 32
const BG = '#0c0a09'
const out = process.argv[2] ?? 'public'
const grid = Array.from({ length: N }, () => Array(N).fill(BG))
const put = (x, y, c) => {
  if (x >= 0 && y >= 0 && x < N && y < N) grid[y][x] = c
}
/** Columns from the middle seam: 0 for the two centre columns. */
const off = (x) => (x < 16 ? 15 - x : x - 16)

// Inside half-width of the glass, rows 5 to 26.
const TOP = 5
const GLASS = [10, 10, 10, 10, 10, 9, 8, 7, 5, 3, 2, 2, 3, 5, 7, 8, 9, 10, 10, 10, 10, 10]
const inside = (x, y) => off(x) < (GLASS[y - TOP] ?? 0)

for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    if (inside(x, y)) put(x, y, '#16241f')
    else if (y >= TOP && y < TOP + GLASS.length && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(x + a, y + b))) {
      put(x, y, x < 16 ? '#a7dcd4' : '#6fa8a3')
    }
  }
}

// Sand: a mound in the bottom bulb.
for (let y = 21; y <= 26; y++) {
  for (let x = 0; x < N; x++) {
    if (!inside(x, y) || y < 22 + Math.floor(off(x) / 4)) continue
    const surface = y === 22 + Math.floor(off(x) / 4)
    put(x, y, surface ? '#fcd34d' : (x * 7 + y * 5) % 6 === 0 ? '#b45309' : '#d9921a')
  }
}

// Trunk through the neck, then roots into the sand.
for (let y = 11; y <= 23; y++) {
  put(15, y, '#a8693a')
  put(16, y, '#7a4522')
}
for (const [x, y] of [[14, 21], [14, 22], [13, 23], [12, 24], [11, 24], [15, 24], [14, 25]]) put(x, y, '#8a5229')
for (const [x, y] of [[17, 21], [17, 22], [18, 23], [19, 24], [20, 24], [16, 24], [17, 25]]) put(x, y, '#6b3c1d')

// Canopy: overlapping clumps, lit from the upper left.
const CLUMPS = [[10.5, 9.5, 3.4], [20.5, 9.5, 3.4], [15.5, 8.2, 3.6], [13, 10.6, 2.6], [18, 10.6, 2.6]]
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const hit = CLUMPS.map(([cx, cy, r]) => ({ d: Math.hypot(x - cx, y - cy) / r, light: (cx - x + cy - y) / r })).filter((c) => c.d <= 1)
    if (hit.length === 0 || !inside(x, y)) continue
    const light = Math.max(...hit.map((c) => c.light))
    put(x, y, light > 0.75 ? '#a3e635' : light > -0.1 ? '#4fa33a' : '#2c6e35')
  }
}

// Rainbow fruits, each with a glint.
for (const [x, y, c, glint] of [[9, 9, '#ef4444', '#fecaca'], [15, 6, '#c084fc', '#f3e8ff'], [21, 9, '#facc15', '#fef9c3'], [15, 10, '#38bdf8', '#e0f2fe']]) {
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(x + a, y + b, c)
  put(x, y, glint)
}

// Gold caps.
for (let x = 3; x < 29; x++) {
  const shade = x < 16
  for (const y of [2, 27]) put(x, y, shade ? '#fde68a' : '#fbbf24')
  for (const y of [3, 28]) put(x, y, shade ? '#fbbf24' : '#d97706')
  for (const y of [4, 29]) if (x > 3 && x < 28) put(x, y, '#92400e')
}

/** One rect per run of equal pixels. */
function svg() {
  let rects = ''
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; ) {
      let end = x + 1
      while (end < N && grid[y][end] === grid[y][x]) end++
      if (grid[y][x] !== BG) rects += `<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${grid[y][x]}"/>`
      x = end
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="${BG}"/>${rects}</svg>\n`
}

/** Whole-pixel scale, centred on the background colour. */
function png(size) {
  const scale = Math.floor(size / N)
  const pad = Math.floor((size - N * scale) / 2)
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = grid[Math.floor((y - pad) / scale)]?.[Math.floor((x - pad) / scale)] ?? BG
      raw.writeUIntBE(Number.parseInt(c.slice(1), 16), y * (size * 3 + 1) + 1 + x * 3, 3)
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const len = Buffer.alloc(4)
    const crc = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0)
  head.writeUInt32BE(size, 4)
  head.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

writeFileSync(join(out, 'favicon.svg'), svg())
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) writeFileSync(join(out, name), png(size))
