/** Balance-Messung ohne Grafik: npm run balance -- [Turniere] [teile|turnier|alles] [Versatz] [Teiler] */
import { ARENAS } from '../src/sim/arenas';
import { Battle } from '../src/sim/battle';
import { PROFILES, aiTurn } from '../src/sim/ai';
import { createBattle, emptySpec, newMatch, resolveRound } from '../src/sim/match';
import { PARTS, SHOP_PARTS, type Mount } from '../src/sim/parts';
import { weatherEffect } from '../src/sim/weather';
import { Rng } from '../src/sim/rng';

const n = Number(process.argv[2] ?? 24);
/** Teil der Messung: „teile“, „turnier“ oder beides. Zweite Zahl verschiebt die Seeds für parallele Läufe. */
const what = process.argv[3] ?? 'alles';
const shift = Number(process.argv[4] ?? 0);
const shard = Number(process.argv[5] ?? 1);
const pct = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`;

// 1) Jedes Teil einzeln an jedem Platz gegen den unveränderten Starter und gegen ein gemischtes Feld.
const rng = new Rng(7);
const field = Array.from({ length: 9 }, () => {
  const s = emptySpec(rng.pick(['keil', 'klotz', 'boje', 'kutter'])); s.level = 3;
  const w = SHOP_PARTS.filter((p) => p.kind !== 'drive');
  for (const m of ['roof', 'front', 'rear', 'left'] as Mount[]) s.mounts[m] = { uid: 1, id: rng.pick(w).id, star: 1 };
  s.drive = { uid: 2, id: rng.pick(SHOP_PARTS.filter((p) => p.kind === 'drive')).id, star: 1 };
  return s;
});
const t0 = Date.now(); let fights = 0;
console.log('Teil          Starter  ' + ['roof', 'front', 'rear', 'left'].map((m) => m.padEnd(6)).join(''));
if (what !== 'turnier') for (const d of SHOP_PARTS.filter((_, i) => i % shard === shift)) {
  const row: string[] = [];
  let win1 = 0; const s1 = emptySpec('keil');
  if (d.kind === 'drive') s1.drive = { uid: 1, id: d.id, star: 1 }; else s1.mounts.front = { uid: 1, id: d.id, star: 1 };
  for (let i = 0; i < 6; i++) { fights++; if (new Battle(s1, emptySpec('keil'), ARENAS[i % 3], i).run().winner === 0) win1++; }
  for (const m of d.kind === 'drive' ? ['drive'] : ['roof', 'front', 'rear', 'left']) {
    let w = 0, c = 0;
    for (const f of field) for (const foe of field) {
      if (f === foe || (field.indexOf(f) + field.indexOf(foe)) % 2) continue; fights++;
      const s = structuredClone(f);
      if (m === 'drive') s.drive = { uid: 9, id: d.id, star: 1 }; else s.mounts[m as Mount] = { uid: 9, id: d.id, star: 1 };
      const r = new Battle(s, foe, ARENAS[c % 3], c).run(); c++; if (r.winner === 0) w++;
    }
    row.push(pct(w, c).padEnd(6));
  }
  console.log(d.id.padEnd(14) + pct(win1, 6).padEnd(9) + row.join(''));
}
console.log('ms pro Kampf', ((Date.now() - t0) / fights).toFixed(1));

// 2) Ganze Turniere, nur KI.
const place: Record<string, number[]> = {}; let rounds = 0, time = 0, fc = 0, draws = 0, zero = 0; const times: number[] = [];
/** Je Wetter: [Kämpfe, Siege des besser angepassten Bots, Zeit]. */
const sky: Record<string, [number, number, number, number]> = {}; let kinds = 0, pilots = 0;
const usage: Record<string, [number, number]> = {}; const stars = [0, 0, 0, 0, 0]; const perRound: Record<number, number[]> = {};
for (let i = shift * 1000; what !== 'teile' && i < shift * 1000 + n; i++) {
  const ps = new Rng(i + 1).shuffle([...PROFILES]).slice(0, 4);
  const m = newMatch(i * 7919 + 13, null, ps.map((p) => ({ name: p.name, profile: p.id, chassis: p.chassis })), 'normal');
  while (m.phase === 'shop' && m.round < 30) {
    for (const p of m.pilots) if (p.lives > 0) aiTurn(m, p);
    const res = m.pairs.map((pair) => {
      const b = createBattle(m, pair); const result = b.run();
      time += result.time; times.push(result.time); (perRound[m.round] ??= []).push(result.time); fc++; if (result.winner < 0) draws++;
      if (b.bots[0].dealt < 1 || b.bots[1].dealt < 1) zero++;
      const fit = b.bots.map((q) => q.parts.reduce((a, x) => a + weatherEffect(m.weather, x.def) * x.star, 0)), k = (sky[m.weather] ??= [0, 0, 0, 0]); k[0]++; k[3] += result.time;
      if (fit[0] !== fit[1] && result.winner >= 0) { k[1]++; if (result.winner === (fit[0] > fit[1] ? 0 : 1)) k[2]++; }
      ([0, 1] as const).forEach((s) => { for (const q of [...Object.values(b.bots[s].spec.mounts), b.bots[s].spec.drive]) if (q) { const u = (usage[q.id] ??= [0, 0]); u[1]++; if (result.winner === s) u[0]++; } });
      return { pair, result, maxHp: [b.bots[0].maxHp, b.bots[1].maxHp] as [number, number] };
    });
    resolveRound(m, res);
  }
  rounds += m.round;
  for (const p of m.pilots) { pilots++; kinds += new Set(Object.values(p.spec.mounts).map((q) => q?.id)).size; (place[p.profile] ??= []).push(p.place); for (const q of Object.values(p.spec.mounts)) if (q) stars[q.star]++; }
}
times.sort((a, b) => a - b);
if (what !== 'teile') console.log(`Turniere ${n}, Runden Ø ${(rounds / n).toFixed(1)}, Kampf Ø ${(time / fc).toFixed(1)}s (10%: ${times[Math.floor(fc * 0.1)].toFixed(1)}, 90%: ${times[Math.floor(fc * 0.9)].toFixed(1)}), Remis ${pct(draws, fc)}, einseitig ohne Treffer ${pct(zero, fc)}`);
console.log('Kampfzeit je Runde', Object.entries(perRound).map(([r, t]) => `${r}:${(t.reduce((a, b) => a + b, 0) / t.length).toFixed(1)}`).join(' '));
console.log('Sterne am Ende', stars.slice(1).join(' / '));
for (const [k, v] of Object.entries(place)) console.log(k.padEnd(8), 'Ø Platz', (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2), 'Siege', pct(v.filter((x) => x === 1).length, v.length));
console.log(Object.entries(usage).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).map(([k, [w, c]]) => `${PARTS[k].id}:${pct(w, c)}(${c})`).join('  '));
console.log('Wetter', Object.entries(sky).map(([w, [c, d, x, t]]) => `${w}: ${c} Kämpfe, passender Bot gewinnt ${pct(x, d)}, ${(t / c).toFixed(1)}s`).join(' | '));
console.log('verschiedene Teile am Bot am Ende', (kinds / Math.max(1, pilots)).toFixed(2));
