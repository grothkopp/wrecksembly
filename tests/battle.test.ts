import type { Weather } from '../src/sim/weather';
import { describe, expect, it } from 'vitest';
import { ARENAS, TEST_ARENA } from '../src/sim/arenas';
import { Battle, TIME_LIMIT, describeTactic, partArc, reaches } from '../src/sim/battle';
import { emptySpec } from '../src/sim/match';
import { MOUNTS, MOUNT_ANGLE, PARTS, SHOP_PARTS, type BotSpec, type Mount } from '../src/sim/parts';

const bot = (chassis: string, level: number, mounts: Partial<Record<Mount, string>>, drive?: string): BotSpec => {
  const s = emptySpec(chassis); s.level = level; let uid = 1;
  for (const [m, id] of Object.entries(mounts)) s.mounts[m as Mount] = { uid: uid++, id, star: 1 };
  if (drive) s.drive = { uid: uid++, id: drive, star: 1 };
  return s;
};
const trace = (a: BotSpec, b: BotSpec, seed: number) => { const f = new Battle(a, b, ARENAS[0], seed); const log: string[] = []; while (!f.result) { f.events.length = 0; f.step(); for (const e of f.events) log.push(`${f.tick} ${JSON.stringify(e)}`); } return { f, log }; };

const rel = (f: Battle, m: Mount) => { const [a, b] = f.bots, w = Math.atan2(b.y - a.y, b.x - a.x) - a.a - MOUNT_ANGLE[m]; return Math.abs(Math.atan2(Math.sin(w), Math.cos(w))); };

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
  }, 20000);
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
      const { log, f } = trace(bot('keil', 3, { roof: 'laser', front: 'saege', rear: 'platte', left: 'nagler' }), bot('klotz', 4, { roof: 'nagler', front: 'platte', left: 'schild' }), i);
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

describe('Ausrichtung', () => {
  it('die Waffe mit der kürzesten Reichweite führt', () => {
    expect(describeTactic(bot('keil', 5, { front: 'saege', roof: 'laser', left: 'nagler', rear: 'raketen' })).lead!.def.id).toBe('saege');
    expect(describeTactic(bot('keil', 5, { front: 'saege', rear: 'saege' })).lead!.mount).toBe('front');
    const t = describeTactic(bot('keil', 5, { roof: 'laser', front: 'flammer' })); expect(t.lead!.def.id).toBe('flammer'); expect(t.d).toBeLessThanOrEqual(PARTS.flammer.range!);
  });
  it('mit Säge vorn fährt jeder Bot früh in den Nahkampf und zeigt dabei die Säge', () => {
    for (const dr of ['raeder', 'ketten', 'rallye', 'beine', 'kissen']) for (const extra of [{ rear: 'saege' }, { roof: 'laser', left: 'nagler' }] as Partial<Record<Mount, string>>[]) {
      // Beim Lösen darf der Bot abdrehen, sonst muss die Säge zum Gegner zeigen.
      let near = 0, good = 0, first = 0;
      for (const seed of [1, 2, 3, 4, 5]) {
        const f = new Battle(bot('keil', 5, { front: 'saege', ...extra }, dr), bot('klotz', 2, { front: 'nagler' }), { ...TEST_ARENA, crates: [] }, seed); let hit = 99;
        while (!f.result) { f.step(); const [a, b] = f.bots, p = a.parts.find((q) => q.mount === 'front')!; if (p.uses) hit = Math.min(hit, f.time); if (a.phase !== 'break' && Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r <= p.reach) { near++; if (rel(f, 'front') <= p.arc) good++; } }
        first = Math.max(first, hit);
      }
      expect(first, dr).toBeLessThan(9); expect(good / near, dr).toBeGreaterThan(0.9);
    }
  });
  it('Seitenwaffen erreichen geradeaus, aber nicht die andere Seite, und die Platte schützt nur ihr Viertel', () => {
    expect(partArc('nagler', 'left').arc).toBeGreaterThan(Math.PI / 2); expect(partArc('nagler', 'left').arc).toBeLessThan(Math.PI * 0.7); expect(partArc('hammer', 'left').arc).toBeLessThan(Math.PI / 2);
    expect(reaches('nagler', 'left')).toEqual(['front', 'left', 'rear']); expect(reaches('platte', 'left')).toEqual(['left']); expect(reaches('laser', 'roof')).toHaveLength(4);
  });
});

describe('Nahkampf-Rhythmus', () => {
  const DRIVES = ['raeder', 'ketten', 'rallye', 'beine', 'kissen'];
  /** Zählt Angriffe (neu nach mehr als einem Feld Abstand) und den längsten Kontakt am Stück. */
  const watch = (a: BotSpec, b: BotSpec, seed: number) => {
    const f = new Battle(a, b, { ...TEST_ARENA, crates: [] }, seed); let attacks = 0, away = true, run = 0, longest = 0;
    while (!f.result) {
      f.step(); const [p, q] = f.bots, gap = Math.hypot(p.x - q.x, p.y - q.y) - p.r - q.r;
      if (gap <= 0.75) { run++; longest = Math.max(longest, run / 30); if (away) { attacks++; away = false; } } else { run = 0; if (gap > 1) away = true; }
    }
    return { attacks, longest };
  };
  it('zwei Sägen verhaken sich nicht, sondern greifen immer wieder neu an', () => {
    for (const dr of DRIVES) {
      const all = [1, 2, 3, 4].map((seed) => watch(bot('keil', 3, { front: 'saege' }, dr), bot('klotz', 3, { front: 'saege' }, dr), seed));
      expect(all.reduce((n, r) => n + r.attacks, 0) / 4, dr).toBeGreaterThanOrEqual(3);
      for (const r of all) expect(r.longest, dr).toBeLessThan(5);
    }
  });
  it('zwischen zwei Angriffen steht kein Bot quer herum, und er kommt aus einem neuen Winkel', () => {
    for (const dr of DRIVES) {
      let turn = 0, n = 0;
      for (const seed of [1, 2, 3, 4]) for (const foe of [{ front: 'saege' }, { roof: 'laser' }] as Partial<Record<Mount, string>>[]) {
        const f = new Battle(bot('keil', 3, { front: 'saege' }, dr), bot('klotz', 3, foe), { ...TEST_ARENA, crates: [] }, seed); let idle = 0, from = 0, last = 'fight';
        while (!f.result) {
          f.step(); const [a, b] = f.bots, gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
          idle = gap > 0.75 && a.net <= 0 && a.stun <= 0 && Math.hypot(a.vx + a.ex, a.vy + a.ey) < 0.8 && rel(f, 'front') > 0.8 ? idle + 1 : 0;
          expect(idle / 30, dr).toBeLessThan(0.4);
          const at = Math.atan2(a.y - b.y, a.x - b.x);
          if (a.phase === 'break' && last !== 'break') from = at;
          if (a.phase === 'fight' && last === 'charge') { turn += Math.abs(Math.atan2(Math.sin(at - from), Math.cos(at - from))); n++; }
          last = a.phase;
        }
      }
      expect(turn / n, dr).toBeGreaterThan(0.35);
    }
  });
  it('Fernkämpfer behalten ihren Abstand und machen den Rhythmus nicht mit', () => {
    const f = new Battle(bot('keil', 2, { roof: 'laser' }), bot('klotz', 2, { front: 'saege' }), ARENAS[0], 2);
    while (!f.result) { f.step(); expect(f.bots[0].phase).toBe('fight'); }
  });
  it('ein festgehaltener Gegner wird nicht losgelassen', () => {
    const f = new Battle(bot('keil', 3, { front: 'saege' }), bot('klotz', 3, { front: 'platte' }), { ...TEST_ARENA, crates: [] }, 3); let held = 0;
    while (!f.result && f.time < 14) { f.bots[1].net = 1; f.step(); held++; expect(f.bots[0].phase).not.toBe('break'); }
    expect(held).toBeGreaterThan(60);
  });
});
