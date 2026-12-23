/**
 * Sucht unfaire Vorteile durch Umschmieden und Wetter.
 * npx vite-node tools/vorteil.ts -- <Partien> <Versatz> [Strategie]
 * Ein Pilot spielt mit fester Strategie gegen drei normale KI-Piloten, gleiche Seeds je Strategie. Fair wäre Platz 2,5.
 */
import { ARENA_BY_ID, ARENAS } from '../src/sim/arenas';
import { PROFILES, aiTurn } from '../src/sim/ai';
import { Battle } from '../src/sim/battle';
import { allLocs, createBattle, emptySpec, forge, forgeCost, forgeOffers, getPart, move, newMatch, opponentOf, resolveRound, sellValue, type Match, type Pilot } from '../src/sim/match';
import { PARTS, SHOP_PARTS, type Mount, type PartInst } from '../src/sim/parts';
import { Rng } from '../src/sim/rng';
import { WEATHERS, weatherEffect } from '../src/sim/weather';

const n = Number(process.argv[2] ?? 20), shift = Number(process.argv[3] ?? 0);
/** Nur Strategien mit diesem Wort im Namen. */
const only = process.argv[4] ?? '';

// 1) Geldkreislauf: umschmieden und verkaufen darf nie Gewinn bringen.
if (!shift) {
  let worst = -99, what = ''; const m = newMatch(1, null, PROFILES.slice(0, 4).map((p) => ({ name: '', profile: p.id, chassis: p.chassis })), 'normal');
  for (const d of SHOP_PARTS) for (const e of SHOP_PARTS) for (let star = 1; star <= 4; star++) {
    if (d === e || (d.kind === 'drive') !== (e.kind === 'drive') || e.tier > d.tier + 1) continue;
    const a: PartInst = { uid: 1, id: d.id, star }, b = { ...a, id: e.id }, gain = sellValue(b) - sellValue(a) - forgeCost(a, e.id);
    if (gain > worst) { worst = gain; what = `${d.id} → ${e.id} ★${star}`; }
  }
  console.log(`Bester Gewinn aus umschmieden und verkaufen: ${worst} Muttern (${what})`, m.v);
}

// 2) Strategien.
const score = (m: Match, p: Pilot) => { const o = opponentOf(m, p.seat)!; let s = 0; for (const seed of [77, 78]) { const r = new Battle(structuredClone(p.spec), structuredClone(m.seen[o.seat]), ARENA_BY_ID[m.arena], seed, [0, 0], { weather: m.weather }).run(); s += r.hpFrac[0] - r.hpFrac[1]; } return s; };
/** Probiert jedes bezahlbare Angebot im Probekampf und nimmt das beste. So gut kann es ein Mensch kaum. */
function forgeBest(m: Match, p: Pilot) {
  let best = score(m, p) + 0.05, pick: (() => void) | null = null;
  for (const l of allLocs(p)) for (const id of forgeOffers(m, p, l)) {
    const c = structuredClone(m); const q = c.pilots[p.seat]; if (!getPart(q, l) || !forge(c, q, l, id).ok) continue;
    const s = score(c, q); if (s > best) { best = s; pick = () => { forge(m, p, l, id); }; }
  }
  pick?.();
}
/** Vergleich: derselbe Aufwand, aber nur Plätze tauschen. Trennt den Wert der Esse vom Wert des Probierens. */
function swapBest(m: Match, p: Pilot) {
  let best = score(m, p) + 0.05, pick: (() => void) | null = null; const locs = allLocs(p);
  for (const a of locs) for (const b of locs) {
    if (a === b) continue; const c = structuredClone(m), q = c.pilots[p.seat]; if (!move(q, a, b).ok) continue;
    const s = score(c, q); if (s > best) { best = s; pick = () => { move(p, a, b); }; }
  }
  pick?.();
}
const plans: Record<string, (m: Match, p: Pilot) => void> = {
  'nie umschmieden': (m, p) => { p.forged = true; aiTurn(m, p); },
  'perfekt umschmieden': (m, p) => { p.forged = true; const keep = p.nuts > 6 ? 3 : 0; p.nuts -= keep; aiTurn(m, p); p.nuts += keep; p.forged = false; forgeBest(m, p); },
  // So würde ein Mensch es ausreizen: jede Runde das stärkste unpassende Teil gegen eines tauschen, dem das Wetter hilft.
  'immer nach Wetter': (m, p) => {
    p.forged = true; const keep = p.nuts > 6 ? 3 : 0; p.nuts -= keep; aiTurn(m, p); p.nuts += keep; p.forged = false;
    const own = allLocs(p).filter((l) => l.k === 'mount' && getPart(p, l)).sort((a, b) => getPart(p, b)!.star - getPart(p, a)!.star);
    for (const l of own) { const q = getPart(p, l)!; if (weatherEffect(m.weather, PARTS[q.id]) > 0) continue; const id = forgeOffers(m, p, l).find((x) => weatherEffect(m.weather, PARTS[x]) > 0); if (id && forge(m, p, l, id).ok) break; }
  },
  'perfekt tauschen': (m, p) => { p.forged = true; const keep = p.nuts > 6 ? 3 : 0; p.nuts -= keep; aiTurn(m, p); p.nuts += keep; swapBest(m, p); },
};
for (const [name, act] of Object.entries(plans)) {
  if (!name.includes(only)) continue;
  let sum = 0, win = 0; for (let i = 0; i < n; i++) {
    const g = i + shift * 1000, ps = new Rng(g + 1).shuffle([...PROFILES]).slice(0, 4), m = newMatch(g * 7919 + 13, null, ps.map((p) => ({ name: '', profile: p.id, chassis: p.chassis })), 'normal');
    while (m.phase === 'shop' && m.round < 30) { m.pilots.forEach((p, s) => { if (p.lives > 0) (s ? aiTurn(m, p) : act(m, p)); }); resolveRound(m, m.pairs.map((pair) => { const b = createBattle(m, pair); return { pair, result: b.run(), maxHp: [b.bots[0].maxHp, b.bots[1].maxHp] as [number, number] }; })); }
    sum += m.pilots[0].place; if (m.pilots[0].place === 1) win++;
  }
  console.log(`Strategie|${name}|${sum}|${win}|${n}`);
}

// 3) Ganz auf das Wetter gebaut: vier passende Waffen gegen gemischte Bots gleicher Stärke.
const rng = new Rng(3 + shift), W = SHOP_PARTS.filter((p) => p.kind !== 'drive'), slots: Mount[] = ['roof', 'front', 'left', 'rear'];
for (const w of WEATHERS) for (const [tag, dir] of [['voll', 1], ['gegen', -1]] as const) {
  const fit = W.filter((d) => weatherEffect(w, d) === dir); if (!fit.length) continue; let wet = 0, dry = 0; const c = 24;
  for (let i = 0; i < c; i++) {
    const mk = (list: typeof W) => { const s = emptySpec('keil'); s.level = 3; for (const k of slots) s.mounts[k] = { uid: 1, id: rng.pick(list).id, star: 2 }; s.drive = { uid: 2, id: rng.pick(['ketten', 'beine', 'raeder']), star: 1 }; return s; };
    const a = mk(fit), b = mk(W); if (new Battle(a, b, ARENAS[i % 3], i, [0, 0], { weather: w }).run().winner === 0) wet++; if (new Battle(a, b, ARENAS[i % 3], i).run().winner === 0) dry++;
  }
  console.log(`Wetter|${w} ${tag}|${wet}|${dry}|${c}`);
}
