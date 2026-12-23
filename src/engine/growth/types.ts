/** Tree growth data types and world constants (pure). */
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
