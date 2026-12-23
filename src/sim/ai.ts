import { ARENA_BY_ID } from './arenas';
import { Battle } from './battle';
import {
  allLocs, autoMerge, buy, fits, forge, forgeCost, forgeOffers, getPart, mountPref, opponentOf, ROLL_COST, roll, sell, takeFreight, upgrade,
  type Match, type Pilot,
} from './match';
import { LEVEL_MOUNTS, PARTS, STAR_MULT, familyCounts, type Mount, type PartInst } from './parts';
import { Rng, mixSeed } from './rng';
import { weatherEffect } from './weather';

export interface Profile {
  id: string; name: string; chassis: string; paint: [number, number]; number: string;
  style: string; likes: Record<string, number>; drives: string[]; mods: string[];
  /** Funksprüche. */
  hello: string[]; win: string[]; lose: string[];
}

export const PROFILES: Profile[] = [
  {
    id: 'rost', name: 'Rost', chassis: 'klotz', paint: [0xb5372a, 0x5b1d18], number: '88', style: 'Sucht Kontakt',
    likes: { saege: 3, hammer: 2.2, harpune: 1.8, netz: 1.4, nitro: 1.2, platte: 1.8, kugelfisch: 1.7 }, drives: ['ketten', 'beine'], mods: ['klette', 'rammbock', 'schwung', 'lenz'],
    hello: ['Ich hab extra nachgeschliffen.', 'Komm ruhig näher.', 'Mein Blatt hat 24 Zähne. Du keinen.'], win: ['Späne fegst du selber weg.', 'Passt jetzt in den Kofferraum.'], lose: ['Blatt war stumpf. Zählt nicht.', 'Das war mein gutes Getriebe!'],
  },
  {
    id: 'funke', name: 'Funke', chassis: 'boje', paint: [0x2f6fd0, 0x173763], number: '230', style: 'Hält Distanz',
    likes: { laser: 3, rail: 3, spule: 2, trafo: 2, schild: 1.6, raketen: 1.2 }, drives: ['kissen', 'rallye'], mods: ['fernrohr', 'zwilling', 'zorn'],
    hello: ['Bitte Abstand halten. Ich tu es auch.', 'Gummistiefel an? Wird empfohlen.', 'Ich seh dich von hier ganz gut.'], win: ['Sicherung rausgeflogen, was?', 'Sauber geerdet.'], lose: ['Wackelkontakt. Eindeutig.', 'Wer hat hier Wasser verschüttet?'],
  },
  {
    id: 'krabbe', name: 'Krabbe', chassis: 'kutter', paint: [0xe07b39, 0x7a3514], number: 'SK 4', style: 'Weicht aus',
    likes: { moerser: 2.4, minen: 2, frost: 1.8, netz: 1.6, harpune: 1.4, raketen: 1.5 }, drives: ['beine'], mods: ['breitseite', 'schwung', 'ersatz'],
    hello: ['Seitwärts ist auch vorwärts.', 'Heute frisch: du.', 'Ebbe kommt. Du gehst.'], win: ['Ab in die Kiste mit Eis.', 'Zu klein, aber ich behalt dich.'], lose: ['Netz gerissen. Passiert.', 'Ich geh eh lieber baden.'],
  },
  {
    id: 'amboss', name: 'Amboss', chassis: 'klotz', paint: [0x6d7780, 0x2d3439], number: '40t', style: 'Hält die Linie',
    likes: { platte: 2.6, kugelfisch: 2.4, kran: 2.2, nagler: 1.4, schild: 1.6, hammer: 1.6, moerser: 1.4 }, drives: ['ketten'], mods: ['schraeg', 'ballast', 'lenz', 'ersatz'],
    hello: ['Ich steh hier. Du auch gleich.', 'Bring Zeit mit.', 'Vierzig Tonnen. Leer.'], win: ['Ich hab kaum was gemerkt.', 'War das schon alles?'], lose: ['Hm. Doch was gemerkt.', 'Dann eben fünfzig Tonnen.'],
  },
  {
    id: 'reif', name: 'Reif', chassis: 'boje', paint: [0x9fd6dd, 0x3c6f7c], number: '-18', style: 'Bremst alles aus',
    likes: { frost: 3, netz: 2, nagler: 1.6, laser: 1.5, feder: 1.4, minen: 1.4, spule: 1.4 }, drives: ['beine', 'kissen'], mods: ['klette', 'kurz', 'fernrohr'],
    hello: ['Zieh dir was an.', 'Bei mir hält alles länger.', 'Keine Eile. Wirklich keine.'], win: ['Schockgefrostet.', 'Haltbar bis nächsten Sommer.'], lose: ['Kühlkette unterbrochen.', 'Mir wird warm. Eklig.'],
  },
  {
    id: 'niete', name: 'Niete', chassis: 'keil', paint: [0x7a4fa3, 0x36204d], number: '0', style: 'Sammelt Paare',
    likes: { nagler: 1.4, flammer: 1.8, raketen: 1.6, nitro: 1.4, saege: 1.3, laser: 1.3 }, drives: ['rallye', 'ketten', 'beine'], mods: ['zwilling', 'zorn', 'kurz'],
    hello: ['Zwei sind besser als eins.', 'Hast du das doppelt?', 'Ich hab heute einen Lauf.'], win: ['Ha! Und das war nur Restposten.', 'Glück? Nein. Doch. Egal.'], lose: ['Ich tausch dich gegen zwei Nagler.', 'Nächstes Mal mit mehr davon.'],
  },
];
export const PROFILE_BY_ID = Object.fromEntries(PROFILES.map((p) => [p.id, p]));

const strength = (prof: Profile, q: PartInst) => {
  const d = PARTS[q.id];
  const like = d.kind === 'drive' ? (prof.drives.includes(q.id) ? 2 : 1) : (prof.likes[q.id] ?? 0.8);
  return STAR_MULT[q.star] * (0.7 + d.tier * 0.35) * (0.55 + like * 0.3);
};
const WEAPONS = new Set(['gun', 'saw', 'laser', 'flame', 'mortar', 'tesla', 'hammer', 'frost', 'harpoon', 'rocket', 'rail']);

/** Kompletter Werkstattzug eines KI-Piloten. Nutzt nur öffentliche Daten und dieselben Aktionen wie der Mensch. */
export function aiTurn(m: Match, p: Pilot) {
  const prof = PROFILE_BY_ID[p.profile] ?? PROFILES[0];
  const rng = new Rng(mixSeed(m.seed, 41, m.round, p.seat));
  const hard = m.difficulty === 'schwer', easy = m.difficulty === 'leicht';
  if (p.freight) {
    const liked = p.freight.find((f) => prof.mods.includes(f));
    takeFreight(m, p, liked ?? rng.pick(p.freight));
  }
  const wantLevel = [1, 1, 2, 2, 3, 3, 4, 4, 5][Math.min(8, m.round)] - (easy && m.round > 3 ? 1 : 0);
  let rolls = 0;
  for (let step = 0; step < 24; step++) {
    if (p.spec.level < 5 && p.nuts >= p.upCost && (p.spec.level < wantLevel || (p.upCost <= 2 && p.nuts >= p.upCost + 2))) { upgrade(p); arrange(p, prof); continue; }
    let best = -1, bs = 0;
    const saving = p.spec.level < wantLevel && p.nuts + 2 < p.upCost + 2;
    for (let i = 0; i < p.shop.length; i++) {
      const id = p.shop[i];
      if (!id || PARTS[id].cost > p.nuts) continue;
      const s = buyScore(p, prof, id) + rng.next() * (easy ? 1.4 : hard ? 0.15 : 0.5);
      if (s > bs) { bs = s; best = i; }
    }
    if (best >= 0 && bs > (saving ? 2.6 : 1.35)) {
      if (p.bench.every(Boolean)) dropWorst(p, prof);
      if (!buy(m, p, best).ok) break;
      arrange(p, prof);
      continue;
    }
    if ((p.freeRoll || p.nuts >= ROLL_COST + 2) && rolls < (easy ? 1 : 5) && !saving) { rolls++; roll(m, p); continue; }
    break;
  }
  // Ungeliebtes mit vielen Sternen umschmieden, das Wetter zählt mit.
  if (!easy) {
    const worth = (q: PartInst) => strength(prof, q) * (1 + 0.3 * weatherEffect(m.weather, PARTS[q.id]));
    for (const l of allLocs(p)) {
      const q = getPart(p, l); if (!q || q.star < 2 || p.forged) continue;
      const best = forgeOffers(m, p, l).filter((id) => p.nuts >= forgeCost(q, id)).map((id) => ({ ...q, id })).sort((a, b) => worth(b) - worth(a))[0];
      if (best && worth(best) > worth(q) * 1.45) forge(m, p, l, best.id);
    }
  }
  arrange(p, prof);
  if (!easy) probe(m, p, rng, hard ? 7 : 3);
  p.lane = rng.int(3) - 1;
}

function buyScore(p: Pilot, prof: Profile, id: string): number {
  const d = PARTS[id];
  const all = [...Object.values(p.spec.mounts), p.spec.drive, ...p.bench].filter(Boolean) as PartInst[];
  const pair = all.some((q) => q.id === id && q.star === 1);
  const kin = all.some((q) => q.id === id && q.star > 1);
  const like = d.kind === 'drive' ? (prof.drives.includes(id) ? 1.5 : 0.4) : (prof.likes[id] ?? 0.7);
  let s = like * 0.8 + d.tier * 0.25;
  if (pair) s += 1.6; if (kin) s += 1.1;
  if (d.kind === 'drive') { if (!p.spec.drive) s += 1; else if (!pair && !kin) s -= 1.6; }
  else {
    const free = LEVEL_MOUNTS[p.spec.level].filter((x) => !p.spec.mounts[x]).length;
    if (free) s += 1.1;
    const armed = Object.values(p.spec.mounts).filter((q) => q && WEAPONS.has(PARTS[q.id].kind)).length;
    if (WEAPONS.has(d.kind) && armed < Math.ceil(p.spec.level / 2) + 1) s += 0.7;
    if (!WEAPONS.has(d.kind) && armed === 0) s -= 1;
  }
  const c = d.fam ? familyCounts(p.spec)[d.fam] : 0;
  if (c === 1 || c === 3) s += 0.45;
  return s;
}

function dropWorst(p: Pilot, prof: Profile) {
  let w = -1, ws = 1e9;
  p.bench.forEach((q, i) => { if (q) { const s = strength(prof, q) + (Object.values(p.spec.mounts).some((o) => o?.id === q.id) ? 0.8 : 0); if (s < ws) { ws = s; w = i; } } });
  if (w >= 0) sell(p, { k: 'bench', i: w });
}

/** Verteilt die stärksten Teile auf die Plätze, der Rest bleibt auf der Bank. */
function arrange(p: Pilot, prof: Profile) {
  autoMerge(p);
  const pool = [...Object.values(p.spec.mounts), p.spec.drive, ...p.bench].filter(Boolean) as PartInst[];
  const drives = pool.filter((q) => PARTS[q.id].kind === 'drive').sort((a, b) => strength(prof, b) - strength(prof, a));
  const slots = LEVEL_MOUNTS[p.spec.level];
  const rest = pool.filter((q) => PARTS[q.id].kind !== 'drive').sort((a, b) => strength(prof, b) - strength(prof, a));
  const use: PartInst[] = [];
  // Mindestens die Hälfte Waffen, sonst gewinnt man nichts.
  const need = Math.ceil(slots.length / 2);
  use.push(...rest.filter((q) => WEAPONS.has(PARTS[q.id].kind)).slice(0, need));
  for (const q of rest) if (use.length < slots.length && !use.includes(q)) use.push(q);
  p.spec.mounts = {};
  const open = new Set<Mount>(slots);
  const pairs = use.flatMap((q) => slots.map((s) => ({ q, s, v: mountPref(q.id, s) * (1 + STAR_MULT[q.star] * 0.1) }))).sort((a, b) => b.v - a.v);
  const done = new Set<PartInst>();
  for (const { q, s } of pairs) if (!done.has(q) && open.has(s)) { p.spec.mounts[s] = q; done.add(q); open.delete(s); }
  p.spec.drive = drives[0] ?? null;
  const left = [...rest.filter((q) => !done.has(q)), ...drives.slice(1)];
  p.bench = p.bench.map((_, i) => left[i] ?? null);
  for (const q of left.slice(p.bench.length)) p.nuts += Math.max(1, PARTS[q.id].cost - 1);
}

/** Probiert Tauschvarianten im Probeduell gegen den zuletzt sichtbaren Gegner. */
function probe(m: Match, p: Pilot, rng: Rng, tries: number) {
  const o = opponentOf(m, p.seat);
  const slots = LEVEL_MOUNTS[p.spec.level].filter((s) => p.spec.mounts[s]);
  if (!o || slots.length < 2) return;
  const foe = m.seen[o.seat];
  const rate = () => {
    const b = new Battle(structuredClone(p.spec), structuredClone(foe), ARENA_BY_ID[m.arena], 1234, [0, 0], { weather: m.weather });
    const r = b.run();
    return r.hpFrac[0] - r.hpFrac[1];
  };
  let best = rate();
  for (let i = 0; i < tries && best < 0.7; i++) {
    const a = rng.pick(slots), b = rng.pick(LEVEL_MOUNTS[p.spec.level]);
    if (a === b) continue;
    const pa = getPart(p, { k: 'mount', m: a }), pb = getPart(p, { k: 'mount', m: b });
    if (!pa || !fits(pa.id, { k: 'mount', m: b }, p.spec)) continue;
    const set = (s: Mount, v: PartInst | null) => { if (v) p.spec.mounts[s] = v; else delete p.spec.mounts[s]; };
    set(b, pa); set(a, pb);
    const v = rate();
    if (v > best) best = v; else { set(a, pa); set(b, pb); }
  }
}
