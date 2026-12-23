export interface GrowthNode {
  id: number
  parentId: number | null
  x: number
  y: number
  area: number
  thickness: number
  isTip: boolean
  /**
   * Branch order (Weber & Penn style hierarchy): 0 = trunk/leader, 1 = main
   * limb, 2 = branch, 3 = twig. A new node keeps its parent's order unless
   * the parent already has a child (a fork), in which case it steps up one,
   * capped at 3. Legacy saves without order derive it in sanitizeTree.
   */
  order: number
}

export type AttractionPointType = 'trunk' | 'crown'

export interface AttractionPoint {
  x: number
  y: number
  alive: boolean
  type: AttractionPointType
}

export interface TreeGrowthState {
  version: number
  species: string
  seed: number
  rngCursor: number
  growthStage: number
  maxGrowthStage: number
  isFullyGrown: boolean
  nodes: GrowthNode[]
  points: AttractionPoint[]
}

export type AdornmentKind = 'none' | 'blossom' | 'berry' | 'samara'

export interface SpeciesAdornment {
  kind: Exclude<AdornmentKind, 'none'> | 'none'
  /** Fraction of eligible tips that carry an adornment (0..1). */
  density: number
  color: number
}

export interface CrownLobe {
  cx: number
  cy: number
  rx: number
  ry: number
}

export type GrowthArchitecture = 'colonize' | 'culms'

/** Where branches attach inside the crown envelope. */
export type BranchDistribution = 'even' | 'topHeavy' | 'random'

export interface SpeciesCanopy {
  crown: { cx: number; cy: number; rx: number; ry: number }
  /**
   * Structural growth mode. 'colonize' runs space colonization; 'culms'
   * grows jointed vertical stalks with side branches instead (bamboo —
   * SCA blobs can't read as grass). Drip/SCA are skipped for culms.
   */
  architecture: GrowthArchitecture
  /**
   * Sub-envelopes sampled for attraction points (multi-lobe crowns, stacked
   * conifer tiers). Defaults to [crown] when a species needs no lobes.
   */
  lobes: CrownLobe[]
  influenceRadius: number
  killRadius: number
  segmentLength: number
  sunlightBias: number
  jitter: number
  /**
   * Apical control (Pałubicki-style λ lite): 0..1, biases resources toward the
   * leader. Implemented as jitter damping on order-0 nodes — high values grow
   * straight trunks (pines), low values bush out (oaks).
   */
  apical: number
  maxThickness: number
  thicknessScale: number
  crownPoints: number
  /** Fresh fringe points injected per growTree call (continuous growth). */
  replenish: number
  trunkGuideTop: number
  rootCount: number
  rootDepth: number
  rootSpread: number
  adornment: SpeciesAdornment
  /**
   * Branch base→tip width multipliers (GenTree Thickness Start/End).
   * Tapered cone when end < start; columnar when equal. Optional —
   * defaults 1.0 / 0.55 keep legacy rows unchanged.
   */
  taperStart?: number
  taperEnd?: number
  /** Canopy blob radius multiplier (GenTree Cluster Size). Default 1. */
  clusterSize?: number
  /** Leaflet length multiplier (GenTree Leaf Size). Default 1. */
  leafSize?: number
  /** Blob/top-puff emission multiplier (GenTree Leaf Density). Default 1. */
  fillDensity?: number
  /** Where branches attach (GenTree Distribution). Default 'even'. */
  distribution?: BranchDistribution
}

export const WORLD_WIDTH = 100
export const WORLD_HEIGHT = 100
export const GROUND_Y = 88
export const TRUNK_X = 50
export const MAX_GROWTH_STAGE = 10
export const SCA_STEPS_PER_GROWTH = 8

const NONE_ADORN: SpeciesAdornment = { kind: 'none', density: 0, color: 0xffffff }

/** The single universal task-tree. Legacy species ids stay valid so old
 * archives still render; new growth always uses GROVE_SPECIES. Extra
 * species can be re-added here later (see archive/cultivation-system). */
export const GROVE_SPECIES = 'grove'

const SPECIES_CANOPY: Record<string, SpeciesCanopy> = {
  grove: { crown: { cx: 50, cy: 30, rx: 30, ry: 22 }, lobes: [{ cx: 38, cy: 32, rx: 18, ry: 15 }, { cx: 50, cy: 26, rx: 20, ry: 18 }, { cx: 62, cy: 32, rx: 18, ry: 15 }], influenceRadius: 30, killRadius: 4, segmentLength: 3.5, sunlightBias: 0.35, jitter: 0.15, architecture: 'colonize', apical: 0.4, maxThickness: 6, thicknessScale: 0.8, crownPoints: 320, replenish: 45, trunkGuideTop: 38, rootCount: 4, rootDepth: 8, rootSpread: 14, adornment: NONE_ADORN },
  willow: { crown: { cx: 50, cy: 33, rx: 37, ry: 26 }, lobes: [{ cx: 50, cy: 28, rx: 30, ry: 20 }, { cx: 50, cy: 40, rx: 34, ry: 16 }], influenceRadius: 32, killRadius: 4, segmentLength: 3.2, sunlightBias: -0.2, jitter: 0.18, architecture: 'colonize', apical: 0.5, maxThickness: 5, thicknessScale: 0.8, crownPoints: 340, replenish: 50, trunkGuideTop: 42, rootCount: 4, rootDepth: 7, rootSpread: 18, clusterSize: 1.1, leafSize: 1.1, distribution: 'random', adornment: NONE_ADORN },
  cherry_blossom: { crown: { cx: 50, cy: 29, rx: 30, ry: 21 }, lobes: [{ cx: 39, cy: 31, rx: 17, ry: 14 }, { cx: 50, cy: 25, rx: 19, ry: 16 }, { cx: 61, cy: 31, rx: 17, ry: 14 }], influenceRadius: 30, killRadius: 4, segmentLength: 3.4, sunlightBias: 0.32, jitter: 0.16, architecture: 'colonize', apical: 0.5, maxThickness: 5, thicknessScale: 0.75, crownPoints: 330, replenish: 45, trunkGuideTop: 38, rootCount: 3, rootDepth: 6, rootSpread: 12, adornment: { kind: 'blossom', density: 0.5, color: 0xf4a4b8 } },
  pine: { crown: { cx: 50, cy: 40, rx: 22, ry: 32 }, lobes: [{ cx: 50, cy: 64, rx: 22, ry: 8 }, { cx: 50, cy: 53, rx: 19, ry: 8 }, { cx: 50, cy: 42, rx: 15, ry: 8 }, { cx: 50, cy: 31, rx: 11, ry: 7 }, { cx: 50, cy: 21, rx: 7, ry: 6 }, { cx: 50, cy: 11, rx: 4, ry: 5 }, { cx: 50, cy: 6, rx: 2.5, ry: 3.5 }], influenceRadius: 26, killRadius: 3.5, segmentLength: 3, sunlightBias: 0.5, jitter: 0.12, architecture: 'colonize', apical: 0.9, maxThickness: 5, thicknessScale: 0.75, crownPoints: 300, replenish: 40, trunkGuideTop: 6, rootCount: 3, rootDepth: 6, rootSpread: 10, taperEnd: 0.45, clusterSize: 0.85, leafSize: 0.9, distribution: 'even', adornment: NONE_ADORN },
  bamboo: { crown: { cx: 50, cy: 25, rx: 5, ry: 30 }, lobes: [{ cx: 50, cy: 25, rx: 5, ry: 30 }], influenceRadius: 24, killRadius: 3, segmentLength: 4, sunlightBias: 0.85, jitter: 0.05, architecture: 'culms', apical: 0.8, maxThickness: 3, thicknessScale: 0.6, crownPoints: 120, replenish: 20, trunkGuideTop: 18, rootCount: 2, rootDepth: 4, rootSpread: 6, adornment: { kind: 'samara', density: 0.15, color: 0xd8c890 } },
  maple: { crown: { cx: 50, cy: 31, rx: 34, ry: 24 }, lobes: [{ cx: 36, cy: 33, rx: 19, ry: 16 }, { cx: 50, cy: 26, rx: 21, ry: 18 }, { cx: 64, cy: 33, rx: 19, ry: 16 }], influenceRadius: 32, killRadius: 4, segmentLength: 3.6, sunlightBias: 0.3, jitter: 0.2, architecture: 'colonize', apical: 0.4, maxThickness: 6, thicknessScale: 0.8, crownPoints: 330, replenish: 45, trunkGuideTop: 38, rootCount: 4, rootDepth: 8, rootSpread: 15, clusterSize: 1.1, adornment: { kind: 'samara', density: 0.3, color: 0xe08a4a } },
  juniper: { crown: { cx: 50, cy: 35, rx: 24, ry: 16 }, lobes: [{ cx: 40, cy: 36, rx: 15, ry: 11 }, { cx: 60, cy: 36, rx: 15, ry: 11 }], influenceRadius: 26, killRadius: 4, segmentLength: 3, sunlightBias: 0.22, jitter: 0.28, architecture: 'colonize', apical: 0.6, maxThickness: 5, thicknessScale: 0.7, crownPoints: 260, replenish: 35, trunkGuideTop: 44, rootCount: 3, rootDepth: 7, rootSpread: 12, adornment: { kind: 'berry', density: 0.35, color: 0x4a5aa8 } },
  redwood: { crown: { cx: 50, cy: 30, rx: 16, ry: 28 }, lobes: [{ cx: 50, cy: 55, rx: 16, ry: 7 }, { cx: 50, cy: 45, rx: 14, ry: 7 }, { cx: 50, cy: 35, rx: 12, ry: 7 }, { cx: 50, cy: 25, rx: 9, ry: 6 }, { cx: 50, cy: 15, rx: 6, ry: 6 }, { cx: 50, cy: 8, rx: 3, ry: 4 }], influenceRadius: 28, killRadius: 3.5, segmentLength: 3, sunlightBias: 0.45, jitter: 0.1, architecture: 'colonize', apical: 0.9, maxThickness: 7, thicknessScale: 0.85, crownPoints: 300, replenish: 45, trunkGuideTop: 6, rootCount: 3, rootDepth: 6, rootSpread: 11, taperStart: 1.1, taperEnd: 0.5, clusterSize: 0.9, distribution: 'even', adornment: NONE_ADORN },
  bonsai: { crown: { cx: 50, cy: 36, rx: 18, ry: 12 }, lobes: [{ cx: 43, cy: 37, rx: 11, ry: 8 }, { cx: 57, cy: 37, rx: 11, ry: 8 }], influenceRadius: 22, killRadius: 4, segmentLength: 2.6, sunlightBias: 0.3, jitter: 0.18, architecture: 'colonize', apical: 0.5, maxThickness: 4, thicknessScale: 0.7, crownPoints: 220, replenish: 30, trunkGuideTop: 48, rootCount: 3, rootDepth: 5, rootSpread: 10, adornment: { kind: 'blossom', density: 0.25, color: 0xe8b8c8 } },
  ginseng: { crown: { cx: 50, cy: 34, rx: 20, ry: 13 }, lobes: [{ cx: 42, cy: 35, rx: 12, ry: 9 }, { cx: 58, cy: 35, rx: 12, ry: 9 }], influenceRadius: 24, killRadius: 4, segmentLength: 2.8, sunlightBias: 0.3, jitter: 0.2, architecture: 'colonize', apical: 0.5, maxThickness: 5, thicknessScale: 0.75, crownPoints: 240, replenish: 32, trunkGuideTop: 46, rootCount: 5, rootDepth: 9, rootSpread: 14, adornment: { kind: 'berry', density: 0.5, color: 0xc83a3a } },
  lotus: { crown: { cx: 50, cy: 27, rx: 24, ry: 19 }, lobes: [{ cx: 40, cy: 29, rx: 14, ry: 12 }, { cx: 60, cy: 29, rx: 14, ry: 12 }], influenceRadius: 28, killRadius: 4, segmentLength: 3.2, sunlightBias: 0.5, jitter: 0.14, architecture: 'colonize', apical: 0.5, maxThickness: 5, thicknessScale: 0.75, crownPoints: 300, replenish: 40, trunkGuideTop: 34, rootCount: 3, rootDepth: 6, rootSpread: 12, adornment: { kind: 'blossom', density: 0.6, color: 0xf5c8d8 } },
  yggdrasil: { crown: { cx: 50, cy: 23, rx: 40, ry: 30 }, lobes: [{ cx: 30, cy: 26, rx: 20, ry: 18 }, { cx: 50, cy: 18, rx: 22, ry: 20 }, { cx: 70, cy: 26, rx: 20, ry: 18 }, { cx: 50, cy: 34, rx: 24, ry: 14 }], influenceRadius: 38, killRadius: 4.5, segmentLength: 3.8, sunlightBias: 0.4, jitter: 0.16, architecture: 'colonize', apical: 0.6, maxThickness: 7, thicknessScale: 0.9, crownPoints: 380, replenish: 60, trunkGuideTop: 30, rootCount: 5, rootDepth: 10, rootSpread: 18, adornment: { kind: 'blossom', density: 0.2, color: 0xffd880 } },
  baobab: { crown: { cx: 50, cy: 37, rx: 38, ry: 12 }, lobes: [{ cx: 32, cy: 37, rx: 20, ry: 9 }, { cx: 68, cy: 37, rx: 20, ry: 9 }], influenceRadius: 30, killRadius: 4.5, segmentLength: 3, sunlightBias: 0.25, jitter: 0.16, architecture: 'colonize', apical: 0.4, maxThickness: 7, thicknessScale: 0.9, crownPoints: 320, replenish: 45, trunkGuideTop: 46, rootCount: 5, rootDepth: 8, rootSpread: 20, taperStart: 1.2, taperEnd: 0.9, clusterSize: 0.9, adornment: { kind: 'blossom', density: 0.15, color: 0xf5f0e6 } },
  sakura: { crown: { cx: 50, cy: 29, rx: 32, ry: 21 }, lobes: [{ cx: 39, cy: 31, rx: 18, ry: 14 }, { cx: 50, cy: 25, rx: 20, ry: 16 }, { cx: 61, cy: 31, rx: 18, ry: 14 }], influenceRadius: 30, killRadius: 4, segmentLength: 3.4, sunlightBias: 0.3, jitter: 0.18, architecture: 'colonize', apical: 0.5, maxThickness: 5, thicknessScale: 0.75, crownPoints: 330, replenish: 45, trunkGuideTop: 38, rootCount: 3, rootDepth: 6, rootSpread: 12, fillDensity: 1.15, adornment: { kind: 'blossom', density: 0.55, color: 0xffb7c5 } },
}

export function getSpeciesCanopy(species: string): SpeciesCanopy {
  const custom = customCanopy.get(species)
  // A custom row with a built-in id is a Dev-tab retune: it applies only
  // while overrides are on (dev mode), so experiments never reshape real
  // trees. Brand-new custom ids always resolve to their row.
  if (custom && (builtinOverrides || !(species in SPECIES_CANOPY))) return custom
  return clampCanopy(SPECIES_CANOPY[species] ?? SPECIES_CANOPY[GROVE_SPECIES])
}

let builtinOverrides = false

/** Let custom rows retune built-in species (the app turns this on in dev mode only). */
export function setBuiltinCanopyOverrides(enabled: boolean): void {
  builtinOverrides = enabled
}

/**
 * Guardrail-clamp a canopy row (TIC-80 min/max per knob): every number is
 * finited, densities live in 0..1, counts are integers >= 0, envelopes keep
 * positive radii. Corrupt/imported rows degrade to safe defaults instead of
 * stalling the sim. Pure for testing.
 */
export function clampCanopy(canopy: SpeciesCanopy): SpeciesCanopy {
  const num = (v: unknown, fallback: number, min: number, max: number): number => {
    const n = typeof v === 'number' ? v : fallback
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, n))
  };
  const fixLobe = (l: CrownLobe): CrownLobe => ({
    cx: num(l?.cx, 50, 0, WORLD_WIDTH),
    cy: num(l?.cy, 30, 0, GROUND_Y),
    rx: num(l?.rx, 10, 1, WORLD_WIDTH),
    ry: num(l?.ry, 10, 1, GROUND_Y),
  });
  const lobes = Array.isArray(canopy.lobes) && canopy.lobes.length > 0
    ? canopy.lobes.map(fixLobe)
    : [fixLobe(canopy.crown)];
  const dist = canopy.distribution
  return {
    ...canopy,
    crown: fixLobe(canopy.crown),
    lobes,
    architecture: canopy.architecture === 'culms' ? 'culms' : 'colonize',
    influenceRadius: num(canopy.influenceRadius, 28, 1, 60),
    killRadius: num(canopy.killRadius, 4, 0.5, 20),
    segmentLength: num(canopy.segmentLength, 3.2, 0.5, 12),
    sunlightBias: num(canopy.sunlightBias, 0.3, -1, 1),
    jitter: num(canopy.jitter, 0.15, 0, 1),
    apical: num(canopy.apical, 0.5, 0, 1),
    maxThickness: num(canopy.maxThickness, 5, 1, 20),
    thicknessScale: num(canopy.thicknessScale, 0.8, 0.1, 3),
    crownPoints: Math.max(0, Math.floor(num(canopy.crownPoints, 300, 0, 2000))),
    replenish: Math.max(0, Math.floor(num(canopy.replenish, 40, 0, 500))),
    trunkGuideTop: num(canopy.trunkGuideTop, 38, 0, GROUND_Y),
    rootCount: Math.max(0, Math.floor(num(canopy.rootCount, 3, 0, 12))),
    rootDepth: num(canopy.rootDepth, 7, 0, 30),
    rootSpread: num(canopy.rootSpread, 12, 0, 60),
    taperStart: num(canopy.taperStart, 1.0, 0.2, 2),
    taperEnd: num(canopy.taperEnd, 0.55, 0.1, 2),
    clusterSize: num(canopy.clusterSize, 1, 0.4, 2),
    leafSize: num(canopy.leafSize, 1, 0.4, 2.5),
    fillDensity: num(canopy.fillDensity, 1, 0, 2.5),
    distribution: dist === 'topHeavy' || dist === 'random' ? dist : 'even',
  }
}

/** Versioned canopy preset file format (GenTree preset import/export). */
export const CANOPY_PRESET_VERSION = 1

const customCanopy = new Map<string, SpeciesCanopy>()

function isValidSpeciesId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-z0-9_]{1,24}$/.test(id)
}

/** Persistable snapshot of the custom rows (the app layer stores it). */
export function exportCustomCanopies(): { version: number; rows: Record<string, SpeciesCanopy> } {
  return { version: CANOPY_PRESET_VERSION, rows: Object.fromEntries(customCanopy) }
}

/**
 * Replace the custom rows from a stored snapshot (see exportCustomCanopies).
 * Corrupt snapshots or rows are skipped, never fatal. Returns rows loaded.
 */
export function loadCustomCanopies(snapshot: unknown): number {
  customCanopy.clear()
  const parsed = snapshot as { version?: unknown; rows?: unknown } | null
  if (parsed?.version !== CANOPY_PRESET_VERSION || typeof parsed.rows !== 'object' || !parsed.rows) return 0
  for (const [id, row] of Object.entries(parsed.rows as Record<string, unknown>)) {
    if (!isValidSpeciesId(id) || typeof row !== 'object' || !row) continue
    try {
      customCanopy.set(id, clampCanopy(row as SpeciesCanopy))
    } catch {
      // Skip corrupt rows; the rest still load.
    }
  }
  return customCanopy.size
}

/** Register (or retune) a species canopy: clamped and live (the caller persists, see platform/canopy-presets). */
export function registerCustomCanopy(species: string, canopy: SpeciesCanopy): SpeciesCanopy {
  if (!isValidSpeciesId(species)) throw new Error(`Invalid species id: ${String(species)}`)
  const fixed = clampCanopy(canopy)
  customCanopy.set(species, fixed)
  return fixed
}

/** Drop a custom row (built-ins are unaffected). Returns true when removed. */
export function resetCustomCanopy(species: string): boolean {
  return customCanopy.delete(species)
}

/** Ids with custom rows (for UI + tests). */
export function listCustomCanopies(): string[] {
  return [...customCanopy.keys()]
}

/** Serialize one species row to a versioned preset file. */
export function exportCanopyPreset(species: string): string {
  if (!isValidSpeciesId(species)) throw new Error(`Invalid species id: ${String(species)}`)
  return JSON.stringify(
    { app: 'task-tree-canopy', version: CANOPY_PRESET_VERSION, species, canopy: getSpeciesCanopy(species) },
    null,
    2,
  )
}

/**
 * Parse + register a preset file (atomic: validation first, nothing applied
 * on failure). Throws named errors for invalid JSON, wrong app/version,
 * bad species id, or a non-object canopy.
 */
export function importCanopyPreset(text: string): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Invalid preset file: not JSON')
  }
  const p = parsed as { app?: unknown; version?: unknown; species?: unknown; canopy?: unknown }
  if (p?.app !== 'task-tree-canopy') throw new Error('Not a task-tree canopy preset')
  if (p?.version !== CANOPY_PRESET_VERSION) throw new Error(`Unsupported preset version: ${String(p?.version)}`)
  if (!isValidSpeciesId(p?.species)) throw new Error('Preset has an invalid species id')
  if (typeof p?.canopy !== 'object' || !p?.canopy) throw new Error('Preset has no canopy row')
  registerCustomCanopy(p.species, p.canopy as SpeciesCanopy)
  return p.species
}

export function makeSeed(): number {
  try {
    const cryptoObj = (globalThis as unknown as { crypto?: { getRandomValues?: (a: Uint32Array) => void; randomUUID?: () => string } }).crypto
    if (cryptoObj?.getRandomValues) {
      const arr = new Uint32Array(1)
      cryptoObj.getRandomValues(arr)
      return arr[0] >>> 0
    }
  } catch {
    // fall through to Math.random fallback
  }
  return (Date.now() ^ Math.floor(Math.random() * 4294967295)) >>> 0
}

export class SeededRandom {
  private state: number

  constructor(cursor: number) {
    this.state = cursor >>> 0
  }

  next(): number {
    this.state |= 0
    this.state = this.state + 1831565813 | 0
    let t = Math.imul(this.state ^ this.state >>> 15, 1 | this.state)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min)
  }

  chance(p: number): boolean {
    return this.next() < p
  }

  getCursor(): number {
    return this.state
  }
}

/** Lobes to sample, falling back to the single crown envelope. */
function canopyLobes(canopy: SpeciesCanopy): CrownLobe[] {
  return canopy.lobes.length > 0 ? canopy.lobes : [{ ...canopy.crown }]
}

/**
 * Every maximal order-0 path: each starts at the root or at an order-0
 * node whose parent is not order-0 (bamboo grows several culms from one
 * root), then follows order-0 children to the apex. Branch order steps up
 * on forks, so paths never branch; ambiguous legacy saves fall back to the
 * lowest child id. Pure for testing — drives unified wood strips.
 */
export function orderZeroChains(
  nodes: { id: number; parentId: number | null; order?: number }[],
): number[][] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const orderOf = (id: number): number => byId.get(id)?.order ?? 0
  // Lowest order-0 child per parent: later siblings head their own chains
  // (bamboo grows several culms from one root; only the first continues it).
  const firstKid = new Map<number, number>()
  for (const n of nodes) {
    if ((n.order ?? 0) !== 0 || n.parentId === null) continue
    const prev = firstKid.get(n.parentId)
    if (prev === undefined || n.id < prev) firstKid.set(n.parentId, n.id)
  }
  const heads = nodes
    .filter((n) => {
      if ((n.order ?? 0) !== 0) return false
      if (n.parentId === null) return true
      if (orderOf(n.parentId) !== 0) return true
      return firstKid.get(n.parentId) !== n.id
    })
    .sort((a, b) => a.id - b.id)
  const chains: number[][] = []
  const covered = new Set<number>()
  for (const head of heads) {
    if (covered.has(head.id)) continue
    const chain = [head.id]
    const seen = new Set([head.id])
    let cur = head
    for (let guard = 0; guard < nodes.length; guard++) {
      const kids = nodes
        .filter((n) => n.parentId === cur.id && (n.order ?? 0) === 0 && !seen.has(n.id))
        .sort((a, b) => a.id - b.id)
      if (kids.length === 0) break
      cur = kids[0]
      chain.push(cur.id)
      seen.add(cur.id)
    }
    for (const id of chain) covered.add(id)
    chains.push(chain)
  }
  return chains
}

/**
 * Order-0 leader chain (the trunk): root id → … → apex id following
 * order-0 children. Branch order steps up on forks, so the leader is
 * unbranched by construction; ambiguous legacy saves fall back to the
 * lowest child id. Pure for testing — drives the unified trunk strip.
 */
export function trunkChainIds(
  nodes: { id: number; parentId: number | null; order?: number }[],
): number[] {
  return orderZeroChains(nodes)[0] ?? []
}

/** Pick a lobe weighted by ellipse area (rx*ry), shaped by distribution. */
export function pickLobe(
  rng: SeededRandom,
  lobes: CrownLobe[],
  distribution: BranchDistribution = 'even',
): CrownLobe {
  if (lobes.length === 0) throw new Error('pickLobe needs at least one lobe')
  if (distribution === 'random' || lobes.length === 1) {
    return lobes[Math.floor(rng.next() * lobes.length)] ?? lobes[0]
  }
  let weight = (l: CrownLobe): number => Math.max(0.01, l.rx * l.ry)
  if (distribution === 'topHeavy') {
    const top = Math.min(...lobes.map((l) => l.cy))
    const bottom = Math.max(...lobes.map((l) => l.cy))
    const span = Math.max(1, bottom - top)
    weight = (l) => Math.max(0.01, l.rx * l.ry) * (1 + 1.2 * (1 - (l.cy - top) / span))
  }
  let total = 0
  for (const l of lobes) total += weight(l)
  let roll = rng.next() * total
  for (const l of lobes) {
    roll -= weight(l)
    if (roll <= 0) return l
  }
  return lobes[lobes.length - 1]
}

/** Uniform sample inside a lobe; null when rejected by the ground fringe. */
function sampleLobe(rng: SeededRandom, lobe: CrownLobe, minRadius = 0): { x: number; y: number } | null {
  const { cx, cy, rx, ry } = lobe
  const u = rng.next()
  const v = rng.next()
  const r = Math.sqrt(minRadius + (1 - minRadius) * u)
  const theta = v * 2 * Math.PI
  const px = cx + r * Math.cos(theta) * rx
  const py = cy + r * Math.sin(theta) * ry
  if (py >= cy + ry * 0.7) return null
  return { x: px, y: py }
}

/**
 * Trunk guide points + multi-lobe crown samples.
 * Crown rejection (`py < cy + ry*0.7`) trims the bottom fringe so branches
 * don't start inside the ground; `sunlightBias` (>0 pulls up, <0 weeps down
 * e.g. willow -0.2) is applied per crown pull in scaIteration.
 */
function generateAttractionPoints(rng: SeededRandom, canopy: SpeciesCanopy): AttractionPoint[] {
  const points: AttractionPoint[] = []

  for (let y = GROUND_Y - 5; y > canopy.trunkGuideTop; y -= 5) {
    points.push({ x: TRUNK_X + rng.range(-1, 1), y, alive: true, type: 'trunk' })
  }

  const lobes = canopyLobes(canopy)
  const dist = canopy.distribution ?? 'even'
  let generated = 0
  let guard = 0
  while (generated < canopy.crownPoints && guard < canopy.crownPoints * 20) {
    guard++
    const s = sampleLobe(rng, pickLobe(rng, lobes, dist))
    if (!s) continue
    points.push({ x: s.x, y: s.y, alive: true, type: 'crown' })
    generated++
  }

  return points
}

/**
 * Continuous growth: drip fresh points every SCA iteration. Two crown feeds:
 * - interior: uniform lobe samples. Useless in a densely packed crown (they
 *   die in kill radius on contact) but productive wherever shedding opened
 *   gaps — this is the self-organizing loop (grow → shed → regrow).
 * - shell: just outside the lobes (1.0-1.12x). Draws the frontier outward
 *   slowly; modest so the mass can't ratchet across the world.
 * Plus a trunk feed (2/iter along the trunk line) so a tree missing its
 * guides rebuilds instead of bricking. Deterministic in the shared stream.
 */
/**
 * Highest (largest y) live node near the trunk line: the tip of the grown
 * trunk to extend. Null when no usable trunk node exists.
 */
function trunkBase(nodes: GrowthNode[]): number | null {
  let best: number | null = null
  for (const n of nodes) {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    if (Math.abs(n.x - TRUNK_X) > 6) continue
    if (best === null || n.y > best) best = n.y
  }
  return best
}

function replenishPoints(
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  count: number,
  nodes: GrowthNode[],
): AttractionPoint[] {
  const points: AttractionPoint[] = []
  const lobes = canopyLobes(canopy)
  // Ceiling for upward attraction: pads must not ratchet past the envelope
  // top (probed: willow piled at y=0). Above-canopy mass finds these points
  // inside kill range (harmless); below-canopy mass gets pulled up.
  let topLimit = Infinity
  for (const l of lobes) topLimit = Math.min(topLimit, l.cy - l.ry)
  topLimit -= 2
  const want = Math.max(0, Math.floor(count))
  let guard = 0
  while (points.length < want && guard < want * 20 + 10) {
    guard++
    if (rng.next() < 0.5) {
      const s = sampleLobe(rng, pickLobe(rng, lobes, canopy.distribution ?? 'even'))
      if (!s) continue
      points.push({ x: s.x, y: s.y, alive: true, type: 'crown' })
    } else {
      const lobe = pickLobe(rng, lobes, canopy.distribution ?? 'even')
      const theta = rng.next() * 2 * Math.PI
      const rr = 1.0 + rng.next() * 0.12
      const px = lobe.cx + Math.cos(theta) * lobe.rx * rr
      const py = lobe.cy + Math.sin(theta) * lobe.ry * rr
      if (py >= lobe.cy + lobe.ry * 0.7) continue
      // No upward ratchet past the envelope top (probed: willow piled at
      // y=0); the interior feed already covers the space below.
      if (py < topLimit) continue
      points.push({ x: px, y: py, alive: true, type: 'crown' })
    }
  }
  // Trunk feed: extend from the live trunk tip when one exists (guaranteed
  // in pull range: 8-22 units above it), else fall back to full-range guides
  // (a healthy complete trunk kills these on contact — harmless).
  const base = trunkBase(nodes)
  for (let i = 0; i < 2; i++) {
    const y = base === null
      ? rng.range(canopy.trunkGuideTop, GROUND_Y)
      : Math.min(GROUND_Y - 1, Math.max(canopy.trunkGuideTop, base - (8 + rng.next() * 14)))
    points.push({ x: TRUNK_X + rng.range(-1, 1), y, alive: true, type: 'trunk' })
  }
  return points
}

/** Per-iteration drip: at least a handful even for sparse species. */
function dripCount(canopy: SpeciesCanopy): number {
  const flow = Number.isFinite(canopy.replenish) ? Math.max(0, Math.floor(canopy.replenish)) : 0
  return Math.max(5, Math.ceil(flow / 3))
}

/** Max culms on a bamboo stand (3 base + up to 2 with maturity). */
export const MAX_CULMS = 5

/**
 * Jointed-culm growth (bamboo architecture): vertical segmented stalks with
 * slight per-culm lean, extended 2 segments per call, plus short side
 * branches at new joints. New culms sprout from the root while below the
 * maturity cap. Deterministic in the shared rng stream. Returns progress.
 */
export function growCulms(
  nodes: GrowthNode[],
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  growthStage: number,
  nextIdRef: { next: number },
  newNodes: GrowthNode[],
): boolean {
  if (nodes.length === 0) return false
  const root = nodes.find((n) => n.parentId === null) ?? nodes[0]
  let madeProgress = false
  const spawn = (parentId: number, x: number, y: number, order: number): GrowthNode => {
    const node: GrowthNode = {
      id: nextIdRef.next++,
      parentId,
      x: Math.min(WORLD_WIDTH, Math.max(0, x)),
      y: Math.min(GROUND_Y, Math.max(0, y)),
      area: 0,
      thickness: 1,
      isTip: true,
      order,
    }
    nodes.push(node)
    newNodes.push(node)
    madeProgress = true
    return node
  }
  // Extend every living culm apex by two joints. The apex is the order-0 node
  // with no order-0 children — side branches (order 1+) must NOT freeze the
  // culm (real bamboo grows full height, then branches).
  const childOrders = new Map<number, Set<number>>()
  for (const n of nodes) {
    if (n.parentId === null) continue
    const set = childOrders.get(n.parentId) ?? new Set<number>()
    set.add(n.order)
    childOrders.set(n.parentId, set)
  }
  const apexes = nodes.filter((n) => {
    if (n.order !== 0 || n.id === root.id) return false
    const kids = childOrders.get(n.id)
    if (kids) {
      for (const o of kids) if (o === 0) return false
    }
    return true
  })
  for (const tip of apexes) {
    let x = tip.x
    let y = tip.y
    let parentId = tip.id
    const lean = (adornmentHash(tip.id, tip.id * 31 + 7) - 0.5) * 3
    for (let s = 0; s < 2; s++) {
      const jx = rng.range(-canopy.jitter, canopy.jitter) * 8 + lean * 0.15
      x = Math.min(WORLD_WIDTH, Math.max(0, x + jx))
      y = Math.max(0, y - canopy.segmentLength)
      const joint = spawn(parentId, x, y, 0)
      parentId = joint.id
      // Side branch at the new joint (about half the time).
      if (rng.chance(0.5)) {
        const dir = rng.next() < 0.5 ? -1 : 1
        const bx = Math.min(WORLD_WIDTH, Math.max(0, x + dir * canopy.segmentLength * 0.7))
        const by = Math.max(0, y - canopy.segmentLength * 0.3)
        const side = spawn(joint.id, bx, by, 1)
        if (rng.chance(0.5)) {
          spawn(
            side.id,
            Math.min(WORLD_WIDTH, Math.max(0, bx + dir * canopy.segmentLength * 0.5)),
            Math.max(0, by - canopy.segmentLength * 0.4),
            2,
          )
        }
      }
    }
  }
  // New culms from the root while below the maturity cap.
  const culms = nodes.filter((n) => n.parentId === root.id && n.order === 0).length
  const maxCulms = Math.min(MAX_CULMS, 3 + Math.floor(Math.max(0, growthStage) / 2))
  if (culms < maxCulms && (culms === 0 || rng.chance(0.4))) {
    spawn(root.id, root.x + rng.range(-4, 4), Math.max(0, root.y - canopy.segmentLength), 0)
  }
  if (madeProgress) updateThickness(nodes, canopy)
  return madeProgress
}

export interface StrandMark {
  tipId: number
  x: number
  y: number
  len: number
  sway: number
}

/** Cap on hanging strands per tree (willow signature, not a curtain). */
export const MAX_STRANDS = 60

/**
 * Pure derivation of weeping strands — hanging chains from branch tips.
 * Deterministic in (nodeId, seed); willow at stage 4+ only. No save change:
 * shared by the Pixi renderer and the 2D thumbnails.
 */
export function deriveStrands(
  nodes: { id: number; x: number; y: number; isTip: boolean }[],
  seed: number,
  growthStage: number,
  species: string,
): StrandMark[] {
  if (species !== 'willow' || growthStage < 4 || nodes.length <= 1) return []
  const marks: StrandMark[] = []
  for (const n of nodes) {
    if (!n.isTip || n.y >= GROUND_Y - 4) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    const h = adornmentHash(n.id, seed)
    if (h >= 0.55) continue
    marks.push({
      tipId: n.id,
      x: n.x,
      y: n.y,
      len: 8 + adornmentHash(n.id + 7919, seed) * 10,
      sway: (adornmentHash(n.id + 104729, seed) - 0.5) * 8,
    })
    if (marks.length >= MAX_STRANDS) break
  }
  return marks
}

/** Sagging vine between two branch points (TIC-80 draw_cable style). */
export interface VineMark {
  tipId: number
  x1: number
  y1: number
  x2: number
  y2: number
  sag: number
}

/** Hard cap: vines are accents, never a curtain. */
export const MAX_VINES = 16

/**
 * Estimated Pixi draw ops for one foliage repaint (petiole + fill + midrib
 * per leaflet, cable + riders per vine/strand, multi-circle adornments).
 * The wind ticker repaints foliage every frame, so this bounds per-frame
 * cost. Pure for testing.
 */
export const FOLIAGE_OP_BUDGET = 6000

export function countFoliageOps(marks: {
  leaflets: number
  blobs: number
  vines: number
  strands: number
  adornments: number
  fruits: number
}): number {
  return (
    marks.leaflets * 3 +
    marks.blobs +
    marks.vines * 3 +
    marks.strands * 4 +
    marks.adornments * 3 +
    marks.fruits * 3
  )
}

/** Above this many leaflets the painter drops midribs (saves ~1 op each). */
export const DENSE_LEAFLET_THRESHOLD = 800

/**
 * Pure derivation of sagging vines — never persisted. Picks deterministic
 * pairs of branch vertices and hangs a sagging cable between them (clean-room
 * take on the TIC-80 vine idea). All species at stage 4+, low density;
 * willow keeps its signature vertical strands separately. Deterministic in
 * (seed); same tree always yields the same vines.
 */
export function deriveVines(
  nodes: { id: number; parentId: number | null; x: number; y: number; isTip?: boolean; order?: number }[],
  seed: number,
  growthStage: number,
): VineMark[] {
  if (growthStage < 4 || nodes.length < 8) return []
  const verts = nodes.filter(
    (n) => Number.isFinite(n.x) && Number.isFinite(n.y) && n.y < GROUND_Y - 4 && n.parentId !== null,
  )
  if (verts.length < 2) return []
  const want = Math.min(MAX_VINES, 2 + Math.floor(nodes.length / 30))
  const marks: VineMark[] = []
  for (let attempt = 0; attempt < want * 8 && marks.length < want; attempt++) {
    if (adornmentHash(seed * 7 + attempt * 13, seed + attempt) >= 0.35) continue
    const a = verts[Math.floor(adornmentHash(attempt * 31 + 1, seed) * verts.length)]!
    const b = verts[Math.floor(adornmentHash(attempt * 37 + 5, seed + 7919) * verts.length)]!
    if (a.id === b.id) continue
    const dist = Math.hypot(a.x - b.x, a.y - b.y)
    if (!(dist > 4) || dist > 30) continue
    marks.push({
      tipId: a.id,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      sag: 3 + adornmentHash(attempt * 41 + 9, seed + 104729) * 6,
    })
  }
  return marks
}

/** Cap on direct twig additions per growth call. */
export const MAX_TWIGS_PER_GROWTH = 60

/**
 * Direct twig fill on order 1-2 laterals with room to grow: short children
 * in the parent's growth direction (plus upward bias and jitter) wherever no
 * existing node sits within 0.7x kill radius. No attraction points involved,
 * so this always finds work in a mature crown and every growth stage keeps
 * changing geometry. Order-0 leaders are exempt (clean trunks); tiny trees
 * are exempt (SCA owns early growth).
 */
export function twigFill(
  nodes: GrowthNode[],
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  nextIdRef: { next: number },
  newNodes: GrowthNode[],
): boolean {
  if (nodes.length <= 15) return false
  // Twig ceiling: detail stays inside the species envelope (and off the
  // world edge). Unbounded twig chains ratchet to y=0 and pile at the clamp
  // (probed: pine and willow both hit minY=0).
  let twigTop = Infinity
  for (const l of canopyLobes(canopy)) twigTop = Math.min(twigTop, l.cy - l.ry)
  twigTop -= 2
  const byId = new Map<number, GrowthNode>()
  const childCount = new Map<number, number>()
  for (const n of nodes) {
    byId.set(n.id, n)
    if (n.parentId !== null) childCount.set(n.parentId, (childCount.get(n.parentId) ?? 0) + 1)
  }
  // Below kill spacing so twigs can nestle between SCA branches; the parent
  // itself is excluded (it sits 0.8x segment away by construction).
  const minDist = canopy.killRadius * 0.6
  const grid = buildSpatialGrid(nodes, Math.max(1, canopy.killRadius))
  const cell = Math.max(1, canopy.killRadius)
  function neighborDist(x: number, y: number, parentId: number): number {
    let min = Infinity
    const gx = Math.floor(x / cell)
    const gy = Math.floor(y / cell)
    for (let ix = gx - 1; ix <= gx + 1; ix++) {
      for (let iy = gy - 1; iy <= gy + 1; iy++) {
        const bucket = grid.get(`${ix},${iy}`)
        if (!bucket) continue
        for (const idx of bucket) {
          const m = nodes[idx]
          if (m.id === parentId) continue
          if (Math.abs(m.x - x) > minDist && Math.abs(m.y - y) > minDist) continue
          const d = Math.hypot(m.x - x, m.y - y)
          if (d < min) min = d
        }
      }
    }
    return min
  }
  function twigTarget(parent: GrowthNode): { nx: number; ny: number } {
    const grand = parent.parentId !== null ? byId.get(parent.parentId) : undefined
    const dx = grand ? parent.x - grand.x : 0
    const dy = grand ? parent.y - grand.y : -1
    const len = Math.hypot(dx, dy) || 1
    const jitter = rng.range(-canopy.jitter, canopy.jitter)
    const cos = Math.cos(jitter)
    const sin = Math.sin(jitter)
    // Parent direction, rotated by jitter, biased upward (light seeking).
    let vx = (dx / len) * cos - (dy / len) * sin
    let vy = (dx / len) * sin + (dy / len) * cos - canopy.sunlightBias * 0.5
    const vlen = Math.hypot(vx, vy) || 1
    vx /= vlen
    vy /= vlen
    return {
      nx: Math.min(WORLD_WIDTH, Math.max(0, parent.x + vx * canopy.segmentLength * 0.8)),
      ny: Math.min(GROUND_Y, Math.max(0, parent.y + vy * canopy.segmentLength * 0.8)),
    }
  }
  function sprout(parent: GrowthNode, order: number, nx: number, ny: number): void {
    nodes.push({
      id: nextIdRef.next++,
      parentId: parent.id,
      x: nx,
      y: ny,
      area: 0,
      thickness: 1,
      isTip: true,
      order: Math.min(3, order + 1),
    })
    newNodes.push(nodes[nodes.length - 1])
    childCount.set(parent.id, (childCount.get(parent.id) ?? 0) + 1)
    added++
    madeProgress = true
  }
  // Least-crowded fallback: if room checks fail everywhere, the single best
  // spot still sprouts — progress is guaranteed while any order 1-3 node
  // with fewer than 3 children exists (tips always qualify).
  let best: { parent: GrowthNode; order: number; nx: number; ny: number; dist: number } | null = null
  let added = 0
  let madeProgress = false
  for (const parent of nodes) {
    if (added >= MAX_TWIGS_PER_GROWTH) break
    const order = Number.isInteger(parent.order) ? parent.order : 1
    // Order-3 laterals may also sprout (capped at 3); order-0 leaders stay
    // clean so trunks read as trunks.
    if (order < 1 || order > 3) continue
    if ((childCount.get(parent.id) ?? 0) >= 3) continue
    if (!rng.chance(order >= 3 ? 0.2 : 0.3 + 0.04 * order)) continue
    const spot = twigTarget(parent)
    // Stay inside the envelope and off the sky clamp: upward chains past the
    // lobes (or piling at y=0) read as glitches, not growth.
    if (spot.ny < twigTop) continue
    if (spot.ny < 2 && spot.ny <= parent.y) continue
    const d = neighborDist(spot.nx, spot.ny, parent.id)
    if (d <= minDist) {
      if (!best || d > best.dist) best = { parent, order, nx: spot.nx, ny: spot.ny, dist: d }
      continue
    }
    sprout(parent, order, spot.nx, spot.ny)
  }
  if (!madeProgress && best) sprout(best.parent, best.order, best.nx, best.ny)
  if (madeProgress) updateThickness(nodes, canopy)
  return madeProgress
}

/** Cap on twig removals per shed pass (shedding is thinning, not clearing). */
export const MAX_SHED_PER_GROWTH = 4

/**
 * Crown self-organization lite (Takenaka/Pałubicki-inspired). Three rules,
 * never touching order-0 leaders; small trees (≤20 nodes) never touched:
 * - shade: low-interior twig tips (order ≥ 2 below the crown's lower fringe)
 *   so the crown lifts and the bole reads (tip removal, no orphans);
 * - tip density: crowded tips thinned, most-crowded first;
 * - interior thin: crowded NON-tip junctions (order ≥ 1) removed with
 *   children reparented to the victim's parent — no orphans, and opens the
 *   interior gaps that keep pull-band points alive for regrowth. Without
 *   this, a saturated crown kills every fresh point on contact and growth
 *   stalls with a full world (probed).
 * Returns the removal count.
 */
const DENSE_NEIGHBORS = 6
const INTERIOR_NEIGHBORS = 10

export function shedWeakTwigs(nodes: GrowthNode[], canopy: SpeciesCanopy): number {
  if (nodes.length <= 20) return 0
  const victims: GrowthNode[] = []
  const victimIds = new Set<number>()
  const { cy, ry } = canopy.crown
  const shadeLine = cy + ry * 0.25
  const shaded = nodes.filter(
    (n) => n.isTip && (n.order ?? 3) >= 2 && n.parentId !== null && n.y > shadeLine,
  )
  shaded.sort((a, b) => b.y - a.y)
  for (const v of shaded.slice(0, MAX_SHED_PER_GROWTH)) {
    victims.push(v)
    victimIds.add(v.id)
  }
  const radius = canopy.killRadius + 1
  const countNeighbors = (n: GrowthNode): number => {
    let neighbors = 0
    for (const m of nodes) {
      if (m.id === n.id || victimIds.has(m.id)) continue
      if (Math.abs(m.x - n.x) > radius || Math.abs(m.y - n.y) > radius) continue
      if (Math.hypot(m.x - n.x, m.y - n.y) <= radius) neighbors++
      if (neighbors > INTERIOR_NEIGHBORS) break
    }
    return neighbors
  }
  if (victims.length < MAX_SHED_PER_GROWTH) {
    const crowded: { node: GrowthNode; neighbors: number }[] = []
    for (const n of nodes) {
      if (!n.isTip || (n.order ?? 3) < 1 || n.parentId === null || victimIds.has(n.id)) continue
      const neighbors = countNeighbors(n)
      if (neighbors > DENSE_NEIGHBORS) crowded.push({ node: n, neighbors })
    }
    crowded.sort((a, b) => b.neighbors - a.neighbors)
    for (const c of crowded.slice(0, MAX_SHED_PER_GROWTH - victims.length)) {
      victims.push(c.node)
      victimIds.add(c.node.id)
    }
  }
  if (victims.length < MAX_SHED_PER_GROWTH) {
    const dense: { node: GrowthNode; neighbors: number }[] = []
    for (const n of nodes) {
      if (n.isTip || (n.order ?? 3) < 1 || n.parentId === null || victimIds.has(n.id)) continue
      const neighbors = countNeighbors(n)
      if (neighbors > INTERIOR_NEIGHBORS) dense.push({ node: n, neighbors })
    }
    dense.sort((a, b) => b.neighbors - a.neighbors)
    for (const d of dense.slice(0, MAX_SHED_PER_GROWTH - victims.length)) {
      victims.push(d.node)
      victimIds.add(d.node.id)
    }
  }
  if (victims.length === 0) return 0
  const dead = victimIds
  // Reparent orphaned children to the victim's parent (interior rule only
  // creates orphans; tip removals have no children by definition).
  for (const v of victims) {
    if (v.isTip) continue
    for (const n of nodes) {
      if (n.parentId === v.id && !dead.has(n.id)) n.parentId = v.parentId
    }
  }
  const kept = nodes.filter((n) => !dead.has(n.id))
  nodes.length = 0
  nodes.push(...kept)
  updateThickness(nodes, canopy)
  return victims.length
}

export function createNewTree(species: string, seed = makeSeed()): TreeGrowthState {
  const rng = new SeededRandom(seed)
  const canopy = getSpeciesCanopy(species)
  const points = generateAttractionPoints(rng, canopy)
  return {
    version: 1,
    species,
    seed,
    rngCursor: rng.getCursor(),
    growthStage: 0,
    maxGrowthStage: MAX_GROWTH_STAGE,
    isFullyGrown: false,
    nodes: [{ id: 0, parentId: null, x: TRUNK_X, y: GROUND_Y, area: 1, thickness: Math.max(1, Math.min(canopy.maxThickness, Math.sqrt(1) * canopy.thicknessScale)), isTip: true, order: 0 }],
    points,
  }
}

function updateThickness(nodes: GrowthNode[], canopy: SpeciesCanopy): void {
  const byId = new Map<number, GrowthNode>()
  for (const n of nodes) {
    n.area = 0
    n.isTip = true
    // Last write wins on duplicate ids; sanitizeTree guarantees uniqueness.
    byId.set(n.id, n)
  }
  // Mark internal nodes (order-independent). Dangling parents are ignored.
  for (const n of nodes) {
    if (n.parentId !== null) {
      const parent = byId.get(n.parentId)
      if (parent) parent.isTip = false
    }
  }
  // Depth of each node via parent-chain walk with cycle guard, so accumulation
  // does not depend on array order (corrupt/out-of-order saves).
  const depthCache = new Map<number, number>()
  const depthOf = (n: GrowthNode): number => {
    const cached = depthCache.get(n.id)
    if (cached !== undefined) return cached
    let depth = 0
    let cur: GrowthNode | undefined = n
    const seen = new Set<number>()
    while (cur && cur.parentId !== null) {
      if (seen.has(cur.id)) break // cycle: stop climbing
      seen.add(cur.id)
      const parent = byId.get(cur.parentId)
      if (!parent || parent.id === cur.id) break
      depth++
      cur = parent
      if (depth > nodes.length) break // degenerate chain guard
    }
    depthCache.set(n.id, depth)
    return depth
  }
  const ordered = [...nodes].sort((a, b) => depthOf(b) - depthOf(a))
  for (const n of ordered) {
    if (n.area === 0) n.area = 1
    if (n.parentId !== null) {
      const parent = byId.get(n.parentId)
      if (!parent) continue
      parent.area += n.area
    }
  }
  for (const n of nodes) {
    n.thickness = Math.max(1, Math.min(canopy.maxThickness, Math.sqrt(n.area) * canopy.thicknessScale))
  }
}

function buildSpatialGrid(nodes: GrowthNode[], cellSize: number): Map<string, number[]> {
  const grid = new Map<string, number[]>()
  const safeCell = cellSize > 0 && Number.isFinite(cellSize) ? cellSize : 10
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    const key = `${Math.floor(n.x / safeCell)},${Math.floor(n.y / safeCell)}`
    const bucket = grid.get(key)
    if (bucket) bucket.push(i)
    else grid.set(key, [i])
  }
  return grid
}

function scaIteration(
  nodes: GrowthNode[],
  points: AttractionPoint[],
  rng: SeededRandom,
  canopy: SpeciesCanopy,
  newNodes: GrowthNode[],
  nextIdRef: { next: number },
): boolean {
  const activePoints = points.filter((p) => p.alive)
  if (activePoints.length === 0 || nodes.length === 0) return false

  const pulls: ({ x: number; y: number } | null)[] = new Array(nodes.length).fill(null)
  // Uniform grid: any node within influenceRadius must live in the 3x3
  // neighbourhood when cellSize == influenceRadius.
  const grid = buildSpatialGrid(nodes, canopy.influenceRadius)
  const cell = canopy.influenceRadius > 0 ? canopy.influenceRadius : 10

  for (const p of activePoints) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      p.alive = false
      continue
    }
    let closestIdx = -1
    let minDist = canopy.influenceRadius

    const pcx = Math.floor(p.x / cell)
    const pcy = Math.floor(p.y / cell)
    const candidates: number[] = []
    for (let gx = pcx - 1; gx <= pcx + 1; gx++) {
      for (let gy = pcy - 1; gy <= pcy + 1; gy++) {
        const bucket = grid.get(`${gx},${gy}`)
        if (bucket) candidates.push(...bucket)
      }
    }
    // Ascending index order preserves brute-force tie-breaking (first wins).
    candidates.sort((a, b) => a - b)
    if (candidates.length === 0) continue

    for (const i of candidates) {
      const n = nodes[i]
      const dist = Math.hypot(n.x - p.x, n.y - p.y)
      if (dist < minDist) {
        minDist = dist
        closestIdx = i
      }
    }

    if (closestIdx !== -1) {
      if (minDist <= canopy.killRadius) {
        p.alive = false
      } else if (minDist > 1e-9) {
        if (!pulls[closestIdx]) pulls[closestIdx] = { x: 0, y: 0 }
        const dx = (p.x - nodes[closestIdx].x) / minDist
        let dy = (p.y - nodes[closestIdx].y) / minDist
        if (p.type === 'crown') dy -= canopy.sunlightBias
        const pull = pulls[closestIdx]
        if (pull) {
          pull.x += dx
          pull.y += dy
        }
      }
    }
  }

  let madeProgress = false
  // Children per parent for fork detection (order assignment below).
  const childCount = new Map<number, number>()
  for (const n of nodes) {
    if (n.parentId !== null) childCount.set(n.parentId, (childCount.get(n.parentId) ?? 0) + 1)
  }
  for (let i = 0; i < pulls.length; i++) {
    const pull = pulls[i]
    if (!pull) continue
    const parent = nodes[i]
    const len = Math.hypot(pull.x, pull.y)
    if (!(len > 0)) continue
    madeProgress = true
    const dirX = pull.x / len
    const dirY = pull.y / len
    // Apical control: high-apical species grow straight leaders (damped
    // jitter on order-0 nodes); low-apical species bush out.
    const parentOrder = Number.isInteger(parent.order) ? parent.order : 1
    const jitterScale = parentOrder === 0 ? Math.max(0.2, 1.3 - canopy.apical) : 1
    const angle = Math.atan2(dirY, dirX) + rng.range(-canopy.jitter * jitterScale, canopy.jitter * jitterScale)

    // Clamp to world bounds so branches never render underground/outside.
    const nx = Math.min(WORLD_WIDTH, Math.max(0, parent.x + Math.cos(angle) * canopy.segmentLength))
    const ny = Math.min(GROUND_Y, Math.max(0, parent.y + Math.sin(angle) * canopy.segmentLength))

    // Branch order: extend the parent's order, unless this forks the parent
    // (it already has a child) — then step up one level, capped at 3 (twig).
    const siblings = childCount.get(parent.id) ?? 0
    const order = siblings > 0 ? Math.min(3, parentOrder + 1) : Math.min(3, parentOrder)
    childCount.set(parent.id, siblings + 1)

    const node: GrowthNode = {
      id: nextIdRef.next++,
      parentId: parent.id,
      x: nx,
      y: ny,
      area: 0,
      thickness: 1,
      isTip: true,
      order,
    }
    nodes.push(node)
    newNodes.push(node)
  }

  if (madeProgress) updateThickness(nodes, canopy)
  return madeProgress
}

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value)
  return JSON.parse(JSON.stringify(value)) as T
}

export function growTree(state: TreeGrowthState, stepsPerStage = SCA_STEPS_PER_GROWTH): { state: TreeGrowthState; newNodes: GrowthNode[] } {
  const maxStage = Number.isFinite(state.maxGrowthStage) ? Math.max(0, Math.floor(state.maxGrowthStage)) : MAX_GROWTH_STAGE
  if (state.isFullyGrown || state.growthStage >= maxStage || state.nodes.length === 0) {
    // New object (never the same reference) so Zustand/React detects the update.
    return { state: { ...state, maxGrowthStage: maxStage }, newNodes: [] }
  }
  const safeSteps = Number.isFinite(stepsPerStage) ? Math.max(0, Math.floor(stepsPerStage)) : SCA_STEPS_PER_GROWTH

  const rng = new SeededRandom(Number.isFinite(state.rngCursor) ? state.rngCursor : 0)
  const nodes: GrowthNode[] = deepClone(state.nodes)
  const points: AttractionPoint[] = deepClone(state.points)
  const canopy = getSpeciesCanopy(state.species)
  const newNodes: GrowthNode[] = []
  const nextIdRef = { next: nodes.reduce((m, n) => Math.max(m, n.id), -1) + 1 }

  const drip = dripCount(canopy)

  // Pre-shed: open gaps FIRST so the SCA loop finds pull-band points even in
  // a packed crown. Without this, all fresh points die in kill radius on
  // contact and late stages stall with zero progress.
  if (nodes.length > 20) shedWeakTwigs(nodes, canopy)

  let step = 0
  let madeProgress = true
  let everProgress = false
  if (canopy.architecture === 'culms') {
    // Jointed stalks instead of colonization (bamboo): drip and SCA are
    // skipped — unconsumed points would just bloat the pool.
    if (growCulms(nodes, rng, canopy, state.growthStage, nextIdRef, newNodes)) everProgress = true
  } else {
    while (step < safeSteps && madeProgress) {
      // Continuous growth: fresh points every iteration so later stages keep
      // changing geometry instead of stalling on an exhausted budget.
      points.push(...replenishPoints(rng, canopy, drip, nodes))
      madeProgress = scaIteration(nodes, points, rng, canopy, newNodes, nextIdRef)
      if (madeProgress) everProgress = true
      step++
    }
  }

  // Twig fill: guaranteed late-stage detail. Attraction alone cannot promise
  // progress in a saturated crown (every fresh point dies in kill radius on
  // contact), so laterals (order 1-2) sprout short twig children directly
  // wherever free space allows — the recursive-organs half of the hybrid
  // model (SCA skeleton + recursive detail). Deterministic in-stream.
  if (twigFill(nodes, rng, canopy, nextIdRef, newNodes)) everProgress = true

  // Cull dead points past the cap (oldest first). Without this the array
  // balloons with corpses (probed: 475→1036 in 8 grows, alive→0) and every
  // iteration pays filter/sort over the dead. Deterministic: relative order
  // of survivors is preserved.
  const MAX_RETAINED_POINTS = 1500
  if (points.length > MAX_RETAINED_POINTS) {
    const aliveCount = points.reduce((c, p) => c + (p.alive ? 1 : 0), 0)
    let deadToDrop = points.length - MAX_RETAINED_POINTS
    // Never drop below the alive pool: only corpses are culled.
    deadToDrop = Math.min(deadToDrop, points.length - aliveCount)
    if (deadToDrop > 0) {
      const kept: AttractionPoint[] = []
      for (const p of points) {
        if (!p.alive && deadToDrop > 0) {
          deadToDrop--
          continue
        }
        kept.push(p)
      }
      points.length = 0
      points.push(...kept)
    }
  }

  const growthStage = everProgress ? state.growthStage + 1 : state.growthStage
  // Fully-grown means stage-capped only. With the per-iteration drip an empty
  // pool is transient (next grow re-seeds), so it must not latch growth shut;
  // true stalls still terminate via advanceTreeToStage's no-progress break.
  const isFullyGrown = growthStage >= maxStage

  return {
    state: {
      ...state,
      rngCursor: rng.getCursor(),
      nodes,
      points,
      growthStage,
      isFullyGrown,
    },
    newNodes,
  }
}

export function advanceTreeToStage(state: TreeGrowthState, targetStage: number, stepsPerStage = SCA_STEPS_PER_GROWTH): { state: TreeGrowthState; newNodes: GrowthNode[] } {
  let current = state
  const newNodes: GrowthNode[] = []
  const cap = Number.isFinite(current.maxGrowthStage) ? Math.max(0, Math.floor(current.maxGrowthStage)) : MAX_GROWTH_STAGE
  const rawTarget = Number.isFinite(targetStage) ? Math.floor(targetStage) : current.growthStage
  const safeTarget = Math.min(Math.max(0, rawTarget), cap)
  // Iteration cap: a stalled tree (no progress, still not "grown", e.g. from
  // corrupt points outside every influence radius) must terminate.
  let guard = 0
  const maxIterations = Math.max(0, safeTarget - current.growthStage) + cap + 1
  while (current.growthStage < safeTarget && !current.isFullyGrown && guard < maxIterations) {
    const grown = growTree(current, stepsPerStage)
    // Stall break: growTree made no progress (same stage, no new nodes).
    if (grown.newNodes.length === 0 && grown.state.growthStage === current.growthStage) {
      current = grown.state
      break
    }
    current = grown.state
    newNodes.push(...grown.newNodes)
    guard++
  }
  return { state: current, newNodes }
}

export function countAlivePoints(state: TreeGrowthState): number {
  return state.points.filter((p) => p.alive).length
}

export type LeafFamily = 'needle' | 'lance' | 'blossom' | 'broadleaf'

/** Leaflet silhouette per family (GenTree Leaf Type). Pure for testing. */
export type LeafShape = 'needle' | 'oval' | 'tri' | 'round'

export function leafShapeFor(species: string): LeafShape {
  const family = leafFamilyFor(species)
  if (family === 'needle') return 'needle'
  if (family === 'lance') return 'tri'
  if (family === 'blossom') return 'round'
  return 'oval'
}

/** Leaf family per species (runtime leaf painters key off this). */
export function leafFamilyFor(species: string): LeafFamily {
  if (species === 'pine' || species === 'redwood' || species === 'juniper') return 'needle'
  if (species === 'willow' || species === 'bamboo') return 'lance'
  if (species === 'sakura' || species === 'cherry_blossom' || species === 'lotus') return 'blossom'
  return 'broadleaf'
}

export interface LeafClusterMark {
  tipId: number
  /** Leaflet center (world units); petiole spans tip → base. */
  x: number
  y: number
  /** Facing angle in radians. */
  angle: number
  /** Leaflet length/width (world units). */
  len: number
  wid: number
  /** Per-leaflet shade multiplier (0.85-1.15) for canopy depth. */
  shade: number
  order: number
  /** Depth layer: 0 = background canopy, 1 = foreground (TIC-80 style). */
  layer: 0 | 1
}

/** Hard cap: clusters are decorative; never let them dominate the frame. */
export const MAX_LEAF_MARKS = 1100
/** Along-branch fill: how many ancestors behind each tip may sprout leaves. */
export const LEAF_CULL_DIST = 3
/** Per-anchor leaf emission chance (TIC-80 leaf-density style). */
export const LEAF_DENSITY = 0.8
/** Branches below this depth ratio grow sparse (Godot leaves_start_ratio). */
export const LEAVES_START_RATIO = 0.4

/**
 * Foliage density ramp by growth stage: seedlings read airy, the crown
 * fills from stage 2 and reaches full density at stage 4+. Pure for
 * testing. Every stage visibly rewards the tasks that grew it.
 */
export function foliageRamp(growthStage: number): number {
  if (growthStage < 1) return 0
  if (growthStage < 2) return 0.55
  if (growthStage < 3) return 0.8
  if (growthStage < 4) return 0.9
  return 1
}

/**
 * Pure derivation of leaf clusters — never persisted. Each eligible tip
 * grows 3-6 leaflets arranged by golden-angle phyllotaxis around the tip,
 * plus along-branch fill: walking up to LEAF_CULL_DIST ancestors behind
 * each tip (TIC-80 leaf-cull style) so branches read full instead of bare.
 * Outer growth (depth ratio above LEAVES_START_RATIO, Godot-style) gets
 * full density; inner wood stays airy. Split into back/front layers for
 * canopy depth. Deterministic in (nodeId, seed). Shared by the Pixi
 * renderer and the 2D thumbnails.
 */
export function deriveLeafClusters(
  nodes: { id: number; parentId: number | null; x: number; y: number; isTip?: boolean; order?: number }[],
  seed: number,
  growthStage: number,
  species: string,
): LeafClusterMark[] {
  if (growthStage < 1 || nodes.length <= 1) return []
  const family = leafFamilyFor(species)
  const leafSize = getSpeciesCanopy(species).leafSize ?? 1
  const ramp = foliageRamp(growthStage)
  const byId = new Map<number, (typeof nodes)[number]>()
  const hasChild = new Set<number>()
  for (const n of nodes) {
    byId.set(n.id, n)
    if (n.parentId !== null) hasChild.add(n.parentId)
  }
  // Depth per node (root = 0), memoized parent walk.
  const depthCache = new Map<number, number>()
  const depthOf = (id: number): number => {
    const hit = depthCache.get(id)
    if (hit !== undefined) return hit
    let d = 0
    let cur = byId.get(id)
    const seen = new Set<number>()
    while (cur && cur.parentId !== null && !seen.has(cur.id)) {
      seen.add(cur.id)
      const parent = byId.get(cur.parentId)
      if (!parent) break
      d++
      cur = parent
      if (d > nodes.length) break
    }
    depthCache.set(id, d)
    return d
  }
  let maxDepth = 1
  for (const n of nodes) maxDepth = Math.max(maxDepth, depthOf(n.id))
  const pushLeaflets = (
    marks: LeafClusterMark[],
    anchor: (typeof nodes)[number],
    order: number,
    count: number,
    sizeMult: number,
  ): void => {
    const baseAngle = adornmentHash(anchor.id * 7 + 3, seed) * Math.PI * 2
    const sizeScale = (family === 'needle' ? 1.25 : 1) * (order >= 3 ? 0.85 : 1) * sizeMult * leafSize
    for (let k = 0; k < count; k++) {
      const angle = baseAngle + k * 2.39996 + (adornmentHash(anchor.id * 13 + k, seed) - 0.5) * 0.5
      const len = (2.2 + adornmentHash(anchor.id * 29 + k, seed) * 1.6) * sizeScale
      const wid = family === 'needle' ? len * 0.28 : family === 'lance' ? len * 0.45 : len * 0.7
      // Petiole gap: leaflet center sits past the anchor along its facing.
      const gap = 0.8 + len * 0.45
      marks.push({
        tipId: anchor.id,
        x: anchor.x + Math.cos(angle) * gap,
        y: anchor.y + Math.sin(angle) * gap,
        angle,
        len,
        wid,
        shade: 0.85 + adornmentHash(anchor.id * 57 + k, seed) * 0.3,
        order,
        layer: adornmentHash(anchor.id * 131 + k, seed) < 0.5 ? 0 : 1,
      })
      if (marks.length >= MAX_LEAF_MARKS) return
    }
  };
  const marks: LeafClusterMark[] = []
  for (const n of nodes) {
    if (n.isTip === false || hasChild.has(n.id)) continue
    if (!(n.y < GROUND_Y - 4)) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    const order = Number.isInteger(n.order) ? (n.order as number) : 2
    // Tip cluster (fullest).
    const tipCount = 3 + Math.floor(adornmentHash(n.id * 3 + 1, seed) * 4)
    pushLeaflets(marks, n, order, tipCount, 1)
    if (marks.length >= MAX_LEAF_MARKS) return marks
    // Along-branch fill: walk ancestors behind the tip.
    let cur = n
    for (let d = 1; d <= LEAF_CULL_DIST; d++) {
      if (cur.parentId === null) break
      const parent = byId.get(cur.parentId)
      if (!parent) break
      cur = parent
      if (!(cur.y < GROUND_Y - 4)) continue
      if (!Number.isFinite(cur.x) || !Number.isFinite(cur.y)) continue
      const ratio = depthOf(cur.id) / maxDepth
      const density = LEAF_DENSITY * 0.75 * (ratio >= LEAVES_START_RATIO ? 1 : 0.45) * ramp
      if (adornmentHash(cur.id * 7919 + d, seed) >= density) continue
      const anchorOrder = Number.isInteger(cur.order) ? (cur.order as number) : order
      const count = 2 + Math.floor(adornmentHash(cur.id * 3 + d, seed) * 3)
      pushLeaflets(marks, cur, anchorOrder, count, 0.9)
      if (marks.length >= MAX_LEAF_MARKS) return marks
    }
  }
  return marks
}

/** Soft canopy volume blob (renders under leaflets in the back layer). */
export interface CanopyBlobMark {
  tipId: number
  x: number
  y: number
  rx: number
  ry: number
  shade: number
}

/** Hard cap: blobs are filler; the leaflets carry the detail. */
export const MAX_CANOPY_BLOBS = 140
/** Top-puff fill tries around the trunk crown (TIC-80 fleaves style). */
export const CANOPY_FILL_COUNT = 36
export const CANOPY_FILL_RADIUS = 11
/** A blob farther than this from any branch node is culled as detached. */
export const BLOB_MAX_NODE_DIST = 6

/**
 * Pure derivation of canopy volume — never persisted. One noise-style blob
 * per outer tip (Godot leaves_radius style) plus a guaranteed top puff of
 * tries around the trunk crown so the canopy never reads empty even when
 * the skeleton stalls. Deterministic in (nodeId, seed).
 */
export function deriveCanopyBlobs(
  nodes: { id: number; parentId: number | null; x: number; y: number; isTip?: boolean; order?: number }[],
  seed: number,
  growthStage: number,
  species = GROVE_SPECIES,
): CanopyBlobMark[] {
  if (growthStage < 2 || nodes.length <= 1) return []
  const canopy = getSpeciesCanopy(species)
  const clusterSize = canopy.clusterSize ?? 1
  const fillDensity = canopy.fillDensity ?? 1
  if (!(fillDensity > 0)) return []
  const ramp = foliageRamp(growthStage)
  const byId = new Map<number, (typeof nodes)[number]>()
  const hasChild = new Set<number>()
  for (const n of nodes) {
    byId.set(n.id, n)
    if (n.parentId !== null) hasChild.add(n.parentId)
  }
  const depthCache = new Map<number, number>()
  const depthOf = (id: number): number => {
    const hit = depthCache.get(id)
    if (hit !== undefined) return hit
    let d = 0
    let cur = byId.get(id)
    const seen = new Set<number>()
    while (cur && cur.parentId !== null && !seen.has(cur.id)) {
      seen.add(cur.id)
      const parent = byId.get(cur.parentId)
      if (!parent) break
      d++
      cur = parent
      if (d > nodes.length) break
    }
    depthCache.set(id, d)
    return d
  }
  let maxDepth = 1
  for (const n of nodes) maxDepth = Math.max(maxDepth, depthOf(n.id))
  const marks: CanopyBlobMark[] = []
  for (const n of nodes) {
    if (n.isTip === false || hasChild.has(n.id)) continue
    if (!(n.y < GROUND_Y - 4)) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    if (depthOf(n.id) / maxDepth < LEAVES_START_RATIO) continue
    if (adornmentHash(n.id * 911, seed) >= Math.min(1, 0.45 * fillDensity * ramp)) continue
    const rx = (2.6 + adornmentHash(n.id * 17, seed) * 2.1) * clusterSize
    marks.push({
      tipId: n.id,
      x: n.x + (adornmentHash(n.id * 23, seed) - 0.5) * 3,
      y: n.y + (adornmentHash(n.id * 37, seed) - 0.5) * 3,
      rx,
      ry: rx * 0.72,
      shade: 0.72 + adornmentHash(n.id * 61, seed) * 0.2,
    })
    if (marks.length >= MAX_CANOPY_BLOBS) return marks
  }
  // Top puff: guaranteed crown volume around the crown centroid (never
  // floating past grown wood). Radius tightens on young trees so the puff
  // can't detach from a small crown.
  const tips = nodes.filter(
    (n) => !(n.isTip === false || hasChild.has(n.id)) && n.y < GROUND_Y - 4
      && Number.isFinite(n.x) && Number.isFinite(n.y),
  )
  if (tips.length > 0) {
    let cx = 0
    let cy = 0
    for (const t of tips) {
      cx += t.x
      cy += t.y
    }
    cx /= tips.length
    cy /= tips.length
    const anchor = tips.reduce((a, b) =>
      Math.hypot(a.x - cx, a.y - cy) <= Math.hypot(b.x - cx, b.y - cy) ? a : b,
    )
    const radius = CANOPY_FILL_RADIUS * (0.5 + 0.5 * ramp)
    const tries = Math.round(CANOPY_FILL_COUNT * fillDensity * (0.5 + 0.5 * ramp))
    for (let i = 0; i < tries && marks.length < MAX_CANOPY_BLOBS; i++) {
      if (adornmentHash(anchor.id * 101 + i, seed) >= Math.min(1, 0.6 * fillDensity)) continue
      const a = adornmentHash(anchor.id * 103 + i * 2, seed) * Math.PI * 2
      const r = Math.sqrt(adornmentHash(anchor.id * 107 + i * 3, seed)) * radius
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r * 0.7
      if (!(y < GROUND_Y - 4)) continue
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      const rx = (2.2 + adornmentHash(anchor.id * 109 + i, seed) * 1.8) * clusterSize
      marks.push({ tipId: anchor.id, x, y, rx, ry: rx * 0.72, shade: 0.7 + adornmentHash(anchor.id * 113 + i, seed) * 0.2 })
    }
  }
  // Detached-blob cull: nothing may hover past grown wood. Runs once per
  // derivation (not per frame), so the brute-force pass is cheap.
  const kept = marks.filter((m) => {
    let nearest = Infinity
    for (const n of nodes) {
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
      const dx = Math.abs(n.x - m.x)
      if (dx > nearest) continue
      const d = Math.hypot(n.x - m.x, n.y - m.y)
      if (d < nearest) nearest = d
    }
    return nearest <= BLOB_MAX_NODE_DIST
  })
  marks.length = 0
  marks.push(...kept.slice(0, MAX_CANOPY_BLOBS))
  return marks
}

export interface AdornmentMark {
  /** Anchor tip node id — drives per-mark wind phase so blossoms/berries don't pulse in lockstep. */
  tipId: number
  x: number
  y: number
  kind: Exclude<AdornmentKind, 'none'>
  color: number
}

/** Hard cap: adornments are decorative; never let them dominate the frame. */
export const MAX_ADORNMENTS = 240

function adornmentHash(nodeId: number, seed: number): number {
  let h = (Math.imul(nodeId + 0x9e3779b9, 2654435761) ^ (seed >>> 0)) >>> 0
  h = (Math.imul(h ^ (h >>> 15), 2246822519) >>> 0)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

/**
 * Pure derivation of flower/fruit marks — never persisted. Deterministic in
 * (nodeId, seed): same tree always yields the same blossoms/berries. Tips
 * only, above the ground fringe, none before stage 4, ramping to full density
 * at stage 8+. Shared by the Pixi renderer and the 2D archive thumbnails.
 */
export function deriveAdornments(
  nodes: { id: number; parentId: number | null; x: number; y: number }[],
  seed: number,
  growthStage: number,
  species: string,
  override?: SpeciesAdornment,
): AdornmentMark[] {
  if (growthStage < 4 || nodes.length <= 1) return []
  const base = override ?? getSpeciesCanopy(species).adornment
  if (!base || base.kind === 'none' || !(base.density > 0)) return []
  // Density ramps in with maturity: half at stage 4-5, full at 6+ (most
  // species exhaust their points around stage 5-7 and never see stage 8).
  const ramp = growthStage >= 6 ? 1 : 0.5
  const density = Math.min(1, base.density * ramp)
  const hasChild = new Set<number>()
  for (const n of nodes) {
    if (n.parentId !== null) hasChild.add(n.parentId)
  }
  const marks: AdornmentMark[] = []
  for (const n of nodes) {
    if (hasChild.has(n.id)) continue
    if (!(n.y < GROUND_Y - 4)) continue
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    if (adornmentHash(n.id, seed) >= density) continue
    marks.push({ tipId: n.id, x: n.x, y: n.y, kind: base.kind as Exclude<AdornmentKind, 'none'>, color: base.color })
    if (marks.length >= MAX_ADORNMENTS) break
  }
  return marks
}