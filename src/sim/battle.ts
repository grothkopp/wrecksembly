import {
  CHASSIS, LEVEL_MOUNTS, MOUNT_ANGLE, PARTS, POWER_MULT, STAR_MULT, familyCounts, familyTier, isRoof,
  type BotSpec, type DriveStats, type Mount, type PartDef,
} from './parts';
import { Rng } from './rng';
import { FOG_RANGE, damageMul, driveIn, type Weather } from './weather';
import { L } from '../i18n';

/**
 * Deterministische Kampfsimulation, 30 Schritte pro Sekunde, ohne jede Darstellung.
 * Koordinaten in Feldern: x nach rechts, y nach unten (zur Kamera). Winkel 0 zeigt nach +x,
 * positive Winkel drehen nach rechts. Seite 0 startet unten, Seite 1 oben.
 */
export const DT = 1 / 30;
export const HALF_W = 4.5;
export const HALF_H = 7.5;
export const TIDE_START = 15;
export const TIDE_STEP = 3;
export const MAX_RINGS = 3;
export const TIME_LIMIT = 32;

export type SideName = 'front' | 'right' | 'rear' | 'left';

export interface PartState {
  mount: Mount; def: PartDef; star: number;
  hp: number; maxHp: number; broken: boolean;
  /** Waffen reißen nie ab. Bei 0 TP sind sie beschädigt: halbes Tempo, kein Schutz mehr. */
  worn: boolean;
  /** Restzeit bis zur nächsten Aktion. */
  cd: number;
  /** Blickrichtung relativ zum Bot. */
  aim: number;
  dmgMul: number; rangeMul: number;
  /** Halbe Winkel: core volle Wirkung, arc äußerste Grenze. */
  arc: number; core: number;
  /** Vorberechnet für die Fahrplanung. */
  base: number; dps: number; roof: boolean; reach: number; plan: 0 | 1 | 2 | 3 | 4;
  dealt: number; blocked: number; uses: number;
  repair: number; burst: number;
}

export interface BotState {
  side: 0 | 1; spec: BotSpec;
  x: number; y: number; a: number;
  /** Eigene Fahrt und fremder Schub, getrennt. */
  vx: number; vy: number; ex: number; ey: number;
  r: number; hp: number; maxHp: number;
  drive: DriveStats; driveId: string; speedMul: number; turnMul: number; push: number;
  parts: PartState[];
  net: number; slow: number; slowAmt: number; burn: number; burnDps: number; stun: number;
  shield: number; shieldMax: number; dash: number;
  fam: { werft: number; raffinerie: number; umspannwerk: number; fischerei: number };
  mods: Set<string>;
  hits: number; spareUsed: boolean; dodgeCd: number;
  wantD: number; wantPhi: number; replan: number;
  /** Rhythmus im Nahkampf: normal kämpfen, lösen und neu aufstellen, mit Anlauf angreifen. */
  phase: 'fight' | 'break' | 'charge'; phaseT: number;
  /** Zeit am Gegner seit dem letzten Angriff und ab wann sich der Bot löst. */
  contact: number; patience: number;
  /** Ziel beim Lösen und die Richtung vom Gegner aus, in der es begann. */
  goX: number; goY: number; from: number;
  /** Nahkämpfer ohne Kontakt: Stehenbleiben ist verboten. */
  hunt: boolean;
  /** Wie lange die Waffe schon am Gegner vorbeizeigt, obwohl er nah ist. */
  askew: number;
  /** Restzeit, in der die Nahkampfwaffe nach einem Anlauf härter trifft. */
  bite: number;
  ctl: { t: number; s: number; mx: number; my: number };
  wet: boolean; dead: boolean;
  dealt: number; ramCd: number; stuck: number;
}

export interface Projectile {
  id: number; kind: 'gun' | 'frost' | 'harpoon' | 'rocket' | 'net' | 'shell';
  side: 0 | 1; x: number; y: number; vx: number; vy: number; life: number;
  dmg: number; power: number; mount: Mount; star: number;
  /** Mörser: Ziel und Flugzeit. */
  tx: number; ty: number; t: number; t0: number; radius: number;
}
export interface Mine { id: number; side: 0 | 1; x: number; y: number; arm: number; dmg: number; r: number; mount: Mount; life: number }
export interface Crate { id: number; x: number; y: number; s: number; hp: number; maxHp: number; kind: 'crate' | 'barrel' | 'container' }

export type Ev =
  | { t: 'shot'; side: 0 | 1; mount: Mount; kind: string; star: number; a: number }
  | { t: 'beam'; side: 0 | 1; mount: Mount; kind: 'laser' | 'rail' | 'tesla'; star: number; x1: number; y1: number; x2: number; y2: number }
  | { t: 'hit'; side: 0 | 1; x: number; y: number; dmg: number; part: Mount | null; kind: string; blocked?: boolean }
  | { t: 'break'; side: 0 | 1; mount: Mount; id: string; a: number }
  | { t: 'worn'; side: 0 | 1; mount: Mount; id: string }
  | { t: 'reattach'; side: 0 | 1; mount: Mount }
  | { t: 'boom'; x: number; y: number; r: number; kind: 'shell' | 'rocket' | 'mine' | 'barrel' }
  | { t: 'status'; side: 0 | 1; kind: 'net' | 'slow' | 'stun' | 'shieldUp' | 'shieldDown' | 'dodge' | 'nitro' | 'spring' | 'heal' | 'retreat' | 'charge'; dur: number }
  | { t: 'crate'; id: number; x: number; y: number; kind: Crate['kind'] }
  | { t: 'mine'; id: number }
  | { t: 'ram'; x: number; y: number; force: number }
  | { t: 'tide'; ring: number }
  | { t: 'dead'; side: 0 | 1 };

export interface ArenaDef { id: string; name: string; crates: Omit<Crate, 'id' | 'maxHp'>[] }
export interface BattleResult { winner: 0 | 1 | -1; hpFrac: [number, number]; time: number }

const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const rad = (d: number) => (d * Math.PI) / 180;

export const botRadius = (level: number) => 0.66 + level * 0.05;

/** Position eines Montageplatzes relativ zum Bot (vorwärts, rechts). */
export function mountOffset(m: Mount, r: number): [number, number] {
  switch (m) {
    case 'front': return [r * 0.95, 0];
    case 'rear': return [-r * 0.95, 0];
    case 'left': return [0, -r * 0.9];
    case 'right': return [0, r * 0.9];
    case 'roof': return [r * 0.12, 0];
    case 'roof2': return [-r * 0.55, 0];
  }
}

export function effectiveParts(spec: BotSpec): { mount: Mount; id: string; star: number }[] {
  const out: { mount: Mount; id: string; star: number }[] = [];
  for (const m of LEVEL_MOUNTS[spec.level]) {
    const p = spec.mounts[m];
    if (p) out.push({ mount: m, id: p.id, star: p.star });
    else if (m === 'roof') out.push({ mount: m, id: 'basiskanone', star: 1 });
  }
  return out;
}

export function maxHull(spec: BotSpec): number {
  const ch = CHASSIS[spec.chassis];
  let hp = ch.hp + (spec.level - 1) * 28;
  for (const p of Object.values(spec.mounts)) if (p) hp += 11 * STAR_MULT[p.star];
  if (spec.drive) hp += 16 * STAR_MULT[spec.drive.star];
  if (spec.mods.includes('ballast')) hp *= 1.35;
  return Math.round(hp);
}

/** Ladetempo einer beschädigten Waffe. */
export const WORN_RATE = 0.5;
/** Diese Teile schauen immer von ihrer Montageseite weg und drehen sich nicht zum Gegner. */
const FIXED = new Set(['plate', 'spikes', 'shield', 'crane', 'trafo', 'nitro', 'mine', 'spring']);
/** Diese Waffen sitzen auf einem Drehkranz und reichen auch über ihre eigene Seite hinaus. */
export const SWIVEL = new Set(['gun', 'laser', 'frost', 'harpoon', 'net', 'flame', 'rail', 'mortar', 'tesla']);
/** So weit schwenken sie nach jeder Seite: links und rechts montiert reicht das bis knapp über geradeaus. */
const SWING = 115;
/** Ladetempo außerhalb des Kernbereichs. */
export const TURNED_RATE = 0.75;
/** Wirkbereich eines Teils an seinem Platz, als halbe Winkel: core volle Wirkung, arc äußerste Grenze. */
export function partArc(id: string, mount: Mount, chassis = 'keil'): { core: number; arc: number } {
  const def = PARTS[id], k = def.kind, extra = chassis === 'boje' && !isRoof(mount) ? rad(20) : 0;
  if (k === 'plate') return { core: rad(45), arc: rad(45) };
  if (isRoof(mount)) return { core: Math.PI, arc: Math.PI };
  // Seitlich liegt das Sägeblatt flach und schneidet die ganze Flanke entlang.
  const own = k === 'saw' && (mount === 'left' || mount === 'right') ? 100 : (def.arc ?? 180);
  const core = Math.min(Math.PI, rad(own) + extra);
  return { core, arc: SWIVEL.has(k) ? Math.min(Math.PI, Math.max(core, rad(SWING) + extra)) : core };
}
/** Seiten, die ein Teil an diesem Platz abdeckt. */
export function reaches(id: string, mount: Mount, chassis = 'keil'): Mount[] {
  const { arc } = partArc(id, mount, chassis);
  return (['front', 'left', 'right', 'rear'] as Mount[]).filter((m) => Math.abs(wrap(MOUNT_ANGLE[m] - MOUNT_ANGLE[mount])) <= arc);
}
const WEAPON_KINDS = new Set(['gun', 'saw', 'laser', 'flame', 'mortar', 'tesla', 'hammer', 'frost', 'harpoon', 'rocket', 'rail', 'spikes']);

function makeBot(spec: BotSpec, side: 0 | 1, lane: number, weather: Weather = 'klar'): BotState {
  const ch = CHASSIS[spec.chassis];
  const driveId = spec.drive?.id ?? 'raeder';
  const ds = driveIn(weather, PARTS[driveId].drive!);
  const star = spec.drive?.star ?? 1;
  const counts = familyCounts(spec);
  const fam = {
    werft: familyTier(counts.werft), raffinerie: familyTier(counts.raffinerie),
    umspannwerk: familyTier(counts.umspannwerk), fischerei: familyTier(counts.fischerei),
  };
  const mods = new Set(spec.mods);
  const eff = effectiveParts(spec);
  const hpMul = [1, 1.4, 2][fam.werft];
  const parts = eff.map((p): PartState => {
    const def = PARTS[p.id];
    let dmgMul = STAR_MULT[p.star] * damageMul(weather, def.kind);
    const sideMount = p.mount === 'left' || p.mount === 'right';
    if (sideMount && ch.id === 'kutter') dmgMul *= 1.25;
    if (sideMount && mods.has('breitseite')) dmgMul *= 1.35;
    if (p.mount === 'rear' && mods.has('rueck')) dmgMul *= 1.6;
    if (isRoof(p.mount) && (def.kind === 'saw' || def.kind === 'hammer')) dmgMul *= 0.6;
    const maxHp = def.hp * STAR_MULT[p.star] * hpMul;
    const range = def.range ?? 1, scope = mods.has('fernrohr') && range > 2 ? 1.3 : 1;
    const rangeMul = weather === 'nebel' && range > 2 ? Math.min(scope, FOG_RANGE / range) : scope;
    const { core, arc } = partArc(p.id, p.mount, ch.id);
    return {
      mount: p.mount, def, star: p.star, hp: maxHp, maxHp, broken: false, worn: false,
      cd: def.kind === 'shield' ? 0 : def.kind === 'net' || def.kind === 'spring' ? 0.3 : (def.cd ?? 1) * 0.6,
      aim: MOUNT_ANGLE[p.mount], dmgMul, rangeMul,
      core, arc, base: MOUNT_ANGLE[p.mount], dps: ((def.dmg ?? 0) / (def.cd ?? 1)) * dmgMul, roof: isRoof(p.mount),
      reach: range * rangeMul,
      plan: def.kind === 'plate' ? 1 : def.kind === 'spikes' ? 2 : def.kind === 'net' || def.kind === 'spring' ? 3 : WEAPON_KINDS.has(def.kind) ? 4 : 0,
      dealt: 0, blocked: 0, uses: 0, repair: 0, burst: 0,
    };
  });
  const hp = maxHull(spec);
  const x = lane * 2.6;
  return {
    side, spec, x: side === 0 ? x : -x, y: side === 0 ? 5.9 : -5.9, a: side === 0 ? -Math.PI / 2 : Math.PI / 2,
    vx: 0, vy: 0, ex: 0, ey: 0, r: botRadius(spec.level), hp, maxHp: hp,
    drive: ds, driveId,
    speedMul: ch.speed * (1 + 0.08 * (star - 1)) * (mods.has('schwung') ? 1.25 : 1),
    turnMul: ch.turn * (1 + 0.08 * (star - 1)),
    push: ds.push * (mods.has('schwung') ? 0.5 : 1),
    parts, net: 0, slow: 0, slowAmt: 0, burn: 0, burnDps: 0, stun: 0, shield: 0, shieldMax: 0, dash: 0,
    fam, mods, hits: 0, spareUsed: false, dodgeCd: 0.5,
    wantD: 4, wantPhi: 0, replan: 0, ctl: { t: 0, s: 0, mx: 0, my: 0 },
    phase: 'fight', phaseT: 0, contact: 0, patience: 1.2, goX: 0, goY: 0, from: 0, hunt: false, askew: 0, bite: 0,
    wet: false, dead: false, dealt: 0, ramCd: 0, stuck: 0,
  };
}

/** Erwartete Wirkung eines Teils, wenn der Gegner in Abstand d (Rand zu Rand) unter Winkel phi steht. */
function partValue(p: PartState, d: number, phi: number): number {
  if (p.broken || p.plan === 0) return 0;
  let off = Math.abs(phi - p.base);
  if (off > Math.PI) off = Math.abs(off - 2 * Math.PI);
  if (p.plan < 3) {
    if (p.roof) return 0;
    return off < 0.75 ? 4.5 * Math.min(2.2, p.dmgMul) + (p.plan === 2 && d < 1.2 ? 6 * p.dmgMul : 0) : 0;
  }
  const rng = p.reach;
  if (d > rng || off > p.arc) return 0;
  if (p.plan === 3) return 1.5;
  if (d < (p.def.minRange ?? -1)) return 0;
  const k = p.def.kind;
  const dps = p.dps * (p.worn ? WORN_RATE : 1) * (off > p.core ? TURNED_RATE : off <= p.arc * 0.85 || p.arc > p.core ? 1 : 0.7);
  const edge = k === 'saw' || k === 'hammer' ? 0.85 : 0.92;
  let v = dps * (d <= rng * edge ? 1 : 0.6);
  // Kugeln treffen aus der Nähe besser, Mörser braucht Abstand.
  if (k === 'gun' || k === 'frost') v *= 1.05 - 0.06 * Math.abs(d - 2.8);
  if (k === 'mortar') v *= d > 3.2 ? 0.75 : 0.5;
  if (k === 'rail') v *= 0.9;
  return v;
}

export interface Tactic { d: number; phi: number; label: string; detail: string; lead: PartState | null }

/**
 * Die Waffe mit der kürzesten Reichweite führt: Der Bot stellt sich so, dass sie trifft, alle anderen
 * richten sich danach. Bei gleicher Reichweite führt die stärkere, dann die weiter vorn montierte.
 */
export function leader(b: BotState): PartState | null {
  let best: PartState | null = null;
  for (const p of b.parts) {
    if (p.broken || p.plan !== 4 || p.def.kind === 'rocket') continue;
    if (!best) { best = p; continue; }
    const dr = p.reach - best.reach, dv = p.dps - best.dps;
    if (dr < -0.05 || (dr < 0.05 && (dv > 0.01 || (dv > -0.01 && Math.abs(p.base) < Math.abs(best.base))))) best = p;
  }
  return best;
}

/** Bis zu dieser Reichweite gilt die führende Waffe als Nahkampfwaffe. */
const MELEE_REACH = 1.3;
/** Tempo beim Lösen und im Anlauf. */
const BREAK_SPEED = 1.25, CHARGE_SPEED = 1.45;
/** Wer mit Anlauf trifft, schlägt so lange härter zu. Gleicht die Zeit ohne Kontakt aus. */
const BITE_TIME = 1, BITE_MUL = 1.7;

function planPose(me: BotState, foe: BotState | null, brave: number): { d: number; phi: number } {
  const lead = leader(me);
  const min = lead?.def.minRange ?? 0, maxD = lead ? Math.max(min + 0.2, lead.reach * 0.85) : 99;
  // Nahkampf will gerade aufsetzen, Schützen dürfen ihren Kernbereich ausnutzen.
  const melee = !!lead && lead.reach < MELEE_REACH, slack = lead ? (melee ? (lead.core > 1.5 ? lead.core * 0.55 : Math.min(lead.core * 0.45, 0.6)) : lead.core * 0.6) : 9;
  let best = -1e9, bd = 3, bp = 0;
  for (let i = 0; i < 18; i++) {
    const d = i < 3 ? 0.15 + i * 0.35 : 1.3 + (i - 3) * 0.5;
    if (d > maxD || d < min) continue;
    let e = 0;
    // Gegner hält uns grob im Blick: nur Reichweite zählt voll, Rundum-Waffen immer.
    if (foe) for (const p of foe.parts) e += partValue(p, d, p.base) * (p.arc > 2 ? 1 : 0.7);
    // Nähe ist immer riskant, sonst kuschelt ein Laser grundlos.
    e = (e * 0.45 + (foe ? 3 : 5) / (1 + d)) * (1 - brave);
    for (let j = 0; j < 24; j++) {
      const phi = wrap((j * Math.PI) / 12);
      if (lead && Math.abs(wrap(phi - lead.base)) > slack && !lead.roof) continue;
      let v = -e;
      for (const p of me.parts) v += partValue(p, d, phi);
      v -= Math.abs(phi) * 0.12 + d * 0.06;
      if (melee && !lead!.roof) v -= Math.abs(wrap(phi - lead!.base)) * (lead!.core > 1.5 ? 0.3 : 1.5);
      if (v > best + 1e-9) { best = v; bd = d; bp = phi; }
    }
  }
  return { d: bd, phi: bp };
}

/** Taktik eines Bauplans in Worten, für die Werkstatt. Nutzt dieselbe Planung wie der Kampf. */
export function describeTactic(spec: BotSpec, weather: Weather = 'klar'): Tactic {
  const b = makeBot(spec, 0, 0, weather);
  const { d, phi } = planPose(b, null, 0);
  const off = Math.abs(phi);
  let label: string, detail: string; const n = Math.round(d);
  if (d < 1.3) {
    label = off > 2.3 ? L('Setzt rückwärts auf', 'Backs into you') : off > 0.9 ? L('Reibt sich seitlich an', 'Grinds side on') : L('Sucht Kontakt', 'Goes in close');
    detail = L('Stößt zu, löst sich, greift neu an', 'Strikes, backs off, strikes again');
  } else if (off > 0.9 && off < 2.3) {
    label = phi < 0 ? L('Fährt Breitseiten links', 'Broadsides, left') : L('Fährt Breitseiten rechts', 'Broadsides, right');
    detail = L(`Umkreist auf ${n} Felder`, `Circles at ${n} tiles`);
  } else if (off >= 2.3) {
    label = L('Kämpft im Wegfahren', 'Fights on the run');
    detail = L(`Zeigt das Heck, hält ${n} Felder`, `Shows its tail, keeps ${n} tiles`);
  } else {
    label = d > 4.6 ? L('Hält Abstand', 'Keeps away') : L('Mittlere Distanz', 'Mid range');
    detail = L(`Bleibt auf ${n} Felder`, `Stays at ${n} tiles`);
  }
  return { d, phi, label, detail, lead: leader(b) };
}

/** Lenkwirkung von Rädern im Stand. */
const PIVOT = 0.45;

export class Battle {
  bots: [BotState, BotState];
  shots: Projectile[] = [];
  mines: Mine[] = [];
  crates: Crate[];
  readonly weather: Weather; readonly tideStart: number;
  tick = 0;
  ring = 0;
  events: Ev[] = [];
  result: BattleResult | null = null;
  private rng: Rng;
  private nid = 1;
  private lastDamage = 0;

  constructor(a: BotSpec, b: BotSpec, arena: ArenaDef, seed: number, lanes: [number, number] = [0, 0], private opts: { dummy?: boolean; weather?: Weather } = {}) {
    this.weather = opts.weather ?? 'klar'; this.tideStart = this.weather === 'springflut' ? 8 : TIDE_START;
    this.rng = new Rng(seed);
    this.bots = [makeBot(a, 0, lanes[0], this.weather), makeBot(b, 1, lanes[1], this.weather)];
    this.crates = arena.crates.map((c, i) => ({ ...c, id: i + 1, maxHp: c.hp }));
  }

  get time() { return this.tick * DT; }
  /** Halbe Breite und Höhe der noch trockenen Fläche. */
  safe(ring = this.ring): [number, number] { return [HALF_W - ring, HALF_H - ring]; }

  run(): BattleResult {
    while (!this.result) { this.events.length = 0; this.step(); }
    return this.result;
  }

  step(): void {
    if (this.result) return;
    this.tick++;
    const t = this.time;
    if (!this.opts.dummy && t >= this.tideStart) {
      const ring = Math.min(MAX_RINGS, 1 + Math.floor((t - this.tideStart) / TIDE_STEP));
      if (ring > this.ring) { this.ring = ring; this.events.push({ t: 'tide', ring }); }
    }
    const [A, B] = this.bots;
    for (const b of this.bots) this.timers(b);
    this.rhythm(A, B); this.rhythm(B, A);
    this.think(A, B); this.think(B, A);
    this.move(A); this.move(B);
    this.collide(A, B);
    this.act(A, B); this.act(B, A);
    this.fly();
    this.checkMines();
    this.hazards();
    this.finish();
  }

  private timers(b: BotState) {
    b.net = Math.max(0, b.net - DT); b.slow = Math.max(0, b.slow - DT); b.stun = Math.max(0, b.stun - DT);
    b.dash = Math.max(0, b.dash - DT); b.dodgeCd = Math.max(0, b.dodgeCd - DT); b.ramCd = Math.max(0, b.ramCd - DT);
    b.bite = Math.max(0, b.bite - DT);
    if (b.burn > 0) { b.burn -= DT; b.hp -= b.burnDps * DT; this.bots[1 - b.side].dealt += b.burnDps * DT; }
  }

  // ---------- Nahkampf-Rhythmus ----------

  /** Nahkämpfer verbeißen sich nicht: zustoßen, lösen, an einer schwachen Seite neu ansetzen. */
  private rhythm(me: BotState, foe: BotState) {
    if (me.dead || foe.dead || (this.opts.dummy && me.side === 1)) return;
    const lead = leader(me);
    if (!lead || lead.reach >= MELEE_REACH) { me.phase = 'fight'; me.hunt = false; return; }
    const gap = Math.hypot(foe.x - me.x, foe.y - me.y) - me.r - foe.r;
    const touching = gap <= lead.reach, stuck = me.net > 0 || me.stun > 0;
    me.hunt = !stuck && (!touching || me.phase === 'break');
    if (me.phase === 'break') {
      me.phaseT -= DT;
      const there = Math.hypot(me.goX - me.x, me.goY - me.y) < 0.6;
      // Neuer Winkel gefunden und Waffe am Gegner: sofort wieder angreifen, nicht erst das Ziel abfahren.
      const turned = Math.abs(wrap(Math.atan2(me.y - foe.y, me.x - foe.x) - me.from)) > 0.5;
      const ready = gap > 1.1 && turned && this.aligned(me, 0.7);
      // Hängt der Gegner fest, lohnt sich kein Umweg mehr.
      if (me.phaseT <= 0 || there || ready || foe.net > 0.4 || foe.stun > 0.4) this.charge(me);
      return;
    }
    // Schlechte Stellung: Der Gegner ist nah, aber die Waffe zeigt vorbei. Nicht abwarten, neu ansetzen.
    me.askew = !stuck && gap < 1.1 && !this.aligned(me, lead.arc) ? me.askew + DT : 0;
    if (me.askew > 0.3) { me.askew = 0; if (this.disengage(me, foe)) return; }
    if (me.phase === 'charge') {
      me.phaseT -= DT;
      if (touching && this.aligned(me, lead.arc)) { me.phase = 'fight'; me.bite = BITE_TIME; me.contact = 0; me.patience = this.patience(foe); }
      else if (me.phaseT <= 0) me.phase = 'fight';
      return;
    }
    me.contact = touching ? me.contact + DT : Math.max(0, me.contact - DT * 0.5);
    // Die Ramme löst sich gleich nach dem Schlag, statt daneben auf das Nachladen zu warten.
    const struck = lead.def.kind === 'hammer' && lead.uses > 0 && lead.cd > 0.8 && me.contact > 0.2;
    if (me.contact < me.patience && !struck) return;
    // Festgehaltene oder fast besiegte Gegner lässt man nicht los.
    if (me.net > 0 || me.stun > 0 || foe.net > 0 || foe.stun > 0.4 || foe.hp < foe.maxHp * 0.1) return;
    if (!this.disengage(me, foe)) { me.contact = 0; return; }
    // Der andere Nahkämpfer löst sich meist mit, sonst setzt er nach.
    const other = leader(foe);
    if (other && other.reach < MELEE_REACH && foe.phase === 'fight' && foe.contact > 0.3 && this.rng.next() < 0.65) this.disengage(foe, me);
  }

  /** Schützen lässt man ungern ziehen, gegen Nahkämpfer lohnt sich ein schneller Wechsel. */
  private patience(foe: BotState): number {
    const l = leader(foe);
    return (l && l.reach < MELEE_REACH ? 0.9 : 2.6) + this.rng.next() * 0.7;
  }

  private charge(b: BotState) {
    b.phase = 'charge'; b.phaseT = 1.8; b.replan = 0;
    this.events.push({ t: 'status', side: b.side, kind: 'charge', dur: 0 });
  }

  /** Stößt sich ab und sucht einen freien Platz vor einer schwachen Seite des Gegners. */
  private disengage(me: BotState, foe: BotState): boolean {
    const now = Math.atan2(me.y - foe.y, me.x - foe.x);
    const [hw, hh] = this.safe(!this.opts.dummy && this.time > this.tideStart - 3 ? Math.min(MAX_RINGS, this.ring + 1) : this.ring);
    let best = -1e9;
    for (let i = 0; i < 16; i++) for (const gap of [1.5, 2.1]) {
      const a = now + (i * Math.PI) / 8, turn = Math.abs(wrap(a - now)), d = me.r + foe.r + gap;
      const x = foe.x + Math.cos(a) * d, y = foe.y + Math.sin(a) * d;
      if (Math.abs(x) + me.r > hw || Math.abs(y) + me.r > hh) continue;
      if (this.crates.some((c) => Math.hypot(c.x - x, c.y - y) < c.s * 0.7 + me.r)) continue;
      let threat = 0;
      const side = wrap(a - foe.a);
      for (const p of foe.parts) threat += partValue(p, 0.3, side);
      // Seitlich versetzt neu ansetzen, aber nicht quer durch den Gegner fahren.
      const v = -threat * 0.08 - Math.abs(turn - 0.8) * 0.9 - gap * 0.1 + this.rng.next() * 0.5;
      if (v > best) { best = v; me.goX = x; me.goY = y; }
    }
    if (best === -1e9) return false;
    me.phase = 'break'; me.phaseT = 1.2; me.contact = 0; me.from = now; me.askew = 0; me.bite = 0; me.wantD = 2.4;
    // Der Abstoß trägt jedes Fahrwerk etwa gleich weit.
    me.ex += Math.cos(now) * me.drive.grip * 0.9; me.ey += Math.sin(now) * me.drive.grip * 0.9;
    this.shove(foe, now + Math.PI, 1.5);
    this.events.push({ t: 'status', side: me.side, kind: 'retreat', dur: 0 });
    return true;
  }

  /** Erst zielen, dann Gas geben: Anlauf bekommt nur, wer seine Waffe schon zum Gegner zeigt. */
  private paceMul(b: BotState) {
    if (b.phase === 'break') return BREAK_SPEED;
    return b.phase === 'charge' && this.aligned(b, 0.6) ? CHARGE_SPEED : 1;
  }

  private aligned(b: BotState, tol: number): boolean {
    const foe = this.bots[1 - b.side], lead = leader(b);
    return !!lead && (lead.roof || Math.abs(wrap(Math.atan2(foe.y - b.y, foe.x - b.x) - b.a - lead.base)) < tol);
  }

  // ---------- Fahren ----------

  private pose(me: BotState, foe: BotState, x: number, y: number, a: number, fx: number, fy: number): number {
    const dx = fx - x, dy = fy - y;
    const dist = Math.hypot(dx, dy);
    const d = dist - me.r - foe.r;
    const phi = wrap(Math.atan2(dy, dx) - a);
    let v = 0, total = 0.01;
    const dd = Math.max(0, d);
    for (const p of me.parts) if (!p.broken) { v += partValue(p, dd, phi); total += p.dps * (p.worn ? WORN_RATE : 1); }
    let s = (v / total) * 1.6;
    const loose = me.phase === 'break';
    if (loose) s = s * 0.3 - Math.hypot(me.goX - x, me.goY - y) * 0.9 - Math.max(0, 0.7 - d) * 1.2;
    else s -= Math.abs(d - me.wantD) * 0.42;
    // Dicht am Gegner zählt der Winkel doppelt, sonst schleift der Bot quer entlang.
    // Beim Lösen bleibt die Waffe am Gegner, bis er außer Reichweite ist, erst dann wendet der Bot.
    // Räder und Ketten fahren erst einmal hin und drehen die Flanke auf den letzten Metern ein.
    const far = me.wantD < 1.3 && d > 0.9;
    s -= Math.abs(wrap(phi - me.wantPhi)) * (loose ? (d < 1 ? 1.2 : 0.7) : far && !me.drive.omni && Math.abs(me.wantPhi) > 0.6 && Math.abs(me.wantPhi) < 2.4 ? 0.12 : me.wantD < 1.3 && d < 2.5 ? 1.2 : 0.55);
    // Ränder und fallende Platten.
    const ahead = !this.opts.dummy && this.time > this.tideStart - 2 ? Math.min(MAX_RINGS, 1 + Math.floor(Math.max(0, this.time + 1.4 - this.tideStart) / TIDE_STEP)) : this.ring;
    const [hw, hh] = this.safe(ahead);
    const ox = Math.max(0, Math.abs(x) + me.r + 0.25 - hw), oy = Math.max(0, Math.abs(y) + me.r + 0.25 - hh);
    s -= (ox + oy) * (ahead > 0 ? 5 : 2.2);
    for (const c of this.crates) {
      const q = Math.hypot(c.x - x, c.y - y) - c.s * 0.62 - me.r;
      if (q < 0) s += q * 2.5 - 0.3;
    }
    for (const m of this.mines) {
      if (m.side === me.side) continue;
      const q = Math.hypot(m.x - x, m.y - y) - m.r - me.r;
      if (q < 0.1) s -= 1.5;
    }
    for (const p of this.shots) {
      if (p.kind === 'shell' && p.side !== me.side) {
        const q = Math.hypot(p.tx - x, p.ty - y) - p.radius - me.r * 0.5;
        if (q < 0) s -= 1.3;
      }
    }
    return s;
  }

  private think(me: BotState, foe: BotState) {
    if (me.dead) return;
    if (this.opts.dummy && me.side === 1) { me.ctl = { t: 0, s: 0, mx: 0, my: 0 }; return; }
    me.replan -= DT;
    if (me.replan <= 0 && me.phase !== 'break') {
      me.replan = 0.8;
      const calm = this.time - this.lastDamage;
      const brave = clamp((calm - 2.5) / 3, 0, 1);
      const want = planPose(me, foe, brave);
      if (calm > 5) want.d = Math.max(0.1, want.d - (calm - 5) * 0.8);
      me.wantD = want.d; me.wantPhi = want.phi;
    }
    if ((this.tick + me.side) % 3) return;
    const D = me.drive;
    const sp = D.speed * me.speedMul * this.paceMul(me) * (me.slow > 0 ? 1 - me.slowAmt : 1);
    const tr = D.turn * me.turnMul * (me.slow > 0 ? 1 - me.slowAmt * 0.6 : 1);
    const H = 3, h = 0.28;
    let best = -1e9;
    const fvx = foe.net > 0 ? 0 : foe.vx, fvy = foe.net > 0 ? 0 : foe.vy;
    const cand = (t: number, s: number, mx: number, my: number) => {
      // Ohne Kontakt bleibt ein Nahkämpfer in Fahrt: volle Kraft vor oder zurück, gelenkt wird im Rollen.
      if (me.hunt && Math.abs(t) + Math.hypot(mx, my) < (me.phase === 'break' ? 0.9 : 0.3)) return;
      let x = me.x, y = me.y, a = me.a, sum = 0;
      for (let i = 1; i <= H; i++) {
        if (D.omni) { a += s * tr * h; x += mx * sp * h; y += my * sp * h; }
        else {
          const grip = me.driveId === 'ketten' ? 1 : Math.max(PIVOT, Math.abs(t));
          a += s * tr * h * grip * (t < 0 && grip < 1.01 && me.driveId !== 'ketten' ? -1 : 1);
          const v = t * sp * (t < 0 ? 0.75 : 1);
          x += Math.cos(a) * v * h; y += Math.sin(a) * v * h;
        }
        sum += this.pose(me, foe, x + me.ex * 0.1 * i, y + me.ey * 0.1 * i, a, foe.x + fvx * h * i * 0.7, foe.y + fvy * h * i * 0.7) * (0.6 + i * 0.2);
      }
      // Wechsel kosten etwas, damit der Bot nicht zittert.
      sum -= (Math.abs(t - me.ctl.t) + Math.abs(s - me.ctl.s) * 0.5 + (Math.abs(mx - me.ctl.mx) + Math.abs(my - me.ctl.my)) * 0.5) * 0.18;
      sum += this.rng.next() * 0.05;
      if (sum > best) { best = sum; pick = { t, s, mx, my }; }
    };
    let pick = me.ctl;
    if (D.omni) {
      for (let i = 0; i <= 8; i++) {
        const mx = i === 8 ? 0 : Math.cos((i * Math.PI) / 4), my = i === 8 ? 0 : Math.sin((i * Math.PI) / 4);
        for (const s of [-1, 0, 1]) cand(0, s, mx, my);
      }
    } else {
      for (const t of [-1, -0.4, 0, 0.4, 1]) for (const s of [-1, -0.5, 0, 0.5, 1]) cand(t, s, 0, 0);
    }
    const run = this.lunge(me, foe); if (run) pick = run;
    // Festgefahren? Kurz zurücksetzen.
    const sped = Math.hypot(me.vx, me.vy);
    me.stuck = !D.omni && Math.abs(pick.t) > 0.5 && sped < 0.25 && me.net <= 0 ? me.stuck + 0.1 : Math.max(0, me.stuck - 0.05);
    if (me.stuck > 1.2) { pick = { t: -pick.t, s: this.rng.next() < 0.5 ? 1 : -1, mx: 0, my: 0 }; if (me.stuck > 1.8) me.stuck = 0; }
    me.ctl = pick;
  }

  /**
   * Angriffsfahrt für Räder und Ketten mit Waffe vorn oder hinten: Waffe auf den Gegner, volle Kraft.
   * Steht der Bot dicht und schief, setzt er zurück und dreht dabei ein, statt quer vorbeizurutschen.
   */
  private lunge(me: BotState, foe: BotState): BotState['ctl'] | null {
    const lead = leader(me);
    if (!me.hunt || me.phase === 'break' || me.drive.omni || !lead || lead.roof || lead.mount === 'left' || lead.mount === 'right') return null;
    const dist = Math.hypot(foe.x - me.x, foe.y - me.y), gap = dist - me.r - foe.r;
    if (gap > 3.5 || this.crateOnLine(me.x, me.y, foe.x, foe.y)) return null;
    const ahead = foe.net > 0 ? 0 : Math.min(0.5, gap / 5);
    const err = wrap(Math.atan2(foe.y + foe.vy * ahead - me.y, foe.x + foe.vx * ahead - me.x) - lead.base - me.a);
    const [hw, hh] = this.safe(), toward = lead.mount === 'front' ? 1 : -1;
    let t = toward;
    if (Math.abs(err) > 0.8 && gap < 1.6) {
      // Nur zurücksetzen, wo hinter dem Bot noch Platz ist.
      const bx = me.x - Math.cos(me.a) * toward, by = me.y - Math.sin(me.a) * toward;
      if (Math.abs(bx) + me.r < hw && Math.abs(by) + me.r < hh) t = -toward;
    }
    return { t, s: clamp(err * 2.5, -1, 1) * (t < 0 && me.driveId !== 'ketten' ? -1 : 1), mx: 0, my: 0 };
  }

  private move(b: BotState) {
    if (b.dead) return;
    const D = b.drive;
    const mob = b.net > 0 || b.stun > 0.6 ? 0 : 1;
    const slow = b.slow > 0 ? 1 - b.slowAmt : 1;
    const sp = D.speed * b.speedMul * this.paceMul(b) * slow * mob * (b.wet ? 0.75 : 1);
    const tr = D.turn * b.turnMul * (b.slow > 0 ? 1 - b.slowAmt * 0.6 : 1) * mob;
    let tx: number, ty: number;
    if (D.omni) {
      b.a = wrap(b.a + b.ctl.s * tr * DT);
      tx = b.ctl.mx * sp; ty = b.ctl.my * sp;
    } else {
      const fwd = b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a);
      const tracks = b.driveId === 'ketten';
      // Räder drehen auch im Stand ein wenig, sonst klebt der Bot quer am Gegner fest.
      const back = b.ctl.t < 0 || (b.ctl.t === 0 && fwd < -0.3);
      const grip = tracks ? 1 : (back ? -1 : 1) * clamp(Math.abs(fwd) / 1.4, PIVOT, 1);
      b.a = wrap(b.a + b.ctl.s * tr * DT * grip);
      const v = b.ctl.t * sp * (b.ctl.t < 0 ? 0.75 : 1);
      tx = Math.cos(b.a) * v; ty = Math.sin(b.a) * v;
    }
    const k = Math.min(1, D.accel * DT * (mob ? 1 : 2));
    b.vx += (tx - b.vx) * k * 0.6; b.vy += (ty - b.vy) * k * 0.6;
    const f = Math.exp(-D.grip * DT * (b.net > 0 ? 2 : 1));
    b.ex *= f; b.ey *= f;
    b.x += (b.vx + b.ex) * DT; b.y += (b.vy + b.ey) * DT;
    // Reling: das Dock hat Poller, keiner fällt über den äußersten Rand.
    const lx = HALF_W - b.r * 0.8, ly = HALF_H - b.r * 0.8;
    if (Math.abs(b.x) > lx) { const s = Math.sign(b.x); b.x = s * lx; if (b.ex * s > 5) this.wallSlam(b, b.ex * s); if (b.ex * s > 0) b.ex *= -0.35; }
    if (Math.abs(b.y) > ly) { const s = Math.sign(b.y); b.y = s * ly; if (b.ey * s > 5) this.wallSlam(b, b.ey * s); if (b.ey * s > 0) b.ey *= -0.35; }
    for (const c of this.crates) {
      const dx = b.x - c.x, dy = b.y - c.y;
      const half = c.s / 2;
      const px = clamp(dx, -half, half), py = clamp(dy, -half, half);
      let nx = dx - px, ny = dy - py;
      let d = Math.hypot(nx, ny);
      if (d >= b.r * 0.92) continue;
      if (d < 1e-4) { nx = dx || 0.01; ny = dy; d = Math.hypot(nx, ny); b.x = c.x + (nx / d) * (half + b.r); b.y = c.y + (ny / d) * (half + b.r); }
      else { b.x = c.x + px + (nx / d) * b.r * 0.92; b.y = c.y + py + (ny / d) * b.r * 0.92; }
      const speed = Math.hypot(b.vx + b.ex, b.vy + b.ey);
      const crush = (b.driveId === 'ketten' ? 26 : 9) * DT * (1 + speed);
      this.hurtCrate(c, speed > 6 ? 40 : crush, b.side);
    }
  }

  private wallSlam(b: BotState, v: number) {
    this.events.push({ t: 'ram', x: b.x, y: b.y, force: v });
    this.damage(b, (v - 4) * 1.1, null, null, 'ram');
  }

  private collide(a: BotState, b: BotState) {
    if (a.dead || b.dead) return;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 0.001;
    const min = a.r + b.r;
    if (d >= min) return;
    const nx = dx / d, ny = dy / d;
    const ma = a.maxHp / Math.max(0.3, a.push), mb = b.maxHp / Math.max(0.3, b.push);
    const over = min - d;
    a.x -= nx * over * (mb / (ma + mb)); a.y -= ny * over * (mb / (ma + mb));
    b.x += nx * over * (ma / (ma + mb)); b.y += ny * over * (ma / (ma + mb));
    const va = (a.vx + a.ex) * nx + (a.vy + a.ey) * ny;
    const vb = (b.vx + b.ex) * nx + (b.vy + b.ey) * ny;
    const close = va - vb;
    if (close > 3.2 && a.ramCd <= 0 && b.ramCd <= 0) {
      a.ramCd = b.ramCd = 0.7;
      const f = close - 2.4;
      this.events.push({ t: 'ram', x: a.x + nx * a.r, y: a.y + ny * a.r, force: close });
      const ang = Math.atan2(dy, dx);
      const ram = (x: BotState, y: BotState, incoming: number, share: number) => {
        // Wer mehr Fahrt mitbringt, teilt mehr aus.
        const nit = x.dash > 0 ? x.parts.filter((p) => p.def.kind === 'nitro' && !p.broken) : [];
        let dmg = f * 1.6 * share + nit.reduce((s, p) => s + (p.def.dmg ?? 0) * p.dmgMul, 0) * share;
        if (x.mods.has('rammbock')) dmg *= 4;
        if (y.mods.has('rammbock')) dmg = 0;
        if (dmg > 0.5) this.damage(y, dmg, x, nit[0]?.mount ?? null, 'ram', incoming);
        const kick = f * 0.9 * share;
        this.shove(y, incoming + Math.PI, kick);
      };
      const sa = clamp(va, 0, 20) + 0.3, sb = clamp(-vb, 0, 20) + 0.3;
      ram(a, b, ang + Math.PI, sa / (sa + sb));
      ram(b, a, ang, sb / (sa + sb));
    }
    a.vx -= nx * Math.max(0, close) * 0.3; a.vy -= ny * Math.max(0, close) * 0.3;
    b.vx += nx * Math.max(0, close) * 0.3; b.vy += ny * Math.max(0, close) * 0.3;
  }

  /** Schiebt einen Bot in Richtung a. */
  private shove(b: BotState, a: number, v: number) {
    const k = v * b.push * clamp(150 / b.maxHp, 0.55, 1.15);
    b.ex += Math.cos(a) * k; b.ey += Math.sin(a) * k;
    const s = Math.hypot(b.ex, b.ey);
    if (s > 14) { b.ex *= 14 / s; b.ey *= 14 / s; }
  }

  // ---------- Teile ----------

  private haste(b: BotState, p: PartState): number {
    let h = 1 + [0, 0.15, 0.25][b.fam.umspannwerk];
    for (const q of b.parts) if (q.def.kind === 'trafo' && !q.broken && q !== p) h += (q.def.power ?? 0) * POWER_MULT[q.star];
    if (p.worn) h *= WORN_RATE;
    if (b.mods.has('zorn') && b.hp < b.maxHp * 0.45) h += 0.5;
    if (b.mods.has('zwilling') && b.parts.some((q) => q !== p && q.def === p.def && !q.broken)) h += 0.35;
    return h;
  }

  mountPos(b: BotState, m: Mount): [number, number] {
    const [f, s] = mountOffset(m, b.r);
    const c = Math.cos(b.a), n = Math.sin(b.a);
    return [b.x + f * c - s * n, b.y + f * n + s * c];
  }

  private act(me: BotState, foe: BotState) {
    if (me.dead) return;
    const frozen = me.stun > 0;
    for (const p of me.parts) {
      const d = p.def, k = d.kind;
      if (p.broken) {
        if (p.repair > 0) {
          p.repair -= DT;
          if (p.repair <= 0) { p.broken = false; p.hp = p.maxHp * 0.6; p.cd = 0.5; this.events.push({ t: 'reattach', side: me.side, mount: p.mount }); me.replan = 0; }
        }
        continue;
      }
      if (p.worn && p.repair > 0) { p.repair -= DT; if (p.repair <= 0) this.mend(me, p, 0.6); }
      const dx = foe.x - me.x, dy = foe.y - me.y;
      const dist = Math.hypot(dx, dy);
      const gap = dist - me.r - foe.r;
      const base = MOUNT_ANGLE[p.mount];
      const phi = wrap(Math.atan2(dy, dx) - me.a);
      const inArc = Math.abs(wrap(phi - base)) <= p.arc;
      const turned = Math.abs(wrap(phi - base)) > p.core && p.arc > p.core;
      if (!frozen) p.cd -= DT * this.haste(me, p) * (turned ? TURNED_RATE : 1);
      const want = inArc && !FIXED.has(k) ? phi : base;
      p.aim = wrap(p.aim + clamp(wrap(want - p.aim), -7 * DT, 7 * DT));
      if (frozen) continue;
      const rng = (d.range ?? 0) * p.rangeMul;
      const near = inArc && gap <= rng && !foe.dead;
      const cd = d.cd ?? 1;
      const pow = (d.power ?? 0) * POWER_MULT[p.star];
      const dmg = (d.dmg ?? 0) * p.dmgMul * (me.bite > 0 && (k === 'saw' || k === 'hammer') ? BITE_MUL : 1);
      const [mx, my] = this.mountPos(me, p.mount);
      const aimed = Math.abs(wrap(p.aim - phi)) < 0.25;
      if (this.opts.dummy && me.side === 1) continue;
      switch (k) {
        case 'gun': case 'frost': case 'harpoon': case 'net': {
          if (p.cd > 0 || !near || !aimed) break;
          p.cd = cd; p.uses++;
          const v = d.speed!;
          const lead = dist / v * (k === 'net' ? 0.6 : 0.75);
          let a = Math.atan2(foe.y + (foe.vy + foe.ey) * lead - my, foe.x + (foe.vx + foe.ex) * lead - mx);
          a += (this.rng.next() - 0.5) * (d.id === 'nagler' ? 0.2 : 0.06);
          this.shots.push({ id: this.nid++, kind: k, side: me.side, x: mx, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: (rng + 1.8) / v, dmg, power: pow, mount: p.mount, star: p.star, tx: 0, ty: 0, t: 0, t0: 0, radius: k === 'net' ? 0.35 : 0.1 });
          this.events.push({ t: 'shot', side: me.side, mount: p.mount, kind: k, star: p.star, a });
          break;
        }
        case 'rocket': {
          if (p.burst > 0 && p.cd <= 0) {
            p.burst--; p.cd = p.burst > 0 ? 0.14 : cd;
            const a = me.a + (isRoof(p.mount) ? p.aim : base) + (this.rng.next() - 0.5) * 1.3;
            this.shots.push({ id: this.nid++, kind: 'rocket', side: me.side, x: mx, y: my, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 3.4, dmg, power: d.speed!, mount: p.mount, star: p.star, tx: 0, ty: 0, t: 0, t0: 0, radius: 0.12 });
            this.events.push({ t: 'shot', side: me.side, mount: p.mount, kind: 'rocket', star: p.star, a });
          } else if (p.cd <= 0 && gap <= rng && !foe.dead) { p.burst = 4; p.uses++; }
          break;
        }
        case 'mortar': {
          if (p.cd > 0 || !near || gap < d.minRange! * 0.9) break;
          p.cd = cd; p.uses++;
          const t0 = 0.55 + dist / d.speed! * 0.5;
          const tx = clamp(foe.x + (foe.vx + foe.ex) * t0 * 0.75 + (this.rng.next() - 0.5) * 0.6, -HALF_W, HALF_W);
          const ty = clamp(foe.y + (foe.vy + foe.ey) * t0 * 0.75 + (this.rng.next() - 0.5) * 0.6, -HALF_H, HALF_H);
          this.shots.push({ id: this.nid++, kind: 'shell', side: me.side, x: mx, y: my, vx: 0, vy: 0, life: 9, dmg, power: 4, mount: p.mount, star: p.star, tx, ty, t: 0, t0, radius: d.power! * (1 + 0.1 * (p.star - 1)) });
          this.events.push({ t: 'shot', side: me.side, mount: p.mount, kind: 'mortar', star: p.star, a: Math.atan2(ty - my, tx - mx) });
          break;
        }
        case 'laser': case 'rail': {
          if (p.cd > 0 || !near || !aimed) break;
          p.cd = cd; p.uses++;
          let x2 = foe.x, y2 = foe.y;
          const block = this.crateOnLine(mx, my, foe.x, foe.y);
          if (block && k === 'laser') { x2 = block.x; y2 = block.y; }
          this.events.push({ t: 'beam', side: me.side, mount: p.mount, kind: k, star: p.star, x1: mx, y1: my, x2, y2 });
          if (block) this.hurtCrate(block, k === 'rail' ? 99 : dmg, me.side);
          if (!block || k === 'rail') {
            const a = Math.atan2(my - foe.y, mx - foe.x);
            this.damage(foe, dmg, me, p.mount, k, a);
            if (k === 'rail') { this.shove(foe, a + Math.PI, 6); this.shove(me, a, d.power!); }
          }
          break;
        }
        case 'tesla': {
          if (p.cd > 0 || !near) break;
          p.cd = cd; p.uses++;
          this.events.push({ t: 'beam', side: me.side, mount: p.mount, kind: 'tesla', star: p.star, x1: mx, y1: my, x2: foe.x, y2: foe.y });
          this.damage(foe, dmg, me, p.mount, 'tesla', Math.atan2(my - foe.y, mx - foe.x));
          for (const q of foe.parts) if (!q.broken && (q.def.cd ?? 0) > 0.3) q.cd += pow * 0.4;
          break;
        }
        case 'flame': {
          if (p.cd > 0 || !near) break;
          p.cd = cd; p.uses++;
          this.events.push({ t: 'shot', side: me.side, mount: p.mount, kind: 'flame', star: p.star, a: me.a + p.aim });
          this.damage(foe, dmg, me, p.mount, 'flame', Math.atan2(my - foe.y, mx - foe.x));
          this.ignite(foe, 2, d.power! * p.dmgMul * 0.6);
          break;
        }
        case 'saw': {
          if (p.cd > 0) break;
          if (near) {
            p.cd = cd; p.uses++;
            this.damage(foe, dmg, me, p.mount, 'saw', Math.atan2(my - foe.y, mx - foe.x));
            break;
          }
          for (const c of this.crates) {
            const ca = wrap(Math.atan2(c.y - me.y, c.x - me.x) - me.a);
            if (Math.hypot(c.x - me.x, c.y - me.y) < me.r + c.s * 0.7 + 0.4 && Math.abs(wrap(ca - base)) < p.arc) { p.cd = cd; this.hurtCrate(c, 14, me.side); break; }
          }
          break;
        }
        case 'spikes': {
          if (p.cd > 0 || !near) break;
          p.cd = cd; p.uses++;
          this.damage(foe, dmg, me, p.mount, 'saw', Math.atan2(my - foe.y, mx - foe.x));
          break;
        }
        case 'hammer': {
          if (p.cd > 0 || !near) break;
          p.cd = cd; p.uses++;
          const a = Math.atan2(foe.y - me.y, foe.x - me.x);
          this.events.push({ t: 'shot', side: me.side, mount: p.mount, kind: 'hammer', star: p.star, a });
          this.damage(foe, dmg, me, p.mount, 'hammer', a + Math.PI);
          this.shove(foe, a, d.power!);
          this.stun(foe, 0.3);
          break;
        }
        case 'spring': {
          if (p.cd > 0 || !near) break;
          p.cd = cd; p.uses++;
          const a = Math.atan2(foe.y - me.y, foe.x - me.x);
          this.events.push({ t: 'shot', side: me.side, mount: p.mount, kind: 'spring', star: p.star, a });
          this.events.push({ t: 'status', side: foe.side, kind: 'spring', dur: 0 });
          this.damage(foe, dmg, me, p.mount, 'hammer', a + Math.PI);
          this.shove(foe, a, pow);
          break;
        }
        case 'nitro': {
          if (p.cd > 0 || me.net > 0) break;
          // Schub geht weg von der Montageseite; auf dem Dach in die Wunschrichtung.
          const thrust = isRoof(p.mount) ? me.a + phi + (gap > me.wantD ? 0 : Math.PI) : me.a + base + Math.PI;
          const toFoe = Math.cos(wrap(thrust - me.a - phi));
          const useful = gap > me.wantD + 0.5 ? toFoe > 0.75 : gap < me.wantD - 0.5 ? toFoe < 0.1 : Math.abs(toFoe) < 0.5 && gap > 1;
          const nx = me.x + Math.cos(thrust) * 2, ny = me.y + Math.sin(thrust) * 2;
          const [hw, hh] = this.safe();
          if (!useful || Math.abs(nx) > hw || Math.abs(ny) > hh) break;
          p.cd = cd; p.uses++;
          me.dash = 0.8;
          me.ex += Math.cos(thrust) * pow; me.ey += Math.sin(thrust) * pow;
          this.events.push({ t: 'shot', side: me.side, mount: p.mount, kind: 'nitro', star: p.star, a: thrust + Math.PI });
          this.events.push({ t: 'status', side: me.side, kind: 'nitro', dur: 0.8 });
          break;
        }
        case 'mine': {
          if (p.cd > 0 || dist > 9) break;
          const off = me.a + (isRoof(p.mount) ? Math.PI : base);
          const x = me.x + Math.cos(off) * (me.r + 0.35), y = me.y + Math.sin(off) * (me.r + 0.35);
          const [hw, hh] = this.safe();
          if (Math.abs(x) > hw - 0.2 || Math.abs(y) > hh - 0.2 || this.mines.filter((m) => m.side === me.side).length > 6) { p.cd = 0.3; break; }
          p.cd = cd; p.uses++;
          const id = this.nid++;
          this.mines.push({ id, side: me.side, x, y, arm: 0.45, dmg, r: d.power!, mount: p.mount, life: 12 });
          this.events.push({ t: 'mine', id });
          break;
        }
        case 'shield': {
          if (p.cd > 0) break;
          p.cd = cd; p.uses++;
          me.shield = me.shieldMax = d.power! * STAR_MULT[p.star];
          this.events.push({ t: 'status', side: me.side, kind: 'shieldUp', dur: 0 });
          break;
        }
        case 'crane': {
          const heal = pow * STAR_MULT[p.star] / POWER_MULT[p.star] * DT;
          let worst: PartState | null = null;
          for (const q of me.parts) if (!q.broken && q.hp < q.maxHp && (!worst || q.hp / q.maxHp < worst.hp / worst.maxHp)) worst = q;
          if (worst) { worst.hp = Math.min(worst.maxHp, worst.hp + heal); if (worst.worn && worst.hp > worst.maxHp * 0.4) this.mend(me, worst, 0.4); }
          me.hp = Math.min(me.maxHp, me.hp + heal * 0.7);
          if (p.cd <= 0) {
            const lost = me.parts.find((q) => q.broken && q.repair <= 0);
            if (lost) { lost.repair = 0.6; p.cd = cd; p.uses++; } else p.cd = 0;
          }
          break;
        }
      }
    }
    if (me.driveId === 'beine') this.dodge(me);
  }

  private dodge(b: BotState) {
    if (b.dodgeCd > 0 || b.net > 0 || b.stun > 0) return;
    for (const s of this.shots) {
      if (s.side === b.side) continue;
      let a: number;
      if (s.kind === 'shell') {
        if (s.t0 - s.t > 0.4 || Math.hypot(s.tx - b.x, s.ty - b.y) > s.radius + b.r) continue;
        a = Math.atan2(b.y - s.ty, b.x - s.tx);
      } else {
        const v = Math.hypot(s.vx, s.vy), dx = b.x - s.x, dy = b.y - s.y;
        const along = (dx * s.vx + dy * s.vy) / v, side = (dx * s.vy - dy * s.vx) / v;
        if (along < 0 || along / v > 0.28 || Math.abs(side) > b.r) continue;
        a = Math.atan2(s.vy, s.vx) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
      const x = b.x + Math.cos(a) * 1.4, y = b.y + Math.sin(a) * 1.4;
      const [hw, hh] = this.safe();
      if (Math.abs(x) > hw - 0.4 || Math.abs(y) > hh - 0.4) a += Math.PI;
      b.ex += Math.cos(a) * 7.5; b.ey += Math.sin(a) * 7.5;
      b.dodgeCd = 2.1 - 0.3 * ((b.spec.drive?.star ?? 1) - 1);
      this.events.push({ t: 'status', side: b.side, kind: 'dodge', dur: 0.4 });
      return;
    }
  }

  private crateOnLine(x1: number, y1: number, x2: number, y2: number): Crate | null {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    let best: Crate | null = null, bt = 1e9;
    for (const c of this.crates) {
      const t = ((c.x - x1) * dx + (c.y - y1) * dy) / L;
      if (t < 0 || t > L) continue;
      const off = Math.abs((c.x - x1) * dy - (c.y - y1) * dx) / L;
      if (off < c.s * 0.5 && t < bt) { bt = t; best = c; }
    }
    return best;
  }

  private hurtCrate(c: Crate, dmg: number, by: 0 | 1) {
    if (c.hp <= 0) return;
    c.hp -= dmg;
    if (c.hp > 0) return;
    this.crates = this.crates.filter((q) => q !== c);
    this.events.push({ t: 'crate', id: c.id, x: c.x, y: c.y, kind: c.kind });
    if (c.kind === 'barrel') this.explode(c.x, c.y, 1.9, 22, by, null, 'barrel', true);
  }

  private explode(x: number, y: number, r: number, dmg: number, side: 0 | 1, mount: Mount | null, kind: 'shell' | 'rocket' | 'mine' | 'barrel', all = false) {
    this.events.push({ t: 'boom', x, y, r, kind });
    for (const b of this.bots) {
      if (b.dead || (!all && b.side === side)) continue;
      const d = Math.hypot(b.x - x, b.y - y) - b.r;
      if (d > r) continue;
      const f = 1 - clamp(d / r, 0, 1) * 0.55;
      const a = Math.atan2(y - b.y, x - b.x);
      this.damage(b, dmg * f, b.side === side ? null : this.bots[side], mount, kind, kind === 'shell' ? null : a);
      this.shove(b, a + Math.PI, kind === 'rocket' ? 1.2 : 4.5 * f);
    }
    if (kind !== 'rocket') for (const c of [...this.crates]) if (Math.hypot(c.x - x, c.y - y) < r + c.s * 0.4) this.hurtCrate(c, dmg, side);
  }

  private fly() {
    const keep: Projectile[] = [];
    for (const s of this.shots) {
      const foe = this.bots[1 - s.side];
      if (s.kind === 'shell') {
        s.t += DT;
        if (s.t >= s.t0) this.explode(s.tx, s.ty, s.radius, s.dmg, s.side, s.mount, 'shell'); else keep.push(s);
        continue;
      }
      if (s.kind === 'rocket') {
        s.t += DT;
        const v = Math.min(s.power, Math.hypot(s.vx, s.vy) + 9 * DT);
        const cur = Math.atan2(s.vy, s.vx), want = Math.atan2(foe.y - s.y, foe.x - s.x);
        const a = cur + clamp(wrap(want - cur), -4.2 * DT, 4.2 * DT);
        s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
      }
      s.x += s.vx * DT; s.y += s.vy * DT; s.life -= DT;
      if (!foe.dead && Math.hypot(foe.x - s.x, foe.y - s.y) < foe.r + s.radius) { this.impact(s, foe); continue; }
      const c = this.crates.find((q) => Math.abs(q.x - s.x) < q.s / 2 && Math.abs(q.y - s.y) < q.s / 2);
      if (c) {
        if (s.kind === 'rocket') this.events.push({ t: 'boom', x: s.x, y: s.y, r: 0.6, kind: 'rocket' });
        this.hurtCrate(c, Math.max(3, s.dmg), s.side);
        continue;
      }
      if (s.life > 0 && Math.abs(s.x) < HALF_W + 2 && Math.abs(s.y) < HALF_H + 2) keep.push(s);
      else if (s.kind === 'rocket') this.events.push({ t: 'boom', x: s.x, y: s.y, r: 0.6, kind: 'rocket' });
    }
    this.shots = keep;
  }

  private impact(s: Projectile, foe: BotState) {
    const me = this.bots[s.side];
    const a = Math.atan2(s.y - foe.y, s.x - foe.x);
    const dir = Math.atan2(s.vy, s.vx);
    if (s.kind === 'rocket') this.events.push({ t: 'boom', x: s.x, y: s.y, r: 0.6, kind: 'rocket' });
    this.damage(foe, s.dmg, me, s.mount, s.kind, a);
    switch (s.kind) {
      case 'gun': this.shove(foe, dir, s.dmg > 5 ? 1.4 : 0.15); break;
      case 'rocket': this.shove(foe, dir, 1.2); break;
      case 'frost':
        if (foe.slow <= 0) this.events.push({ t: 'status', side: foe.side, kind: 'slow', dur: s.power });
        foe.slow = Math.max(foe.slow, s.power); foe.slowAmt = 0.45; break;
      case 'net':
        foe.net = Math.max(foe.net, s.power);
        this.events.push({ t: 'status', side: foe.side, kind: 'net', dur: s.power }); break;
      case 'harpoon': {
        const pull = Math.atan2(me.y - foe.y, me.x - foe.x);
        this.shove(foe, pull, s.power / Math.max(0.6, foe.push)); break;
      }
    }
  }

  private checkMines() {
    const keep: Mine[] = [];
    for (const m of this.mines) {
      m.arm -= DT; m.life -= DT;
      const foe = this.bots[1 - m.side];
      const [hw, hh] = this.safe();
      if (m.life <= 0 || Math.abs(m.x) > hw || Math.abs(m.y) > hh) { this.events.push({ t: 'boom', x: m.x, y: m.y, r: 0.4, kind: 'mine' }); continue; }
      if (m.arm <= 0 && !foe.dead && Math.hypot(foe.x - m.x, foe.y - m.y) < foe.r + 0.3) { this.explode(m.x, m.y, m.r, m.dmg, m.side, m.mount, 'mine'); continue; }
      keep.push(m);
    }
    this.mines = keep;
  }

  private stun(b: BotState, t: number) {
    if (t > b.stun) { b.stun = t; if (t > 0.5) this.events.push({ t: 'status', side: b.side, kind: 'stun', dur: t }); }
  }
  private ignite(b: BotState, t: number, dps: number) {
    b.burn = Math.max(b.burn, t); b.burnDps = b.burn > 0 ? Math.max(b.burnDps, dps) : dps;
  }

  /** from: Richtung, aus der der Treffer kommt (Weltwinkel), null für Treffer von oben. */
  private damage(b: BotState, amount: number, by: BotState | null, srcMount: Mount | null, kind: string, from: number | null = 0) {
    if (b.dead || amount <= 0) return;
    let dmg = amount;
    if (by) {
      const d = Math.hypot(by.x - b.x, by.y - b.y) - by.r - b.r;
      if (by.mods.has('klette') && d < 2.5) dmg *= 1.25;
      if (by.mods.has('fernrohr') && d > 4) dmg *= 1.1;
      if (by.fam.fischerei && (b.slow > 0 || b.net > 0)) dmg *= [1, 1.3, 1.7][by.fam.fischerei];
      if (by.fam.raffinerie && kind !== 'reflect') this.ignite(b, 1.6, [0, 4, 12][by.fam.raffinerie] * damageMul(this.weather, 'flame'));
    }
    if (dmg >= 1) b.hits++;
    if (b.mods.has('schraeg') && dmg >= 1 && b.hits % 4 === 0) { this.events.push({ t: 'hit', side: b.side, x: b.x, y: b.y, dmg: 0, part: null, kind: 'bounce', blocked: true }); return; }
    this.lastDamage = this.time;
    const total = dmg;
    let shown: Mount | null = null, blocked = false;
    if (b.shield > 0) {
      const s = Math.min(b.shield, dmg);
      b.shield -= s; dmg -= s; blocked = true;
      const sp = b.parts.find((q) => q.def.kind === 'shield'); if (sp) sp.blocked += s;
      if (b.shield <= 0) this.events.push({ t: 'status', side: b.side, kind: 'shieldDown', dur: 0 });
    }
    if (dmg > 0) {
      blocked = false;
      let m: Mount;
      if (from === null) m = b.parts.some((q) => q.mount === 'roof2' && !q.broken) && this.rng.next() < 0.5 ? 'roof2' : 'roof';
      else {
        const rel = wrap(from - b.a), o = Math.abs(rel);
        m = o < 0.8 ? 'front' : o > 2.35 ? 'rear' : rel < 0 ? 'left' : 'right';
      }
      let p = b.parts.find((q) => q.mount === m && !q.broken && !q.worn);
      // Ein Teil der flachen Treffer erwischt den Dachaufbau.
      if (!p && from !== null && this.rng.next() < 0.45) { const r = b.parts.find((q) => q.mount === 'roof' && !q.broken && !q.worn); if (r && r.def.id !== 'basiskanone') p = r; }
      if (p) {
        const armor = p.def.kind === 'plate' || p.def.kind === 'spikes';
        const share = armor ? 1 : 0.55;
        const take = Math.min(p.hp, dmg * share);
        p.hp -= take; dmg -= take; p.blocked += take; shown = p.mount;
        if (p.def.kind === 'spikes' && by && kind !== 'reflect') {
          const back = total * p.def.power! * Math.min(1.6, 0.8 + 0.2 * p.star);
          p.dealt += back;
          this.damage(by, back, b, null, 'reflect', Math.atan2(b.y - by.y, b.x - by.x));
        }
        if (p.hp <= 0.01) this.breakPart(b, p, from ?? this.rng.next() * 6.28);
      }
      if (b.fam.werft === 2) dmg *= 0.85;
      b.hp -= dmg;
    }
    if (by) {
      by.dealt += total;
      const src = srcMount && by.parts.find((q) => q.mount === srcMount);
      if (src) src.dealt += total;
      if (by.mods.has('lenz') && !by.dead) by.hp = Math.min(by.maxHp, by.hp + total * 0.15);
    }
    this.events.push({ t: 'hit', side: b.side, x: b.x + Math.cos(from ?? 0) * b.r * 0.8, y: b.y + Math.sin(from ?? 0) * b.r * 0.8, dmg: total, part: shown, kind, blocked });
  }

  private mend(b: BotState, p: PartState, frac: number) {
    p.worn = false; p.hp = Math.max(p.hp, p.maxHp * frac); b.replan = 0; this.events.push({ t: 'reattach', side: b.side, mount: p.mount });
  }

  private breakPart(b: BotState, p: PartState, from: number) {
    p.hp = 0; b.replan = 0;
    if (WEAPON_KINDS.has(p.def.kind) && p.def.kind !== 'spikes') { p.worn = true; this.events.push({ t: 'worn', side: b.side, mount: p.mount, id: p.def.id }); }
    else { p.broken = true; this.events.push({ t: 'break', side: b.side, mount: p.mount, id: p.def.id, a: from + Math.PI }); }
    if (b.mods.has('ersatz') && !b.spareUsed) { b.spareUsed = true; p.repair = 2; }
    if (b.mods.has('kurz')) this.stun(this.bots[1 - b.side], 1.5);
  }

  private hazards() {
    if (this.weather === 'magnet') for (const b of this.bots) {
      // Zug zur Mitte, lässt kurz davor nach.
      const d = Math.hypot(b.x, b.y); if (b.dead || d < 1.2) continue;
      b.ex -= (b.x / d) * 5.5 * DT; b.ey -= (b.y / d) * 5.5 * DT;
    }
    const [hw, hh] = this.safe();
    for (const b of this.bots) {
      b.wet = this.ring > 0 && !b.dead && (Math.abs(b.x) > hw + 0.1 || Math.abs(b.y) > hh + 0.1);
      if (b.wet) { b.hp -= b.maxHp * (0.05 + 0.035 * this.ring) * DT; this.lastDamage = this.time; }
      // In den letzten Sekunden frisst die Flut beide.
      if (this.time > this.tideStart + 10) b.hp -= b.maxHp * 0.06 * DT;
    }
    if (this.ring > 0) for (const c of [...this.crates]) if (Math.abs(c.x) > hw || Math.abs(c.y) > hh) { this.crates = this.crates.filter((q) => q !== c); this.events.push({ t: 'crate', id: c.id, x: c.x, y: c.y, kind: 'crate' }); }
  }

  private finish() {
    const [A, B] = this.bots;
    for (const b of this.bots) if (!b.dead && b.hp <= 0) { b.hp = 0; b.dead = true; this.events.push({ t: 'dead', side: b.side }); }
    const fa = A.hp / A.maxHp, fb = B.hp / B.maxHp;
    const end = (winner: 0 | 1 | -1) => { this.result = { winner, hpFrac: [fa, fb], time: this.time }; };
    if (A.dead && B.dead) end(-1);
    else if (A.dead) end(1);
    else if (B.dead) end(0);
    else if (this.time >= TIME_LIMIT) end(Math.abs(fa - fb) > 0.005 ? (fa > fb ? 0 : 1) : A.dealt === B.dealt ? -1 : A.dealt > B.dealt ? 0 : 1);
  }
}
