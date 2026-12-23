import { describe, expect, it } from 'vitest';
import { PROFILES, aiTurn } from '../src/sim/ai';
import { allLocs, autoMerge, buy, createBattle, forge, forgeCost, forgeOffers, getPart, lifeLoss, move, newMatch, opponentOf, resolveRound, sell, sellValue, type Match } from '../src/sim/match';
import { SHOP_PARTS, type PartInst } from '../src/sim/parts';

const fresh = (seed = 1): Match => newMatch(seed, { name: 'Du', chassis: 'keil' }, PROFILES.slice(0, 3).map((p) => ({ name: p.name, profile: p.id, chassis: p.chassis })), 'normal');
const part = (uid: number, id: string, star = 1): PartInst => ({ uid, id, star });
const res = (winner: 0 | 1 | -1, a: number, b: number) => ({ winner, hpFrac: [a, b] as [number, number], time: 10 });

describe('Leben', () => {
  it('33, 34, 66 und 67 von 100 kosten 1, 2, 2 und 3', () => {
    expect([33, 34, 66, 67].map((hp) => lifeLoss(res(0, hp / 100, 0), 1, 100, 1))).toEqual([1, 2, 2, 3]);
  });
  it('ab Runde sieben eins mehr', () => expect(lifeLoss(res(0, 0.2, 0), 1, 100, 7)).toBe(2));
});

describe('Turnier', () => {
  it('in drei Runden trifft jeder jeden einmal', () => {
    const m = fresh(), seen = new Set<string>();
    for (let r = 0; r < 3; r++) { for (const p of m.pairs) seen.add([p.a, p.b].sort().join()); resolveRound(m, m.pairs.map((pair) => ({ pair, result: res(-1, 0, 0), maxHp: [100, 100] }))); }
    expect(seen.size).toBe(6);
  });
  it('zu dritt: kein Freilos, Kopie kostet das Original nichts', () => {
    const m = fresh(); m.pilots[3].lives = 1;
    resolveRound(m, m.pairs.map((pair) => ({ pair, result: res(0, 1, 0), maxHp: [100, 100] })));
    expect(m.pilots[3].lives).toBe(0); expect(m.pilots[3].place).toBe(4);
    expect(m.pairs).toHaveLength(2); const c = m.pairs.find((p) => p.copy)!; expect(c).toBeTruthy();
    for (const s of [0, 1, 2]) expect(opponentOf(m, s)).not.toBeNull();
    const before = m.pilots[c.b].lives;
    resolveRound(m, m.pairs.map((pair) => ({ pair, result: pair.copy ? res(0, 1, 0) : res(pair.b === c.b ? 1 : 0, 1, 1), maxHp: [100, 100] })));
    expect(m.pilots[c.b].lives).toBe(before);
  });
  it('Remis der letzten beiden ist ein geteilter Sieg ohne neue Runde', () => {
    const m = fresh(); m.pilots[2].lives = m.pilots[3].lives = 0; m.pilots[0].lives = m.pilots[1].lives = 1; m.pairs = [{ a: 0, b: 1, copy: false }]; const r = m.round, n = m.pilots[0].nuts;
    resolveRound(m, [{ pair: m.pairs[0], result: res(-1, 0, 0), maxHp: [100, 100] }]);
    expect(m.phase).toBe('done'); expect(m.round).toBe(r); expect(m.pilots[0].nuts).toBe(n); expect([m.pilots[0].place, m.pilots[1].place]).toEqual([1, 1]);
  });
  it('ein ganzes KI-Turnier endet, ist wiederholbar und verliert keine Regeln', () => {
    const play = () => { const m = newMatch(77, null, PROFILES.slice(0, 4).map((p) => ({ name: p.name, profile: p.id, chassis: p.chassis })), 'normal');
      while (m.phase === 'shop' && m.round < 40) { for (const p of m.pilots) if (p.lives > 0) { aiTurn(m, p); expect(p.nuts).toBeGreaterThanOrEqual(0); } resolveRound(m, m.pairs.map((pair) => { const b = createBattle(m, pair); return { pair, result: b.run(), maxHp: [b.bots[0].maxHp, b.bots[1].maxHp] as [number, number] }; })); } return m; };
    const a = play(); expect(a.phase).toBe('done'); expect(a.pilots.filter((p) => p.place === 1).length).toBeGreaterThan(0); expect(play()).toEqual(a);
  }, 60000);
});

describe('Werkstatt', () => {
  it('zwei gleiche verschmelzen, die Bank zieht nach', () => {
    const m = fresh(), p = m.pilots[0]; p.nuts = 9; p.spec.mounts.front = part(900, 'laser', 1); p.bench[0] = part(901, 'laser', 2); p.shop[0] = 'laser';
    const o = buy(m, p, 0); expect(o.ok).toBe(true); expect(p.spec.mounts.front).toMatchObject({ id: 'laser', star: 3 }); expect(p.bench[0]).toBeNull(); expect(p.nuts).toBe(7);
  });
  it('volle Bank: Fusion geht, neues Teil nicht, und nichts wird abgebucht', () => {
    const m = fresh(), p = m.pilots[0]; p.nuts = 9; p.spec.mounts = { roof: part(1000, 'nagler'), front: part(1001, 'saege') }; p.bench = ['netz', 'minen', 'platte', 'flammer'].map((id, i) => part(1010 + i, id)); p.shop = ['netz', 'laser', null, null];
    expect(buy(m, p, 1).ok).toBe(false); expect(p.nuts).toBe(9); expect(p.shop[1]).toBe('laser');
    expect(buy(m, p, 0).ok).toBe(true); expect(p.bench[0]!.star).toBe(2);
  });
  it('vier Sterne sind das Ende, Fahrwerk passt nur unten', () => {
    const m = fresh(), p = m.pilots[0]; p.spec.mounts.roof = part(1, 'laser', 4); p.bench[0] = part(2, 'laser', 4); p.bench[1] = part(3, 'ketten');
    move(p, { k: 'bench', i: 0 }, { k: 'mount', m: 'roof' }); expect(p.spec.mounts.roof!.star).toBe(4); expect(p.bench[0]!.star).toBe(4);
    expect(move(p, { k: 'bench', i: 1 }, { k: 'mount', m: 'front' }).ok).toBe(false); expect(move(p, { k: 'bench', i: 1 }, { k: 'drive' }).ok).toBe(true);
  });
  it('kaufen und sofort verkaufen bringt nie Gewinn', () => {
    const m = fresh(), p = m.pilots[0]; p.shop[0] = 'laser'; const n = p.nuts; buy(m, p, 0, { k: 'bench', i: 0 }); sell(p, { k: 'bench', i: 0 }); expect(p.nuts).toBeLessThan(n);
  });
  it('KI kennt die geheime Bank des Gegners nicht', () => {
    const a = fresh(3), b = fresh(3); b.pilots[0].bench[0] = part(5000, 'rail', 4); aiTurn(a, a.pilots[1]); aiTurn(b, b.pilots[1]); expect(b.pilots[1]).toEqual(a.pilots[1]);
  });
  it('gleiche Teile finden sich immer: Bank und Bank, Bank und Bot, alles voll', () => {
    const m = fresh(), p = m.pilots[0]; p.nuts = 9; p.bench[0] = part(901, 'laser'); p.shop = ['laser', null, null, null];
    expect(buy(m, p, 0)).toMatchObject({ merged: { star: 2 } }); expect(p.bench.filter(Boolean)).toHaveLength(1);
    // Zwei ★★ auf der Bank warten auf das montierte ★★ und ★★★: Kaskade landet am Bot.
    p.spec.mounts.front = part(902, 'laser', 3); p.bench[1] = part(903, 'laser', 2); autoMerge(p);
    expect(p.spec.mounts.front).toMatchObject({ id: 'laser', star: 4 }); expect(p.bench.every((q) => !q)).toBe(true);
    p.spec.level = 1; p.spec.mounts = { roof: part(904, 'nagler'), front: part(905, 'saege') }; p.bench = [part(906, 'netz'), part(907, 'minen'), part(908, 'platte'), part(909, 'frost')]; p.shop = ['saege', 'netz', null, null];
    expect(buy(m, p, 0).ok).toBe(true); expect(p.spec.mounts.front!.star).toBe(2); expect(buy(m, p, 1).ok).toBe(true); expect(p.bench[0]!.star).toBe(2);
  });
  it('das dritte Teil bleibt liegen, das vierte macht ★★★ am Bot', () => {
    const m = fresh(), p = m.pilots[0]; p.nuts = 20; p.spec.mounts.front = part(901, 'saege', 2); p.shop = ['saege', 'saege', null, null];
    buy(m, p, 0, { k: 'bench', i: 0 }); expect(p.bench[0]!.star).toBe(1); buy(m, p, 1); expect(p.spec.mounts.front!.star).toBe(3); expect(p.bench[0]).toBeNull();
  });
  it('auf den Bot gezogen landet die Fusion mit der Bank am Bot', () => {
    const m = fresh(), p = m.pilots[0]; p.nuts = 9; p.bench[2] = part(901, 'saege'); p.shop[0] = 'saege';
    buy(m, p, 0, { k: 'mount', m: 'front' }); expect(p.spec.mounts.front!.star).toBe(2); expect(p.bench[2]).toBeNull();
  });
  it('umschmieden: gleiche Sterne, einmal pro Runde, Fahrwerk bleibt Fahrwerk', () => {
    const m = fresh(), p = m.pilots[0]; p.nuts = 9; p.spec.mounts.front = part(901, 'saege', 3); p.spec.drive = part(902, 'ketten', 2); const at = { k: 'mount', m: 'front' } as const;
    const o = forgeOffers(m, p, at); expect(new Set(o).size).toBe(3); expect(o).not.toContain('saege'); expect(forgeOffers(m, p, at)).toEqual(o);
    expect(forgeOffers(m, p, { k: 'drive' }).every((id) => ['rallye', 'kissen', 'beine'].includes(id))).toBe(true);
    expect(forge(m, p, at, 'saege').ok).toBe(false); const c = forgeCost(p.spec.mounts.front!, o[0]); expect(forge(m, p, at, o[0]).ok).toBe(true); expect(p.nuts).toBe(9 - c); expect(p.spec.mounts.front).toMatchObject({ id: o[0], star: 3 });
    expect(forge(m, p, { k: 'drive' }, 'beine').ok).toBe(false);
  });
  it('umschmieden ist kein Geldtrick und schenkt keinen Stern', () => {
    for (const d of SHOP_PARTS) for (const e of SHOP_PARTS) for (let star = 1; star <= 4; star++) { const a = part(1, d.id, star); expect(sellValue({ ...a, id: e.id }) - sellValue(a) - forgeCost(a, e.id)).toBeLessThan(0); }
    const m = fresh(), p = m.pilots[0]; p.spec.level = 3; p.spec.mounts = { roof: part(901, 'laser', 2), front: part(902, 'saege', 2) }; p.bench = [part(903, 'nagler', 2), part(904, 'flammer', 1), null, null];
    for (let u = 0; u < 60; u++) { p.spec.mounts.rear = part(1000 + u, 'minen', 2); const o = forgeOffers(m, p, { k: 'mount', m: 'rear' }); expect(o).toHaveLength(3); for (const id of ['laser', 'saege', 'nagler', 'minen']) expect(o).not.toContain(id); }
  });
  it('nach einem KI-Zug liegt nirgends ein verschmelzbares Paar', () => {
    const m = fresh(9); for (let r = 0; r < 5; r++) { for (const p of m.pilots.slice(1)) { aiTurn(m, p); const k = allLocs(p).map((l) => getPart(p, l)).filter((q) => q && q.star < 4).map((q) => q!.id + q!.star); expect(new Set(k).size).toBe(k.length); } resolveRound(m, m.pairs.map((pair) => ({ pair, result: res(-1, 0, 0), maxHp: [100, 100] }))); }
  });
  it('Wetter: Runde eins klar, nie zweimal dasselbe', () => {
    const m = fresh(4), w = [m.weather]; for (let r = 0; r < 8; r++) { resolveRound(m, m.pairs.map((pair) => ({ pair, result: res(-1, 0, 0), maxHp: [100, 100] }))); w.push(m.weather); }
    expect(w[0]).toBe('klar'); expect(w.some((x) => x !== 'klar')).toBe(true); w.forEach((x, i) => { if (i && x !== 'klar') expect(x).not.toBe(w[i - 1]); });
  });
});
