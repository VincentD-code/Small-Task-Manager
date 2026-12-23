/** Seeds and the deterministic RNG every derivation uses. */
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

/** Stable per-node hash (seeded), shared by growth and foliage. */
export function nodeHash(nodeId: number, seed: number): number {
  let h = (Math.imul(nodeId + 0x9e3779b9, 2654435761) ^ (seed >>> 0)) >>> 0
  h = (Math.imul(h ^ (h >>> 15), 2246822519) >>> 0)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}
