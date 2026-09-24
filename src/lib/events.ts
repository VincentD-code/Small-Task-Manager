import type { DailyEvent } from '../types'

export interface EventTemplate {
  id: string
  name: string
  description: string
  effectType: 'qi_grant' | 'double_drop' | 'bonus_essence' | 'streak_protect' | 'free_qi_types'
  effectValue: number
}

export const EVENT_POOL: EventTemplate[] = [
  {
    id: 'qi_rich',
    name: 'Qi-Rich Atmosphere',
    description: 'The ambient Qi is unusually dense today. You absorb bonus energy.',
    effectType: 'qi_grant',
    effectValue: 500,
  },
  {
    id: 'flowing_river',
    name: 'Flowing River',
    description: 'Qi flows like a river through your dantian. Reap the rewards.',
    effectType: 'qi_grant',
    effectValue: 300,
  },
  {
    id: 'elemental_surge',
    name: 'Elemental Surge',
    description: 'Elemental energies are particularly responsive today.',
    effectType: 'double_drop',
    effectValue: 2,
  },
  {
    id: 'lucky_breeze',
    name: 'Lucky Breeze',
    description: 'A gentle breeze carries fortune your way. Elemental Qi feels closer.',
    effectType: 'double_drop',
    effectValue: 2,
  },
  {
    id: 'spirit_blessing',
    name: 'Spirit Blessing',
    description: 'The spirits of past cultivators smile upon your journey. (+5 Spirit Essence)',
    effectType: 'bonus_essence',
    effectValue: 5,
  },
  {
    id: 'ancient_whisper',
    name: 'Ancient Whisper',
    description: 'Ancient wisdom echoes through your mind, strengthening your spirit. (+3 Spirit Essence)',
    effectType: 'bonus_essence',
    effectValue: 3,
  },
  {
    id: 'rooted_strength',
    name: 'Rooted Strength',
    description: 'Your roots grow deeper. The passage of time feels less harsh.',
    effectType: 'streak_protect',
    effectValue: 3,
  },
  {
    id: 'steady_hands',
    name: 'Steady Hands',
    description: 'A day of calm focus. Your streak feels unshakable.',
    effectType: 'streak_protect',
    effectValue: 2,
  },
  {
    id: 'gift_of_elements',
    name: 'Gift of the Elements',
    description: 'The elements offer you their essence directly.',
    effectType: 'free_qi_types',
    effectValue: 3,
  },
  {
    id: 'nature_bounty',
    name: "Nature's Bounty",
    description: 'Nature shares its boundless energy with you.',
    effectType: 'free_qi_types',
    effectValue: 2,
  },
]

function rollUnit(rng: () => number): number {
  const v = rng()
  if (!Number.isFinite(v)) return 0.5
  return Math.min(0.999999999999, Math.max(0, v))
}

export function rollDailyEvent(excludeIds: string[] = [], rng: () => number = Math.random): EventTemplate {
  const pool = EVENT_POOL.filter((e) => !excludeIds.includes(e.id))
  const source = pool.length > 0 ? pool : EVENT_POOL
  return source[Math.floor(rollUnit(rng) * source.length)]
}

export function createDailyEvent(template: EventTemplate): DailyEvent {
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    effect: `${template.effectType}:${template.effectValue}`,
    triggeredAt: new Date().toISOString(),
    resolved: false,
  }
}
