/**
 * Public face of the growth engine. The code lives in growth/ (data,
 * species presets, RNG, space colonization) and foliage/ (leaves, blobs,
 * vines, strands, adornments, op budget); import from here.
 */
export * from './growth/types'
export * from './growth/species'
export * from './growth/species-registry'
export * from './growth/rng'
export * from './growth/colonize'
export * from './foliage/strands-vines'
export * from './foliage/budget'
export * from './foliage/leaves'
export * from './foliage/blobs'
export * from './foliage/adornments'
