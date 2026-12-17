/**
 * Deterministic 32-bit seeded PRNG (Mulberry32) with string hashing (FNV-1a).
 * Ensures procedural maps, AI decisions, and headless playtests are 100% reproducible.
 */
export class SeededRNG {
  private state: number;

  constructor(seed: string | number) {
    this.state = typeof seed === 'number' ? seed >>> 0 : SeededRNG.hashString(seed);
    if (this.state === 0) {
      this.state = 0x9e3779b9;
    }
  }

  static hashString(input: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  /** Returns deterministic float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns float in [min, max) */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Returns integer in [min, max] inclusive */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Picks a random element from a non-empty array */
  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)];
  }

  /** Shuffles a copy of an array deterministically */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }
}

const CALLSIGN_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSeedCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CALLSIGN_CHARS[Math.floor(Math.random() * CALLSIGN_CHARS.length)];
  }
  return out;
}
