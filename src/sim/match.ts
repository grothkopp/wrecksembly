import { ARENAS, ARENA_BY_ID } from './arenas';
import { Battle, type BattleResult } from './battle';
import {
  CHASSIS, LEVEL_MOUNTS, MAX_LEVEL, MAX_STAR, MODS, MOD_BY_ID, PARTS, SHOP_PARTS,
  type BotSpec, type Mount, type PartInst,
} from './parts';
import { Rng, mixSeed } from './rng';
import { WEATHERS, weatherEffect, type Weather } from './weather';
import { L } from '../i18n';

export const START_LIVES = 10;
export const BENCH = 4;
export const SHOP = 4;
export const ROLL_COST = 1;
export const FREIGHT_ROUNDS = [2, 5, 8, 11];
export const UPGRADE_COST = [0, 5, 7, 9, 11];
const TIER_ODDS = [[0, 0, 0], [1, 0, 0], [0.76, 0.24, 0], [0.55, 0.37, 0.08], [0.4, 0.4, 0.2], [0.28, 0.4, 0.32]];

export const income = (round: number) => Math.min(10, 4 + round);

export type Difficulty = 'leicht' | 'normal' | 'schwer';

export interface Pilot {
  seat: number; name: string; profile: string; human: boolean;
  lives: number; nuts: number; place: number;
  spec: BotSpec;
  bench: (PartInst | null)[];
  shop: (string | null)[];
  frozen: boolean; upCost: number; freeRoll: boolean;
  rng: number;
  freight: string[] | null;
  lane: number;
  record: ('s' | 'n' | 'u')[];
  /** Umschmieden geht einmal pro Runde. */
  forged: boolean;
}

export interface Pairing { a: number; b: number; copy: boolean }
export interface FightReport { pair: Pairing; result: BattleResult; lossA: number; lossB: number }
export interface Match {
  v: number; seed: number; round: number; uid: number; difficulty: Difficulty;
  pilots: Pilot[]; pairs: Pairing[]; arena: string;
  phase: 'shop' | 'done';
  cycle: number;
  last: FightReport[];
  /** Baupläne, wie sie zuletzt im Kampf zu sehen waren. Nur diese kennen die anderen. */
  seen: BotSpec[];
  /** Bauphase abgeschlossen, Kampf steht fest. Schützt beim Neuladen vor doppelter Auszahlung. */
  locked: boolean;
  weather: Weather;
}

export type Loc = { k: 'bench'; i: number } | { k: 'mount'; m: Mount } | { k: 'drive' } | { k: 'shop'; i: number };
export type Outcome = { ok: true; merged?: PartInst; at?: Loc } | { ok: false; why: string };
const fail = (why: string): Outcome => ({ ok: false, why });
const short = (n: number) => L(`Dir fehlen ${n} Muttern.`, `You are ${n} nuts short.`);
const wrongSlot = (id: string) => (PARTS[id].kind === 'drive' ? L('Ein Fahrwerk gehört unter den Bot.', 'A drive goes under the bot.') : L('Hier passt nur ein Fahrwerk.', 'Only a drive fits here.'));

export function emptySpec(chassis: string): BotSpec {
  return { chassis, level: 1, mounts: {}, drive: null, mods: [] };
}

function newPilot(seat: number, name: string, profile: string, chassis: string, human: boolean, seed: number): Pilot {
  return {
    seat, name, profile, human, lives: START_LIVES, nuts: 0, place: 0, spec: emptySpec(chassis),
    bench: Array(BENCH).fill(null), shop: Array(SHOP).fill(null), frozen: false, upCost: UPGRADE_COST[1],
    freeRoll: false, rng: mixSeed(seed, 77, seat), freight: null, lane: 0, record: [], forged: false,
  };
}

export function newMatch(seed: number, human: { name: string; chassis: string } | null, rivals: { name: string; profile: string; chassis: string }[], difficulty: Difficulty): Match {
  const pilots: Pilot[] = [];
  if (human) pilots.push(newPilot(0, human.name, 'spieler', human.chassis, true, seed));
  for (const r of rivals) pilots.push(newPilot(pilots.length, r.name, r.profile, r.chassis, false, seed));
  const m: Match = { v: 1, seed, round: 0, uid: 1, difficulty, pilots, pairs: [], arena: 'dock', phase: 'shop', cycle: 0, last: [], seen: [], locked: false, weather: 'klar' };
  startRound(m);
  return m;
}

export const alive = (m: Match) => m.pilots.filter((p) => p.lives > 0);

function pairings(m: Match): Pairing[] {
  const s = alive(m).map((p) => p.seat);
  const c = m.cycle;
  if (s.length === 4) {
    const t = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]][c % 3];
    return t.map(([a, b]) => ({ a: s[a], b: s[b], copy: false }));
  }
  if (s.length === 3) {
    const [x, y, z] = [s[c % 3], s[(c + 1) % 3], s[(c + 2) % 3]];
    return [{ a: x, b: y, copy: false }, { a: z, b: x, copy: true }];
  }
  return s.length === 2 ? [{ a: s[0], b: s[1], copy: false }] : [];
}

/** Gegner eines Sitzes in dieser Runde. */
export function opponentOf(m: Match, seat: number): { seat: number; copy: boolean } | null {
  for (const p of m.pairs) {
    if (p.a === seat) return { seat: p.b, copy: p.copy };
    if (p.b === seat && !p.copy) return { seat: p.a, copy: false };
  }
  return null;
}

function drawPart(m: Match, p: Pilot, rng: Rng): string {
  const odds = TIER_ODDS[p.spec.level];
  const r = rng.next();
  const tier = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3;
  const own = new Set([...Object.values(p.spec.mounts), p.spec.drive, ...p.bench].filter(Boolean).map((q) => q!.id));
  // Offene Duplikathilfe, für Mensch und KI gleich.
  return rng.weighted(SHOP_PARTS.filter((d) => d.tier === tier), (d) => (own.has(d.id) ? 2.2 : 1) * (d.kind === 'drive' && p.spec.drive && p.spec.drive.id !== d.id ? 0.5 : 1)).id;
}

export function fillShop(m: Match, p: Pilot) {
  const rng = new Rng(p.rng);
  p.shop = p.shop.map(() => drawPart(m, p, rng));
  // Erste Auslage: immer mindestens eine Waffe und ein Fahrwerk.
  if (m.round === 1) {
    const weapon = rng.pick(['nagler', 'saege', 'flammer', 'laser']);
    const drive = rng.pick(['ketten', 'rallye', 'beine']);
    if (!p.shop.some((s) => ['nagler', 'saege', 'flammer', 'laser'].includes(s!))) p.shop[0] = weapon;
    if (!p.shop.some((s) => PARTS[s!].kind === 'drive')) p.shop[3] = drive;
  }
  p.rng = rng.s;
  p.frozen = false;
}

function startRound(m: Match) {
  m.round++; m.locked = false;
  m.seen = m.pilots.map((p) => structuredClone(p.spec));
  const rng = new Rng(mixSeed(m.seed, 11, m.round));
  m.arena = m.round === 1 ? ARENAS[0].id : rng.pick(ARENAS).id;
  m.pairs = pairings(m);
  // Runde eins ist klar, danach kommt in drei von vier Runden neues Wetter.
  m.weather = m.round === 1 || rng.next() < 0.25 ? 'klar' : rng.pick(WEATHERS.filter((w) => w !== m.weather));
  for (const p of alive(m)) {
    p.nuts += income(m.round) + (p.spec.mods.includes('lohn') ? 2 : 0) + (p.record.at(-1) === 'n' ? 1 : 0);
    if (m.round > 1 && p.spec.level < MAX_LEVEL) p.upCost = Math.max(1, p.upCost - 1);
    p.forged = false;
    p.freeRoll = p.spec.mods.includes('rabatt');
    if (p.frozen) {
      const r = new Rng(p.rng);
      p.shop = p.shop.map((s) => s ?? drawPart(m, p, r));
      p.rng = r.s; p.frozen = false;
    } else fillShop(m, p);
    if (FREIGHT_ROUNDS.includes(m.round)) {
      const r = new Rng(mixSeed(m.seed, 23, m.round, p.seat));
      p.freight = r.shuffle(MODS.filter((q) => !p.spec.mods.includes(q.id) && !(q.eco && m.round >= 8)).map((q) => q.id)).slice(0, 3);
    }
  }
}

// ---------- Werkstattaktionen: gelten für Mensch und KI ----------

export function getPart(p: Pilot, l: Loc): PartInst | null {
  if (l.k === 'bench') return p.bench[l.i];
  if (l.k === 'mount') return p.spec.mounts[l.m] ?? null;
  if (l.k === 'drive') return p.spec.drive;
  const id = p.shop[l.i];
  return id ? { uid: -1 - l.i, id, star: 1 } : null;
}
function setPart(p: Pilot, l: Loc, v: PartInst | null) {
  if (l.k === 'bench') p.bench[l.i] = v;
  else if (l.k === 'mount') { if (v) p.spec.mounts[l.m] = v; else delete p.spec.mounts[l.m]; }
  else if (l.k === 'drive') p.spec.drive = v;
}
export const sameLoc = (a: Loc | null, b: Loc | null) => !!a && !!b && a.k === b.k && (a as { i?: number }).i === (b as { i?: number }).i && (a as { m?: Mount }).m === (b as { m?: Mount }).m;
export const fits = (id: string, l: Loc, spec: BotSpec) =>
  l.k === 'bench' ? true : l.k === 'drive' ? PARTS[id].kind === 'drive' : l.k === 'mount' ? PARTS[id].kind !== 'drive' && LEVEL_MOUNTS[spec.level].includes(l.m) : false;
export const canMerge = (a: PartInst | null, b: PartInst | null) => !!a && !!b && a.uid !== b.uid && a.id === b.id && a.star === b.star && a.star < MAX_STAR;

export function allLocs(p: Pilot): Loc[] {
  return [{ k: 'drive' }, ...LEVEL_MOUNTS[p.spec.level].map((m): Loc => ({ k: 'mount', m })), ...p.bench.map((_, i): Loc => ({ k: 'bench', i }))];
}

/**
 * Gleiche Teile mit gleich vielen Sternen verschmelzen immer von selbst, egal ob montiert oder
 * auf der Bank. Das Ergebnis bleibt am Bot, wenn eines der beiden dort saß.
 */
export function autoMerge(p: Pilot): { part: PartInst; at: Loc } | null {
  let last: { part: PartInst; at: Loc } | null = null;
  for (;;) {
    const locs = allLocs(p); let hit = false;
    for (let i = 0; i < locs.length && !hit; i++) for (let j = i + 1; j < locs.length; j++) {
      const a = getPart(p, locs[i]), b = getPart(p, locs[j]);
      if (!canMerge(a, b)) continue;
      setPart(p, locs[j], null); a!.star++; last = { part: a!, at: locs[i] }; hit = true; break;
    }
    if (!hit) return last;
  }
}
const settled = (p: Pilot, at: Loc): Outcome => { const g = autoMerge(p); return g ? { ok: true, merged: g.part, at: g.at } : { ok: true, at }; };

/** Wohin ein Kauf ohne Zielangabe geht. */
export function autoTarget(p: Pilot, id: string): Loc | null {
  const probe: PartInst = { uid: -99, id, star: 1 };
  const locs = allLocs(p);
  const merge = locs.find((l) => canMerge(getPart(p, l), probe));
  if (merge) return merge;
  if (PARTS[id].kind === 'drive') { if (!p.spec.drive) return { k: 'drive' }; }
  else {
    const free = locs.filter((l) => l.k === 'mount' && !getPart(p, l)) as { k: 'mount'; m: Mount }[];
    if (free.length) return free.sort((a, b) => mountPref(id, b.m) - mountPref(id, a.m))[0];
  }
  const b = p.bench.findIndex((x) => !x);
  return b >= 0 ? { k: 'bench', i: b } : null;
}

export function buy(m: Match, p: Pilot, i: number, to?: Loc): Outcome {
  const id = p.shop[i];
  if (!id) return fail(L('Dieser Platz ist leer.', 'This spot is empty.'));
  const cost = PARTS[id].cost;
  if (p.nuts < cost) return fail(short(cost - p.nuts));
  const target = to ?? autoTarget(p, id);
  if (!target) return fail(L('Bank voll. Verkaufe oder montiere erst etwas.', 'Bench full. Sell or mount something first.'));
  if (!fits(id, target, p.spec)) return fail(wrongSlot(id));
  const inst: PartInst = { uid: m.uid++, id, star: 1 };
  const cur = getPart(p, target);
  // Passendes Gegenstück irgendwo: direkt verschmelzen, auch wenn alles belegt ist.
  const twin = allLocs(p).find((l) => canMerge(getPart(p, l), inst));
  if (twin) {
    const t = getPart(p, twin)!; t.star++; p.nuts -= cost; p.shop[i] = null;
    const g = autoMerge(p), part = g?.part ?? t, at = g?.at ?? twin;
    // Auf den Bot gezogen, das Gegenstück lag aber auf der Bank: Ergebnis kommt an den gewünschten Platz.
    if (to && to.k !== 'bench' && at.k === 'bench') { move(p, at, to); return { ok: true, merged: part, at: to }; }
    return { ok: true, merged: part, at };
  }
  if (cur) {
    const b = p.bench.findIndex((x) => !x);
    if (b < 0) return fail(L('Bank voll, das alte Teil hat keinen Platz.', 'Bench full, no room for the old part.'));
    p.bench[b] = cur;
  }
  setPart(p, target, inst); p.nuts -= cost; p.shop[i] = null;
  return { ok: true, at: target };
}

export function move(p: Pilot, from: Loc, to: Loc): Outcome {
  const a = getPart(p, from);
  if (!a || from.k === 'shop' || to.k === 'shop') return fail(L('Hier ist nichts.', 'Nothing here.'));
  if (sameLoc(from, to)) return { ok: true };
  if (!fits(a.id, to, p.spec)) return fail(wrongSlot(a.id));
  const b = getPart(p, to);
  if (canMerge(a, b)) {
    setPart(p, from, null); b!.star++;
    const g = autoMerge(p); return { ok: true, merged: g?.part ?? b!, at: g?.at ?? to };
  }
  if (b && !fits(b.id, from, p.spec)) return fail(L('Tausch geht hier nicht.', 'Cannot swap here.'));
  setPart(p, to, a); setPart(p, from, b);
  return settled(p, to);
}

export const sellValue = (q: PartInst) => Math.max(1, Math.floor(PARTS[q.id].cost * 2 ** (q.star - 1) * 0.6));
export function sell(p: Pilot, l: Loc): Outcome {
  const q = getPart(p, l);
  if (!q || l.k === 'shop') return fail(L('Hier ist nichts.', 'Nothing here.'));
  p.nuts += sellValue(q); setPart(p, l, null);
  return { ok: true };
}
export function roll(m: Match, p: Pilot): Outcome {
  if (!p.freeRoll && p.nuts < ROLL_COST) return fail(L('Keine Mutter mehr für neue Ware.', 'No nuts left for new stock.'));
  if (p.freeRoll) p.freeRoll = false; else p.nuts -= ROLL_COST;
  fillShop(m, p);
  return { ok: true };
}
export function upgrade(p: Pilot): Outcome {
  if (p.spec.level >= MAX_LEVEL) return fail(L('Der Rahmen ist voll ausgebaut.', 'The frame is fully built.'));
  if (p.nuts < p.upCost) return fail(short(p.upCost - p.nuts));
  p.nuts -= p.upCost; p.spec.level++; p.upCost = UPGRADE_COST[p.spec.level] ?? 0;
  return { ok: true };
}
export function takeFreight(m: Match, p: Pilot, id: string): Outcome {
  if (!p.freight?.includes(id)) return fail(L('Diese Fracht gibt es nicht.', 'No such cargo.'));
  p.freight = null; p.spec.mods.push(id);
  if (id === 'lohn') p.nuts += 2;
  if (id === 'rabatt') p.freeRoll = true;
  if (id === 'fund') {
    const r = new Rng(mixSeed(m.seed, 31, m.round, p.seat));
    for (const d of r.shuffle(SHOP_PARTS.filter((q) => q.tier <= 2 && q.kind !== 'drive')).slice(0, 2)) {
      const b = p.bench.findIndex((x) => !x);
      if (b >= 0) p.bench[b] = { uid: m.uid++, id: d.id, star: 2 }; else p.nuts += 2;
    }
    autoMerge(p);
  }
  return { ok: true };
}

/**
 * Preis fürs Umschmieden: eine Mutter je Stern, bei einem wertvolleren Teil dazu der Aufpreis.
 * Damit bringt umschmieden und verkaufen nie Gewinn.
 */
export const forgeCost = (q: PartInst, to: string) => q.star + Math.max(0, sellValue({ ...q, id: to }) - sellValue(q));
/**
 * Umschmieden: ein Teil gegen ein anderes mit gleich vielen Sternen tauschen. Drei Vorschläge,
 * fest pro Runde und Teil. Der erste passt nach Möglichkeit zum Wetter. Nie dabei ist ein Teil, das
 * sofort verschmelzen würde: Sonst gäbe es für zwei, drei Muttern einen ganzen Stern geschenkt.
 */
export function forgeOffers(m: Match, p: Pilot, l: Loc): string[] {
  const q = getPart(p, l); if (!q || l.k === 'shop') return [];
  const def = PARTS[q.id], r = new Rng(mixSeed(m.seed, 53, m.round, p.seat, q.uid, q.star));
  const own = new Set(allLocs(p).map((x) => getPart(p, x)).filter((x) => x && x.star === q.star).map((x) => x!.id));
  const pool = r.shuffle([...SHOP_PARTS]).filter((d) => !own.has(d.id) && (d.kind === 'drive') === (def.kind === 'drive') && d.tier <= Math.min(3, def.tier + 1));
  const lead = pool.find((d) => weatherEffect(m.weather, d) > 0);
  return [...(lead ? [lead] : []), ...pool.filter((d) => d !== lead)].slice(0, 3).map((d) => d.id);
}
export function forge(m: Match, p: Pilot, l: Loc, id: string): Outcome {
  const q = getPart(p, l);
  if (!q || !forgeOffers(m, p, l).includes(id)) return fail(L('Das gibt die Esse nicht her.', 'The forge cannot make that.'));
  if (p.forged) return fail(L('Die Esse ist kalt. Nächste Runde wieder.', 'The forge is cold. Try again next round.'));
  if (p.nuts < forgeCost(q, id)) return fail(short(forgeCost(q, id) - p.nuts));
  p.nuts -= forgeCost(q, id); p.forged = true;
  setPart(p, l, { uid: m.uid++, id, star: q.star });
  return settled(p, l);
}

// ---------- Runde auswerten ----------

export function lifeLoss(res: BattleResult, loser: 0 | 1, maxHp: number, round: number): number {
  const hp = Math.round(res.hpFrac[1 - loser] * maxHp);
  const base = 3 * hp <= maxHp ? 1 : 3 * hp <= 2 * maxHp ? 2 : 3;
  return base + (round >= 7 ? 1 : 0);
}
export const battleSeed = (m: Match, pair: Pairing) => mixSeed(m.seed, 5, m.round, pair.a, pair.b);

export function createBattle(m: Match, pair: Pairing, flip = false): Battle {
  const A = m.pilots[flip ? pair.b : pair.a], B = m.pilots[flip ? pair.a : pair.b];
  return new Battle(structuredClone(A.spec), structuredClone(B.spec), ARENA_BY_ID[m.arena], battleSeed(m, pair), [A.lane, B.lane], { weather: m.weather });
}

/** Übernimmt alle Ergebnisse gleichzeitig, wie in docs/Turnier.md festgelegt. */
export function resolveRound(m: Match, results: { pair: Pairing; result: BattleResult; maxHp: [number, number] }[]): FightReport[] {
  if (m.phase === 'done') return m.last;
  const loss = new Map<number, number>();
  const reports: FightReport[] = [];
  const before = alive(m).length;
  for (const { pair, result, maxHp } of results) {
    let la = 0, lb = 0;
    if (result.winner === -1) { la = 1; lb = 1; }
    else if (result.winner === 0) lb = lifeLoss(result, 1, maxHp[0], m.round);
    else la = lifeLoss(result, 0, maxHp[1], m.round);
    if (pair.copy) lb = 0;
    loss.set(pair.a, (loss.get(pair.a) ?? 0) + la);
    loss.set(pair.b, (loss.get(pair.b) ?? 0) + lb);
    m.pilots[pair.a].record.push(result.winner === -1 ? 'u' : result.winner === 0 ? 's' : 'n');
    if (!pair.copy) m.pilots[pair.b].record.push(result.winner === -1 ? 'u' : result.winner === 1 ? 's' : 'n');
    reports.push({ pair, result, lossA: la, lossB: lb });
  }
  for (const [seat, l] of loss) m.pilots[seat].lives = Math.max(0, m.pilots[seat].lives - l);
  const left = alive(m);
  for (const p of m.pilots) if (p.lives <= 0 && !p.place) p.place = left.length + 1;
  if (left.length === 1) left[0].place = 1;
  if (left.length <= 1) m.phase = 'done';
  m.cycle = left.length === before ? m.cycle + 1 : 0;
  m.last = reports;
  if (m.phase !== 'done') startRound(m);
  return reports;
}

/** Wie gern ein Teil an einem Platz sitzt. Grundlage für Kaufvorschlag und KI. */
export function mountPref(id: string, m: Mount): number {
  const k = PARTS[id].kind;
  const t: Record<string, Partial<Record<Mount, number>>> = {
    saw: { front: 4, left: 2, right: 2, rear: 1, roof: 1.4 }, hammer: { front: 4, left: 2, right: 2, rear: 1.5, roof: 1 },
    flame: { front: 3, left: 2, right: 2, rear: 2.2, roof: 3 }, plate: { front: 4, left: 2, right: 2, rear: 2, roof: 0 },
    spikes: { front: 4, left: 2.5, right: 2.5, rear: 2, roof: 0 },
    gun: { roof: 3, front: 3, left: 2.6, right: 2.6, rear: 1.6 }, laser: { roof: 3, front: 2.8, left: 2.4, right: 2.4, rear: 2 },
    rail: { roof: 4, front: 2.6, left: 1.8, right: 1.8, rear: 1.5 }, tesla: { roof: 3.4, front: 2.8, left: 2.6, right: 2.6, rear: 2 },
    mortar: { roof: 3.2, front: 2.4, left: 2, right: 2, rear: 2 }, rocket: { roof: 1.6, front: 1.6, left: 2.4, right: 2.4, rear: 3 },
    frost: { roof: 3, front: 3, left: 2.2, right: 2.2, rear: 2 }, harpoon: { roof: 2, front: 3.4, left: 2, right: 2, rear: 1 },
    net: { roof: 2.4, front: 3, left: 2, right: 2, rear: 2.6 }, mine: { roof: 1.4, front: 0.6, left: 1.6, right: 1.6, rear: 4 },
    nitro: { rear: 4, roof: 2.4, left: 1, right: 1, front: 0.8 }, spring: { front: 3, roof: 1.6, left: 2, right: 2, rear: 2.4 },
    shield: { roof: 1.5, front: 1, left: 2.2, right: 2.2, rear: 2.8 }, crane: { roof: 1.6, front: 0.5, left: 2, right: 2, rear: 3.2 },
    trafo: { roof: 1.2, front: 0.6, left: 2.2, right: 2.2, rear: 3 },
  };
  return t[k]?.[m] ?? (m === 'roof2' ? (t[k]?.roof ?? 1) * 0.95 : 1);
}

export { MOD_BY_ID, CHASSIS };
