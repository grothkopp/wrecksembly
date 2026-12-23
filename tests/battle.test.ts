import type { Weather } from '../src/sim/weather';
import { describe, expect, it } from 'vitest';
import { ARENAS, TEST_ARENA } from '../src/sim/arenas';
import { Battle, TIME_LIMIT, describeTactic } from '../src/sim/battle';
import { emptySpec } from '../src/sim/match';
import { MOUNTS, PARTS, SHOP_PARTS, type BotSpec, type Mount } from '../src/sim/parts';

const bot = (chassis: string, level: number, mounts: Partial<Record<Mount, string>>, drive?: string): BotSpec => {
  const s = emptySpec(chassis); s.level = level; let uid = 1;
  for (const [m, id] of Object.entries(mounts)) s.mounts[m as Mount] = { uid: uid++, id, star: 1 };
  if (drive) s.drive = { uid: uid++, id: drive, star: 1 };
  return s;
};
const trace = (a: BotSpec, b: BotSpec, seed: number) => { const f = new Battle(a, b, ARENAS[0], seed); const log: string[] = []; while (!f.result) { f.events.length = 0; f.step(); for (const e of f.events) log.push(`${f.tick} ${JSON.stringify(e)}`); } return { f, log }; };

describe('Kampf', () => {
  it('gleiche Eingabe ergibt das gleiche Protokoll', () => {
    const a = bot('keil', 3, { roof: 'laser', front: 'netz', rear: 'minen' }, 'rallye'), b = bot('klotz', 3, { front: 'saege', rear: 'nitro' }, 'ketten');
    expect(trace(a, b, 5).log).toEqual(trace(a, b, 5).log);
  });
  it('zwei Starter ohne Einkauf treffen sich gegenseitig', () => {
    const { f } = trace(emptySpec('keil'), emptySpec('klotz'), 3);
    expect(f.bots[0].dealt).toBeGreaterThan(0); expect(f.bots[1].dealt).toBeGreaterThan(0);
  });
  it('jeder Kampf endet spätestens am Zeitlimit und mit gültigen Zahlen, mit jedem Teil an jedem Platz', () => {
    for (const d of SHOP_PARTS) for (const m of d.kind === 'drive' ? (['roof'] as Mount[]) : MOUNTS) {
      const s = d.kind === 'drive' ? bot('boje', 5, {}, d.id) : bot('kutter', 5, { [m]: d.id });
      const f = new Battle(s, bot('klotz', 2, { front: 'platte', rear: 'feder' }, 'beine'), ARENAS[1], 9); const r = f.run();
      expect(r.time).toBeLessThanOrEqual(TIME_LIMIT + 0.1);
      for (const b of f.bots) for (const v of [b.x, b.y, b.a, b.hp, b.dealt]) expect(Number.isFinite(v), d.id + m).toBe(true);
    }
  });
  it('der Montageort bestimmt das Verhalten', () => {
    expect(describeTactic(bot('keil', 2, { front: 'saege' })).label).toBe('Sucht Kontakt');
    expect(describeTactic(bot('keil', 4, { roof: 'platte', left: 'nagler' })).label).toContain('Breitseiten links');
    expect(describeTactic(bot('keil', 4, { roof: 'platte', right: 'nagler' })).label).toContain('Breitseiten rechts');
    expect(describeTactic(bot('keil', 2, { roof: 'platte', rear: 'laser' })).label).toBe('Kämpft im Wegfahren');
  });
  it('eine Kiste hält den Laser auf', () => {
    const f = new Battle(bot('keil', 1, { roof: 'laser' }), emptySpec('klotz'), { id: 'dock', name: '', crates: [{ x: 0, y: 0, s: 3, hp: 1e9, kind: 'crate' }] }, 1, [0, 0], { dummy: true });
    f.bots[1].parts = []; let beams = 0;
    for (let i = 0; i < 60; i++) { f.events.length = 0; f.bots[0].x = 0; f.bots[0].y = 3; f.bots[0].vx = f.bots[0].vy = 0; f.bots[1].x = 0; f.bots[1].y = -3; f.step(); beams += f.events.filter((e) => e.t === 'beam').length; }
    expect(beams).toBeGreaterThan(0); expect(f.bots[1].hp).toBe(f.bots[1].maxHp);
  });
  it('eine Wand fängt Treffer auf ihrer Seite ab', () => {
    const f = new Battle(bot('keil', 1, { front: 'platte' }), bot('klotz', 1, { roof: 'laser' }), { ...TEST_ARENA, crates: [] }, 4);
    while (!f.result && f.bots[0].parts.find((p) => p.mount === 'front')!.blocked === 0) f.step();
    expect(f.bots[0].parts.find((p) => p.mount === 'front')!.blocked).toBeGreaterThan(0);
  });
  it('Katalog ist vollständig: 24 Teile, sechs je Baureihe, eindeutige IDs', () => {
    expect(SHOP_PARTS).toHaveLength(24); expect(new Set(SHOP_PARTS.map((p) => p.id)).size).toBe(24);
    for (const f of ['werft', 'raffinerie', 'umspannwerk', 'fischerei']) expect(SHOP_PARTS.filter((p) => p.fam === f)).toHaveLength(6);
    expect(PARTS.basiskanone.cost).toBe(0);
  });
});

describe('Halten und Wetter', () => {
  it('Waffen reißen nie ab, Technik schon', () => {
    let worn = 0, broke = 0;
    for (let i = 0; i < 12; i++) {
      const { log, f } = trace(bot('keil', 3, { roof: 'laser', front: 'saege', rear: 'platte', left: 'nagler' }), bot('klotz', 3, { roof: 'raketen', front: 'hammer', left: 'schild', rear: 'flammer' }), i);
      for (const l of log) { if (l.includes('"worn"')) worn++; if (l.includes('"break"')) { broke++; expect(/platte|schild/.test(l)).toBe(true); } }
      for (const b of f.bots) for (const p of b.parts) if (!['platte', 'schild'].includes(p.def.id)) expect(p.broken).toBe(false);
    }
    expect(worn).toBeGreaterThan(0); expect(broke).toBeGreaterThan(0);
  });
  it('die Platte bleibt auf ihrer Seite', () => {
    const f = new Battle(bot('keil', 1, { front: 'platte' }), bot('klotz', 1, { roof: 'laser' }), ARENAS[0], 4); while (!f.result) { f.step(); for (const p of f.bots[0].parts) if (p.def.id === 'platte') expect(p.aim).toBeCloseTo(0, 5); }
  });
  it('Regen halbiert den Flammer, Nebel kappt die Reichweite, Springflut kommt früh', () => {
    const mk = (id: string, weather: Weather) => new Battle(bot('keil', 1, { front: id }), bot('klotz', 1, {}), ARENAS[0], 1, [0, 0], { weather });
    const p = (id: string, w: Weather) => mk(id, w).bots[0].parts.find((q) => q.def.id === id)!;
    expect(p('flammer', 'regen').dps).toBeCloseTo(p('flammer', 'klar').dps / 2, 3); expect(p('laser', 'nebel').reach).toBeLessThan(3.7); expect(mk('laser', 'springflut').tideStart).toBe(8);
  });
});
