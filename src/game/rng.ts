/** Source of randomness for spin outcomes. Injected so the maths can be tested deterministically. */
export interface Rng {
  /** Uniform integer in [0, max). */
  nextInt(max: number): number;
}

/** Cryptographically strong RNG; rejection sampling avoids modulo bias. */
export class CryptoRng implements Rng {
  private readonly buffer = new Uint32Array(1);

  nextInt(max: number): number {
    assertValidMax(max);
    const limit = Math.floor(0x1_0000_0000 / max) * max;
    let value: number;
    do {
      crypto.getRandomValues(this.buffer);
      value = this.buffer[0]!;
    } while (value >= limit);
    return value % max;
  }
}

/** Small seeded generator (mulberry32) for tests and reproducible demo runs (`?seed=42`). */
export class SeededRng implements Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  nextInt(max: number): number {
    assertValidMax(max);
    return Math.floor(this.nextFloat() * max);
  }

  private nextFloat(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  }
}

function assertValidMax(max: number): void {
  if (!Number.isInteger(max) || max <= 0) {
    throw new RangeError(`max must be a positive integer, got ${max}`);
  }
}
