import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RATE } from '../src/audio/dsp';
import { BARS, FIGHT_LEAD, INSTRUMENTS, notesAt, SHOP_LEAD } from '../src/audio/music';
import { DEFAULTS, gainOf, parseSettings } from '../src/audio/settings';
import { DRIVE_LOOP, LOOPS, renderLoop, renderSound, SOUNDS } from '../src/audio/sounds';
import { FAMILY_IDS, PARTS } from '../src/sim/parts';

const stats = (d: Float32Array) => { let peak = 0, sum = 0, ok = true; for (const x of d) { if (!Number.isFinite(x)) ok = false; peak = Math.max(peak, Math.abs(x)); sum += x * x; } return { ok, peak, rms: Math.sqrt(sum / d.length) }; };

describe('Klänge', () => {
  it('sind hörbar, übersteuern nicht und enden ohne Knacken', () => {
    for (const [name, def] of Object.entries(SOUNDS)) for (let i = 0; i < (def.n ?? 1); i++) {
      const d = renderSound(name, i), s = stats(d);
      expect(s.ok, name).toBe(true); expect(s.peak, name).toBeCloseTo(1, 1); expect(s.rms, name).toBeGreaterThan(0.02);
      expect(Math.abs(d[d.length - 1]), name).toBeLessThan(0.01); expect(d.length / RATE, name).toBeLessThan(4.5);
    }
  });
  it('laufen in Dauerschleife ohne Sprung', () => {
    for (const name of Object.keys(LOOPS)) {
      const d = renderLoop(name), s = stats(d); expect(s.ok, name).toBe(true);
      let jump = 0; for (let i = 1; i < d.length; i++) jump = Math.max(jump, Math.abs(d[i] - d[i - 1]));
      expect(Math.abs(d[0] - d[d.length - 1]), name).toBeLessThanOrEqual(jump);
    }
  });
  it('gibt es zu jedem Namen, den das Spiel abspielt', () => {
    const src = ['src/ui', 'src/render'].flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`${p}/${f}`, 'utf8'))).join('\n');
    const used = [...src.matchAll(/(?:audio\.play|\bsnd|\bsay)\('(\w+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(40); for (const n of used) expect(SOUNDS[n], n).toBeDefined();
    for (const n of ['laser', 'rail', 'tesla', ...FAMILY_IDS]) expect(SOUNDS[n], n).toBeDefined();
    for (const p of Object.values(PARTS)) if (p.kind === 'drive') expect(LOOPS[DRIVE_LOOP[p.id]], p.id).toBeDefined();
  });
});

describe('Musik', () => {
  it('bleibt in e-Moll und hat vollständige Takte', () => {
    for (const tab of [SHOP_LEAD, FIGHT_LEAD]) { expect(tab.length).toBe(BARS); for (const b of tab) expect(b.length).toBe(8); }
    const scale = new Set([0, 2, 3, 5, 7, 8, 10, 11]), drums = new Set(['kick', 'snare', 'rim', 'hat', 'crash', 'clank']);
    for (const mood of ['shop', 'rest', 'fight'] as const) for (let heat = 0; heat < 4; heat++) for (let s = 0; s < 512; s++) for (const n of notesAt(mood, s, heat)) if (!drums.has(n.inst)) expect(scale.has(((n.semi % 12) + 12) % 12), `${mood} ${s} ${n.inst} ${n.semi}`).toBe(true);
  });
  it('wird mit der Lage dichter und schweigt, wenn sie aus ist', () => {
    const count = (h: number) => { let n = 0; for (let s = 0; s < 256; s++) n += notesAt('fight', s, h).length; return n; };
    expect(count(0)).toBeLessThan(count(1)); expect(count(1)).toBeLessThan(count(2)); expect(count(2)).toBeLessThan(count(3)); expect(notesAt('off', 0)).toEqual([]);
  });
  it('hat brauchbare Instrumente', () => { for (const [k, f] of Object.entries(INSTRUMENTS)) { const s = stats(f()); expect(s.ok, k).toBe(true); expect(s.peak, k).toBeCloseTo(1, 1); } });
});

describe('Toneinstellungen', () => {
  it('überstehen fehlende, kaputte und alte Werte', () => {
    expect(parseSettings(null)).toEqual(DEFAULTS); expect(parseSettings('{kaputt')).toEqual(DEFAULTS); expect(parseSettings('null')).toEqual(DEFAULTS);
    expect(parseSettings(null, '1').on).toBe(false); expect(parseSettings('{"on":true}', '1').on).toBe(true);
    expect(parseSettings('{"vol":7,"sfx":-1,"music":"x"}')).toEqual({ ...DEFAULTS, vol: 1, sfx: 0 });
    expect(gainOf(0)).toBe(0); expect(gainOf(1)).toBe(1);
  });
});
