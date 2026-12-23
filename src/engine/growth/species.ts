/**
 * Species growth presets (canopy rows), clamping, leaf families, and the
 * Dev-tab custom row registry. Pure: persistence lives in platform/.
 */
import { GROUND_Y, WORLD_WIDTH } from './types'
import type { CrownLobe, SpeciesCanopy } from './types'
import { SPECIES } from './species-registry'


/** Every player's first tree, and the fallback for unknown ids. */
export const GROVE_SPECIES = 'grove'

/** Growth presets by id, from the registry (oak has none and uses grove's). */
export const SPECIES_CANOPY: Readonly<Record<string, SpeciesCanopy>> = Object.fromEntries(
  Object.entries(SPECIES).flatMap(([id, def]) => (def.canopy ? [[id, def.canopy]] : [])),
)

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
  return (SPECIES[species] ?? SPECIES[GROVE_SPECIES]).leaf
}

/** True for any id in the registry (live or legacy). */
export function isKnownSpecies(id: unknown): id is string {
  return typeof id === 'string' && Object.hasOwn(SPECIES, id)
}

/** Trunk, leaf and glow colours (unknown ids get grove's). */
export function speciesColors(species: string): { trunk: number; leaf: number; glow: number } {
  return (SPECIES[species] ?? SPECIES[GROVE_SPECIES]).colors
}
