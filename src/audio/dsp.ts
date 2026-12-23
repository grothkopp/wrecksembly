/** Kleines Klanglabor ohne Browser: Jeder Klang ist eine Folge von Zahlen, die einmal berechnet und dann abgespielt wird. */
export const RATE = 32000;
export type Rand = () => number;
/** Fester Zufall, damit ein Klang bei jedem Start gleich ist. */
export function rand(seed: number): Rand {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Wave = 'sine' | 'tri' | 'saw' | 'square';
interface Env { at?: number; dur: number; vol?: number; /** Anstieg in Sekunden. */ att?: number; /** Wie steil es ausklingt: 0 gleichmäßig laut, 5 normal, 9 sehr kurz. */ fall?: number }
interface ToneOpt extends Env { f: number; to?: number; wave?: Wave; vib?: number; vibHz?: number; /** Frequenzmodulation: Verhältnis und Stärke, für Glocken und Strom. */ fm?: [number, number] }
interface NoiseOpt extends Env { f: number; to?: number; q?: number; type?: 'lp' | 'bp' | 'hp' }

/** Rundet die Kante von Säge und Rechteck ab, damit nichts metallisch fiept. */
const blep = (p: number, d: number) => { if (p < d) { const t = p / d; return t + t - t * t - 1; } if (p > 1 - d) { const t = (p - 1) / d; return t * t + t + t + 1; } return 0; };

export class Snd {
  readonly d: Float32Array;
  constructor(readonly dur: number, readonly r: Rand) { this.d = new Float32Array(Math.ceil(dur * RATE)); }

  private each(o: Env, fn: (k: number, t: number) => number) {
    const from = Math.floor((o.at ?? 0) * RATE), n = Math.floor(o.dur * RATE), att = Math.max(1, (o.att ?? 0.002) * RATE), fall = o.fall ?? 5, vol = o.vol ?? 1, rel = Math.min(n * 0.3, 0.012 * RATE);
    const step = Math.exp(-fall / n); let e = 1;
    for (let i = 0; i < n && from + i < this.d.length; i++) {
      const v = fn(i / n, i / RATE);
      this.d[from + i] += v * vol * e * Math.min(1, i / att) * Math.min(1, (n - i) / rel); e *= step;
    }
    return this;
  }
  tone(o: ToneOpt) {
    const w = o.wave ?? 'sine', ratio = (o.to ?? o.f) / o.f; let p = 0, m = 0;
    return this.each(o, (k, t) => {
      let f = o.f * ratio ** k; if (o.vib) f *= 1 + o.vib * Math.sin(6.283 * (o.vibHz ?? 5.5) * t);
      const d = f / RATE; p += d; p -= Math.floor(p);
      if (o.fm) { m += d * o.fm[0]; return Math.sin(6.283 * p + o.fm[1] * (1 - k) * Math.sin(6.283 * m)); }
      if (w === 'sine') return Math.sin(6.283 * p);
      if (w === 'tri') return 1 - 4 * Math.abs(p - 0.5);
      if (w === 'saw') return 2 * p - 1 - blep(p, d);
      const h = (p + 0.5) % 1; return (p < 0.5 ? 1 : -1) + blep(p, d) - blep(h, d);
    });
  }
  noise(o: NoiseOpt) {
    const ratio = (o.to ?? o.f) / o.f, damp = 1 / (o.q ?? 0.8); let lo = 0, bd = 0;
    return this.each(o, (k) => {
      const g = Math.min(1.1, 2 * Math.sin((Math.PI * Math.min(o.f * ratio ** k, RATE * 0.17)) / RATE));
      const hi = this.r() * 2 - 1 - lo - Math.min(damp, 2 / g - g / 2) * bd; bd += g * hi; lo += g * bd;
      return o.type === 'lp' ? lo : o.type === 'hp' ? hi : bd * Math.min(damp, 1.4);
    });
  }
  /** Angeschlagenes Blech: unharmonische Teiltöne, die hohen verklingen zuerst. */
  metal(o: { at?: number; f: number; dur: number; vol?: number; modes?: number[]; bright?: number }) {
    const modes = o.modes ?? [1, 1.52, 2.27, 2.94, 3.83, 5.12, 6.7], b = o.bright ?? 0.7;
    modes.forEach((m, i) => { const f = o.f * m * (1 + (this.r() - 0.5) * 0.02); if (f < RATE * 0.45) this.tone({ at: o.at, f, dur: o.dur / (1 + i * 0.35), vol: (o.vol ?? 1) * b ** i * 0.5, fall: 6, att: 0.0007 }); });
    return this.noise({ at: o.at, f: Math.min(6000, o.f * 5), dur: 0.012, vol: (o.vol ?? 1) * 0.5, q: 0.7 });
  }
  /** Gezupfte Saite. */
  pluck(o: { at?: number; f: number; dur: number; vol?: number; soft?: number }) {
    const len = Math.round(RATE / o.f), line = Float32Array.from({ length: len }, () => this.r() * 2 - 1), s = o.soft ?? 0.5; let i = 0, last = 0;
    return this.each({ at: o.at, dur: o.dur, vol: o.vol, fall: 2.5, att: 0.001 }, () => { const x = line[i]; last = x * (1 - s) + last * s; line[i] = last * 0.996; i = (i + 1) % len; return x; });
  }
  crackle(o: Env & { rate: number; f: number; q?: number }) { for (let t = o.at ?? 0; t < (o.at ?? 0) + o.dur; t += (0.3 + this.r() * 1.4) / o.rate) this.noise({ at: t, f: o.f * (0.6 + this.r()), q: o.q ?? 3, dur: 0.008 + this.r() * 0.02, vol: (o.vol ?? 1) * (0.3 + this.r() * 0.7) }); return this; }
  drive(k: number) { for (let i = 0; i < this.d.length; i++) this.d[i] = Math.tanh(this.d[i] * k); return this; }
  lowpass(f: number) { const a = 1 - Math.exp((-6.283 * f) / RATE); let y = 0, z = 0; for (let i = 0; i < this.d.length; i++) { y += a * (this.d[i] - y); z += a * (y - z); this.d[i] = z; } return this; }
  tremolo(hz: number, depth: number) { for (let i = 0; i < this.d.length; i++) this.d[i] *= 1 - depth * (0.5 + 0.5 * Math.sin((6.283 * hz * i) / RATE)); return this; }
  echo(sec: number, amt: number) { const n = Math.floor(sec * RATE); for (let i = n; i < this.d.length; i++) this.d[i] += this.d[i - n] * amt; return this; }

  /** Gleichstrom raus, Spitze auf 1, Ende auf null. */
  done(): Float32Array {
    const d = this.d; let x1 = 0, y = 0, peak = 1e-6;
    for (let i = 0; i < d.length; i++) { const x = d[i]; y = x - x1 + 0.996 * y; x1 = x; d[i] = y; peak = Math.max(peak, Math.abs(y)); }
    const rel = Math.min(d.length, 0.006 * RATE); for (let i = 0; i < d.length; i++) d[i] = (d[i] / peak) * Math.min(1, (d.length - 1 - i) / rel);
    return d;
  }
  /** Wie done, aber Anfang und Ende gehen nahtlos ineinander über. */
  loop(fade = 0.25): Float32Array {
    const d = this.done(), n = Math.floor(fade * RATE), out = d.slice(0, d.length - n);
    for (let i = 0; i < n; i++) { const k = i / n; out[i] = d[i] * Math.sqrt(k) + d[out.length + i] * Math.sqrt(1 - k); }
    return out;
  }
}
