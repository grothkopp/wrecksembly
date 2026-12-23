/** Kleiner deterministischer Zufallsgenerator (mulberry32) mit speicherbarem Zustand. */
export class Rng {
  constructor(public s: number) { this.s = s >>> 0; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(n: number) { return Math.floor(this.next() * n); }
  pick<T>(a: readonly T[]): T { return a[this.int(a.length)]; }
  weighted<T>(items: readonly T[], w: (t: T) => number): T {
    let sum = 0;
    for (const i of items) sum += w(i);
    let r = this.next() * sum;
    for (const i of items) { r -= w(i); if (r <= 0) return i; }
    return items[items.length - 1];
  }
  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}

/** Mischt mehrere Zahlen zu einem Seed, damit Shop, KI und Kampf getrennte Folgen haben. */
export function mixSeed(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) { h = Math.imul(h ^ (v | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); }
  return h >>> 0;
}
