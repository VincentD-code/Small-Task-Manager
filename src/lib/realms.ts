export interface RealmInfo {
  rank: number
  name: string
  subLevels: string
  subLevelNames: string
}

export const REALMS: RealmInfo[] = [
  { rank: 0, name: 'Mortal', subLevels: '—', subLevelNames: 'None' },
  { rank: 1, name: 'Body Tempering / Body Refining', subLevels: '9 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer' },
  { rank: 2, name: 'Meridian Opening', subLevels: '8 gates', subLevelNames: '1st Gate, 2nd Gate, 3rd Gate, 4th Gate, 5th Gate, 6th Gate, 7th Gate, 8th Gate' },
  { rank: 3, name: 'Revolving Reflection', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 4, name: 'Enlightenment / Refinement', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 5, name: 'Qi Channeling', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 6, name: 'Qi Condensation', subLevels: '9 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer' },
  { rank: 7, name: 'Qi Sea', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 8, name: 'Qi Sensing', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 9, name: 'Qi Gathering', subLevels: '9 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer' },
  { rank: 10, name: 'Qi Refining / Qi Cultivation', subLevels: '9-10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 11, name: 'Foundation Establishment', subLevels: '3-10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 12, name: 'Purple Mansion Realm', subLevels: '5 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer' },
  { rank: 13, name: 'Core Formation / Core Bearing', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 14, name: 'Golden Core / Jindan', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 15, name: 'Dao Embryo Realm', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 16, name: 'Nascent Soul / Original Infant / Yuanying', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 17, name: 'Heartbeat / Heart Energy', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 18, name: 'Infant Transformation / Soul Formation / Deity Transformation / Soul Separation', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 19, name: 'Leaving Aperture / Out of Body', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 20, name: 'Void Refining / Void Breaking / Void Refinement / Dongxu', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 21, name: 'Body Fusion / Body Integration / Dao Integration / Unity / Form Synthesis', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 22, name: 'Mahayana / Great Ascension / Dacheng / Great Vehicle', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 23, name: 'Tribulation Transcendence / Crossing Calamity / Tribulation Passing', subLevels: '10 levels', subLevelNames: '1st Layer, 2nd Layer, 3rd Layer, 4th Layer, 5th Layer, 6th Layer, 7th Layer, 8th Layer, 9th Layer, 10th Layer' },
  { rank: 24, name: 'Half-Immortal / Loose Immortal / Red Dust Immortal / Tribulation Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 25, name: 'Refine Void into Dao / Individual Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 26, name: 'Human Immortal / Fairyland', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 27, name: 'Earth Immortal / Dixian', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 28, name: 'Heavenly Immortal / Heaven Immortal / Tianxian', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 29, name: 'True Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 30, name: 'Golden Immortal / Jinxian', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 31, name: 'Mystic Immortal / Mysterious Immortal / Xuanxian / Taiyi Black Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 32, name: 'Taiyi Immortal / Great Principle Golden Immortal / Primordial Unity Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 33, name: 'Daluo Immortal / Heaven Encompassing Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 34, name: 'Zenith Heaven Golden Immortal / Sage-to-be / Celestial Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 35, name: 'Primordial Chaos Zenith Heaven Golden Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 36, name: 'Nine Heaven Mystic Immortal / Highest Heaven Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 37, name: 'Dao Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 38, name: 'Immortal Lord', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 39, name: 'Immortal King / Celestial King / Fairy King', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 40, name: 'Quasi-Sage / Half-Saint', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 41, name: 'Immortal Emperor / Celestial Emperor', subLevels: '1 stage', subLevelNames: 'Perfection' },
  { rank: 42, name: 'Immortal Venerable / Celestial Prime', subLevels: '4 stages', subLevelNames: 'Early, Middle, Late, Peak' },
  { rank: 43, name: 'Sage / Saint / Heaven Sage', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 44, name: 'Heavenly Dao Sage', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 45, name: 'Great Dao Sage', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 46, name: 'Sovereign', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 47, name: 'Hegemon', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 48, name: 'Spiritual God', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 49, name: 'False God / False Divinity', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 50, name: 'True God / True Divinity', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 51, name: 'Elder God', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 52, name: 'Ancient God', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 53, name: 'Ancestor God', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 54, name: 'World God / World Divinity', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 55, name: 'God King', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 56, name: 'God Ruler', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 57, name: 'Realm Divinity', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 58, name: 'God Creator', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 59, name: 'Dao Venerable', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 60, name: 'Dao Emperor', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 61, name: 'Dao Lord / Dao Saint / Dao Explorer / Dao Enforcer / Dao Ruler', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 62, name: 'Enlightened Being / True Lord', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 63, name: 'Origin Core / Life Quintessence / Heart Energy', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 64, name: 'Chaos Lifeform / Chaos Immortal', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 65, name: 'Chaos Lord / Chaos Ruler / Chaos God', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 66, name: 'Transcendence', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 67, name: 'Apotheosis', subLevels: '3 stages', subLevelNames: 'Early, Middle, Late' },
  { rank: 68, name: 'Reality Bender / Reality Manipulator / Reality Controller / Reality Shaper / Reality Being / Transcending Reality', subLevels: '6 stages', subLevelNames: 'Bender, Manipulator, Controller, Shaper, Being, Transcending' },
  { rank: 69, name: 'Creator', subLevels: '1 stage', subLevelNames: 'Singularity' },
  { rank: 70, name: 'Primordial', subLevels: '1 stage', subLevelNames: 'Absolute Origin' },
]

export function getRealmName(rank: number): string {
  const realm = REALMS.find(r => r.rank === rank)
  return realm?.name ?? 'Unknown'
}

export function getRealmInfo(rank: number): RealmInfo | undefined {
  return REALMS.find(r => r.rank === rank)
}

/**
 * Breakthroughs required to leave `rank` (i.e. its layer count), derived from
 * the realm's `subLevels` metadata ("9 levels" → 3, "8 gates" → 3, "3 stages"
 * → 1, "5 levels" → 2, ranges take the max). Clamped to 1..3 so the early game
 * keeps its pace: full 9-breakthrough ranks would 9x the first prestige loop.
 * Rank 0 (Mortal, "—") takes 1: mortals break through fast. Unknown ranks fall
 * back to 3 (= clamped maximum).
 */
export function sublevelsForRank(rank: number): number {
  if (!Number.isFinite(rank) || rank <= 0) return 1
  const info = getRealmInfo(Math.floor(rank))
  const nums = info ? (info.subLevels.match(/\d+/g) ?? []).map(Number) : []
  if (nums.length === 0) return 3
  const layers = Math.max(...nums)
  return Math.min(3, Math.max(1, 1 + Math.floor(layers / 4)))
}
