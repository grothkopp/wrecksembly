import * as THREE from 'three';
import { audio, buzz } from '../audio';
import { Battle, DT, TIDE_STEP, MAX_RINGS, partArc, type Ev, type Tactic } from '../sim/battle';
import { LEVEL_MOUNTS, MOUNT_ANGLE, PARTS, isRoof, type BotSpec, type Mount } from '../sim/parts';
import { BotView, partIconGroup, type Paint } from './bot';
import { Fx } from './fx';
import { fxMat } from './material';
import { FAM_COLOR, HOT, ICE, VOLT } from './partModels';
import { Pipeline } from './pipeline';
import type { Weather } from '../sim/weather';
import { ArenaWorld, Workshop } from './world';
import { Kit, shared } from './kit';
import { L } from '../i18n';

export const TEAM = [0x35d6e0, 0xff6a4d];

export interface FightHooks {
  onNumber(x: number, y: number, text: string, cls: string): void;
  onHud(b: Battle): void;
  onEvent(e: Ev, b: Battle): void;
  onEnd(b: Battle): void;
}

interface FightState {
  b: Battle; views: [BotView, BotView]; world: ArenaWorld; fx: Fx; hooks: FightHooks;
  acc: number; prev: [Pose, Pose]; slow: number; slowT: number; stop: number; shake: number; endT: number; ended: boolean; dummy: boolean; intro: number;
  shots: Map<number, THREE.Object3D>; mines: Map<number, THREE.Object3D>; sawT: number; skid: number; numAcc: [{ v: number; t: number }, { v: number; t: number }];
  skyT: number; banks: THREE.Mesh[]; wet: [boolean, boolean];
  limit: number; tension: { m: THREE.Mesh; t: number; from: 0 | 1; mount: Mount }[];
}
let hazeTex: THREE.CanvasTexture | null = null;
/** Weicher Fleck für Nebelbänke, wird für alle Kämpfe geteilt. */
function haze(): THREE.CanvasTexture {
  if (hazeTex) return hazeTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(0.5, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return (hazeTex = new THREE.CanvasTexture(c));
}
const SMOKE = new THREE.Vector3();
/** Farbstimmung je Wetter: Faktor auf den Arena-Ton, Sättigung. */
const MOOD: Record<Weather, [number, number, number, number]> = { klar: [1, 1, 1, 1.05], regen: [0.8, 0.88, 0.98, 0.85], hitze: [1.12, 0.98, 0.84, 1.15], nebel: [1.02, 1.06, 1.06, 0.6], eis: [0.94, 1.03, 1.14, 0.8], magnet: [1, 0.96, 1.04, 1.05], springflut: [0.86, 0.97, 1, 1] };
interface Pose { x: number; y: number; a: number }
const lerpA = (a: number, b: number, k: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };

/** Verbindet Simulation, Szene und Kamera. Regeln stehen nur in src/sim. */
export class Stage {
  readonly pipe: Pipeline;
  private cam = new THREE.PerspectiveCamera(30, 1, 1, 90);
  private cssW = 1; private cssH = 1;
  private shop = new Workshop(); private shopBot: BotView | null = null; private shopKey = '';
  private yaw = -0.62; yawVel = 0; private yawIdle = 0; private pop = 0;
  private arc: THREE.Group = new THREE.Group();
  fight: FightState | null = null;
  speed = 1; paused = false;
  /** Sichtbarer Bereich der Leinwand, den die Bedienfläche frei lässt (Anteile von oben). */
  view = { top: 0.06, bottom: 0.52 };
  private camPos = new THREE.Vector3(0, 6, 9); private camLook = new THREE.Vector3(); private camInit = false;
  private icons = new Map<string, string>(); private iconScene = new THREE.Scene(); private t = 0;
  private portraits = new Map<string, string>();

  constructor(canvas: HTMLCanvasElement) {
    this.pipe = new Pipeline(canvas);
    this.shop.scene.add(this.arc);
    this.iconScene.add(new THREE.HemisphereLight(0xe8f4f4, 0x666655, 1.6)); const l = new THREE.DirectionalLight(0xfff0d8, 3); l.position.set(2, 6, 5); this.iconScene.add(l);
  }
  resize(w: number, h: number) { this.cssW = w; this.cssH = h; this.pipe.resize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.camInit = false; }

  // ---------- Icons ----------
  private snap(g: THREE.Object3D, size: number, dir: THREE.Vector3, pad = 1): string {
    this.iconScene.add(g); g.updateMatrixWorld(true);
    const bx = new THREE.Box3().setFromObject(g), ct = bx.getCenter(new THREE.Vector3()), r = (bx.getSize(new THREE.Vector3()).length() / 2) * pad;
    const c = new THREE.PerspectiveCamera(20, 1, 1, 60); c.position.copy(ct).add(dir.clone().normalize().multiplyScalar(r / Math.sin(0.17))); c.lookAt(ct);
    const url = this.pipe.snapshot(this.iconScene, c, size); g.removeFromParent(); return url;
  }
  icon(id: string, star: number): string {
    const key = `${id}${star}`; let u = this.icons.get(key);
    if (!u) { u = this.snap(partIconGroup(id, star), 60, new THREE.Vector3(0.75, 0.7, 1)); this.icons.set(key, u); }
    return u;
  }
  portrait(spec: BotSpec, paint: Paint): string {
    const key = specKey(spec) + paint.main; let u = this.portraits.get(key);
    if (!u) {
      if (this.portraits.size > 60) this.portraits.clear();
      const v = new BotView(spec, paint, null); v.animate(0.001); v.setHighlight(null);
      const g = new THREE.Group(); g.add(v.group);
      u = this.snap(g, 84, new THREE.Vector3(1.1, 0.75, 0.8), 0.56); this.portraits.set(key, u); v.dispose();
    }
    return u;
  }

  // ---------- Werkstatt ----------
  showShop(spec: BotSpec, paint: Paint, pulse?: Mount | 'drive' | 'all') {
    const key = specKey(spec) + paint.main;
    if (key !== this.shopKey || !this.shopBot) {
      this.shopBot?.dispose();
      const v = new BotView(structuredClone(spec), paint, null); v.group.position.y = 0.11; this.shop.table.add(v.group); this.shopBot = v; this.shopKey = key;
    }
    if (pulse && this.shopBot) { const p = this.shopBot.parts.find((q) => q.mount === pulse); if (p) p.pop = 1; else this.pop = 1; }
  }
  rotate(dx: number) { this.yaw += dx * 0.012; this.yawVel = dx * 0.012 * 60; this.yawIdle = 4; }
  private wedge(from: number, to: number, r0: number, r1: number, color: number, op: number, y = 0.14) {
    const g = new THREE.RingGeometry(r0, r1, Math.max(4, Math.ceil((to - from) * 9)), 1, -to, to - from).rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, fxMat(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35).getHex(), op, false)); mesh.position.y = y; mesh.userData.op = op; this.arc.add(mesh); return mesh;
  }
  /** Zeigt den Wirkbereich eines Teils am Boden: hell mit voller Wirkung, blass der Rest. Ohne Teil: welche Seiten gepanzert sind und wo der Bot den Gegner haben will. */
  showArc(id: string | null, m: Mount | null, _star = 1, plan: Tactic | null = null) {
    this.arc.traverse((o) => { const q = o as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); this.arc.clear(); this.foeAt = null;
    const v = this.shopBot; if (!v) return;
    const draw = (id: string, m: Mount, k: number) => {
      const d = PARTS[id], armor = d.kind === 'plate' || d.kind === 'spikes'; if (!d.range && !armor) return;
      const { core, arc } = partArc(armor ? 'platte' : id, m, v.spec.chassis), a = MOUNT_ANGLE[m], col = armor ? 0x9fd8ff : d.fam ? FAM_COLOR[d.fam] : 0xffffff;
      if (armor && isRoof(m)) return;
      const r0 = v.r * 0.9, r1 = armor ? v.r + 0.5 : Math.min(3.4, v.r + d.range! * 0.75);
      this.wedge(a - core, a + core, r0, r1, col, 0.42 * k);
      if (arc > core + 0.01) { this.wedge(a - arc, a - core, r0, r1, col, 0.17 * k); this.wedge(a + core, a + arc, r0, r1, col, 0.17 * k); }
    };
    if (id && m) draw(id, m, 1);
    else if (!id && plan) for (const q of v.parts) if (PARTS[q.id].kind === 'plate' || PARTS[q.id].kind === 'spikes') draw(q.id, q.mount, 0.8);
    if (plan) {
      // Pfeil: Hier will der Bot den Gegner haben.
      const R = 2, w = 0.2, sh = new THREE.Shape([[R - 0.5, 0], [R - 0.05, -w - 0.12], [R - 0.05, -w * 0.5], [R + 0.4, -w * 0.5], [R + 0.4, w * 0.5], [R - 0.05, w * 0.5], [R - 0.05, w + 0.12]].map(([x, y]) => new THREE.Vector2(x, y)));
      const a = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), fxMat(TEAM[1], 0.95, false)); a.rotation.y = -plan.phi; a.position.y = 0.16; a.userData.op = 0.9; this.arc.add(a);
      this.foeAt = new THREE.Vector3(Math.cos(plan.phi) * (R + 0.65), 0.16, Math.sin(plan.phi) * (R + 0.65));
    }
  }
  private foeAt: THREE.Vector3 | null = null;
  /** Bildpunkt des Gegnerpfeils in der Werkstatt. */
  foeMark(): { x: number; y: number } | null {
    if (!this.foeAt) return null; const p = this.foeAt.clone(); this.arc.updateMatrixWorld(); this.arc.localToWorld(p); p.project(this.cam); return { x: ((p.x + 1) / 2) * this.cssW, y: ((1 - p.y) / 2) * this.cssH };
  }
  /** Bildschirmposition eines Montageplatzes. */
  socket(m: Mount | 'drive'): { x: number; y: number; behind: boolean } | null {
    if (!this.shopBot) return null;
    const p = m === 'drive' ? new THREE.Vector3(this.shopBot.r * 0.42, 0.1, this.shopBot.r * 0.9 * (Math.cos(this.yaw) > 0 ? 1 : -1)) : this.shopBot.mountPoint(m).add(new THREE.Vector3(0, this.shopBot.drive.lift + (isRoof(m) ? 0.42 : 0.1), 0));
    if (m !== 'drive' && !isRoof(m)) { p.x *= 1.42; p.z *= 1.42; }
    this.shopBot.group.updateMatrixWorld(); this.shopBot.group.localToWorld(p);
    const depth = p.z; p.project(this.cam);
    return { x: ((p.x + 1) / 2) * this.cssW, y: ((1 - p.y) / 2) * this.cssH, behind: depth < -0.3 };
  }

  // ---------- Kampf ----------
  startFight(b: Battle, arena: string, paints: [Paint, Paint], hooks: FightHooks, o: { dummy?: boolean; limit?: number; intro?: number } = {}) {
    this.endFight();
    const world = new ArenaWorld(arena), fx = new Fx();
    const views = b.bots.map((s, i) => new BotView(s.spec, paints[i], TEAM[i])) as [BotView, BotView];
    world.setCrates(b.crates); world.scene.add(fx.group, views[0].group, views[1].group);
    const pose = (i: 0 | 1): Pose => ({ x: b.bots[i].x, y: b.bots[i].y, a: b.bots[i].a });
    views.forEach((v, i) => { const p = pose(i as 0 | 1); v.place(p.x, p.y, p.a); });
    if (o.dummy) views[1].group.add(new Kit().cyl(0.5, 0.05, 0, 1.75, 0, 0xf4efe2, { axis: 'x', seg: 16 }).cyl(0.34, 0.06, 0, 1.75, 0, 0xc23b2a, { axis: 'x', seg: 16 }).cyl(0.15, 0.07, 0, 1.75, 0, 0xf4efe2, { axis: 'x', seg: 12 }).box(0.06, 1, 0.06, -0.04, 1, 0, 0x74471f).mesh(shared));
    this.fight = { b, views, world, fx, hooks, acc: 0, prev: [pose(0), pose(1)], slow: 1, slowT: 0, stop: 0, shake: 0, endT: 0, ended: false, dummy: !!o.dummy, intro: o.intro ?? 1.5, shots: new Map(), mines: new Map(), sawT: 0, skid: 0, numAcc: [{ v: 0, t: 0 }, { v: 0, t: 0 }], limit: o.limit ?? 99, skyT: 0, banks: [], wet: [false, false], tension: [] };
    this.camInit = false; this.paused = false;
  }
  endFight() {
    const f = this.fight; if (!f) return;
    audio.hush(); f.views.forEach((v) => v.dispose()); f.world.dispose(); this.fight = null; this.camInit = false; this.pipe.grade.uSat.value = 1; this.pipe.grade.uTint.value.set(1, 1, 1);
  }
  /** Nach dem Überspringen: nur das Ende zeigen. */
  showWreck() { const f = this.fight; if (!f) return; f.intro = 0; f.acc = 0; f.prev = f.b.bots.map((s) => ({ x: s.x, y: s.y, a: s.a })) as [Pose, Pose]; for (const e of [...f.b.events]) if (e.t === 'dead') this.handle(e); f.endT = 1; f.slowT = 0; while (f.b.ring > 0 && f.world.ringNow < f.b.ring) f.world.breakRing(f.world.ringNow + 1); }
  skipIntro() { if (this.fight) this.fight.intro = Math.min(this.fight.intro, 0.05); }

  private number(side: 0 | 1, v: number, cls: string, text?: string) {
    const f = this.fight!; const p = f.views[side].group.position.clone(); p.y = 1.5; p.x += (Math.random() - 0.5) * 0.7; p.project(this.cam);
    f.hooks.onNumber(((p.x + 1) / 2) * this.cssW, ((1 - p.y) / 2) * this.cssH, text ?? String(Math.max(1, Math.round(v))), cls);
  }

  /** Wo im Bild etwas passiert, dort kommt es auch aus den Lautsprechern. */
  private panAt(x: number, y: number): number { return new THREE.Vector3(x, 0.5, y).project(this.cam).x * 0.95; }
  private handle(e: Ev) {
    const f = this.fight!, { fx, views, b } = f; const v = new THREE.Vector3(), w = new THREE.Vector3();
    const snd = (n: string, x: number, y: number, o: { rate?: number; vol?: number; delay?: number } = {}) => audio.play(n, { pan: this.panAt(x, y), ...o });
    switch (e.t) {
      case 'shot': {
        const view = views[e.side], p = view.part(e.mount); if (p) p.kick = 1; view.muzzle(e.mount, v);
        const big = 1 + e.star * 0.15, say = (n: string) => snd(n, v.x, v.z, { rate: 1.05 - e.star * 0.055, vol: 0.92 + e.star * 0.08 });
        if (e.kind === 'gun') { const nail = p?.id === 'nagler'; say(nail ? 'nail' : 'gun'); fx.flash(v.x, v.y, v.z, (nail ? 0.1 : 0.2) * big, 0xffdf80, 0.07); if (!nail) { fx.smoke(v.x, v.y, v.z, 2, 0xc9c6b8, 0.08); view.tiltZ += 0.05; } else fx.puff(v.x, v.y, v.z, 1, { c: 0xf2c14e, v: 1.6, up: 2, s: 0.04, life: 0.5, glow: 0.3 }); }
        else if (e.kind === 'flame') { say('flame'); fx.puff(v.x, v.y, v.z, 4 + e.star, { c: [0xfff0a0, 0xffa030, 0xf0501a], dir: e.a, spread: 0.6, v: 7, up: 0.8, s: 0.15 * big, life: 0.34, g: -2, grow: 0.9, glow: 1, drag: 2.5 }); }
        else if (e.kind === 'mortar') { say('mortar'); fx.flash(v.x, v.y, v.z, 0.3 * big, 0xffc060, 0.1); fx.smoke(v.x, v.y, v.z, 6); view.tiltZ -= 0.12; f.shake += 0.06; }
        else if (e.kind === 'rocket') { say('rocket'); fx.smoke(v.x, v.y, v.z, 3, 0xd8d4c6, 0.12); }
        else if (e.kind === 'net') { say('net'); fx.puff(v.x, v.y, v.z, 5, { c: 0xdff5e4, dir: e.a, spread: 0.8, v: 4, up: 1, s: 0.06 }); }
        else if (e.kind === 'harpoon') { say('harpoon'); view.tiltZ += 0.08; }
        else if (e.kind === 'frost') { say('frost'); fx.puff(v.x, v.y, v.z, 6, { c: [ICE, 0xffffff], dir: e.a, spread: 0.9, v: 3, up: 0.8, s: 0.07, glow: 0.6, g: 1 }); }
        else if (e.kind === 'hammer') { say('hammer'); f.shake += 0.28; f.stop = Math.max(f.stop, 0.05); fx.ring(v.x, v.z, 1.3, 0xffffff, 0.25, 0.4); buzz(18); }
        else if (e.kind === 'spring') { say('spring'); f.shake += 0.15; fx.ring(v.x, v.z, 1.2, 0xffd060, 0.3, 0.3); }
        else if (e.kind === 'nitro') { say('nitro'); }
        break;
      }
      case 'beam': {
        const view = views[e.side], p = view.part(e.mount); if (p) p.kick = 1; view.muzzle(e.mount, v); w.set(e.x2, 0.55, e.y2); snd(e.kind, v.x, v.z, { rate: 1.05 - e.star * 0.055, vol: 0.92 + e.star * 0.08 });
        if (e.kind === 'laser') { fx.beam(v, w, VOLT, 0.09 + e.star * 0.035, 0.17); fx.sparks(w.x, w.y, w.z, 6, undefined, [VOLT, 0xffffff]); fx.flash(v.x, v.y, v.z, 0.16, VOLT, 0.1); }
        else if (e.kind === 'rail') { const d = w.clone().sub(v).normalize(); fx.beam(v, w.clone().addScaledVector(d, 5), 0x9fe8ff, 0.22 + e.star * 0.05, 0.4); fx.ring(w.x, w.z, 1.4, VOLT, 0.35, 0.5); fx.sparks(w.x, w.y, w.z, 16, undefined, [VOLT, 0xffffff]); f.shake += 0.35; f.stop = Math.max(f.stop, 0.06); buzz(20); }
        else { for (let i = 0; i < Math.min(3, e.star); i++) fx.bolt(v, w, VOLT, 0.06); fx.sparks(w.x, w.y, w.z, 4, undefined, [VOLT, 0xffffff]); }
        break;
      }
      case 'hit': {
        const view = views[e.side];
        if (e.kind === 'bounce') { this.number(e.side, 0, 'n-block', L('PRALLT AB', 'BOUNCED')); snd('zing', e.x, e.y); fx.sparks(e.x, 0.6, e.y, 6); break; }
        if (e.blocked) { view.shieldPulse = 1; snd('guard', e.x, e.y); }
        else {
          if (e.dmg >= 4) { if (e.dmg >= 7 && view.flash <= 0) view.flash = 1; view.tiltX += (Math.random() - 0.5) * 0.12; snd(e.part && ['platte', 'kugelfisch'].includes(view.part(e.part)?.id ?? '') ? 'clank' : e.dmg >= 18 ? 'hitBig' : 'hit', e.x, e.y); }
          if (e.kind === 'saw') { const dir = Math.atan2(e.y - view.group.position.z, e.x - view.group.position.x); fx.sparks(e.x, 0.5, e.y, 5, dir); f.sawT = 0.3; f.shake = Math.max(f.shake, 0.05); }
          else if (e.kind === 'gun' || e.kind === 'harpoon') fx.sparks(e.x, 0.5, e.y, e.dmg > 5 ? 6 : 2);
          else if (e.kind === 'frost') fx.puff(e.x, 0.5, e.y, 10, { c: [ICE, 0xffffff], v: 2.6, s: 0.09, glow: 0.4 });
        }
        const small = e.kind === 'flame' || e.kind === 'saw' || (e.kind === 'gun' && e.dmg < 5) || e.kind === 'reflect';
        if (small) { const n = f.numAcc[e.side]; n.v += e.dmg; } else if (e.dmg >= 1) this.number(e.side, e.dmg, e.blocked || (e.part && ['platte', 'kugelfisch'].includes(view.part(e.part)?.id ?? '')) ? 'n-block' : e.dmg > 24 ? 'n-big' : e.side === 0 ? 'n-own' : '');
        break;
      }
      case 'break': {
        const view = views[e.side], p = view.part(e.mount); snd('break', view.group.position.x, view.group.position.z); buzz(35); f.shake += 0.3; f.stop = Math.max(f.stop, 0.09);
        if (p) { p.group.getWorldPosition(v); const g = partIconGroup(e.id, p.star); g.position.copy(v); g.rotation.y = -view.group.rotation.y; fx.toss(g, e.a + (Math.random() - 0.5), 4); fx.boom(v.x, v.z, 0.45); p.broken = true; p.group.visible = false; }
        this.number(e.side, 0, e.side === 0 ? 'n-lost' : 'n-break', `${PARTS[e.id].name} ${L('ab', 'off')}!`); break;
      }
      case 'worn': {
        const p = views[e.side].part(e.mount), at = views[e.side].group.position; snd('worn', at.x, at.z); f.shake += 0.15;
        if (p) { p.group.getWorldPosition(v); fx.sparks(v.x, v.y + 0.3, v.z, 14); fx.smoke(v.x, v.y + 0.3, v.z, 5); }
        this.number(e.side, 0, e.side === 0 ? 'n-lost n-worn' : 'n-break n-worn', `${PARTS[e.id].name} ${L('beschädigt', 'damaged')}`); break;
      }
      case 'reattach': { const at = views[e.side].group.position; snd('repair', at.x, at.z); const p = views[e.side].part(e.mount); if (p) { p.broken = false; p.group.visible = true; p.pop = 1; } break; }
      case 'boom': { fx.boom(e.x, e.y, e.r); snd(e.kind === 'barrel' ? 'bigboom' : e.kind === 'rocket' || e.r < 0.5 ? 'pop' : 'boom', e.x, e.y); if (e.kind === 'mine') snd('splash', e.x, e.y, { vol: 0.7 }); f.shake += e.r * 0.13; if (e.kind === 'barrel') buzz(30); break; }
      case 'crate': { const m = f.world.crates.get(e.id); f.world.dropCrate(e.id); if (m) { snd(e.kind === 'container' ? 'container' : 'crate', e.x, e.y); fx.puff(e.x, 0.5, e.y, 14, { c: e.kind === 'container' ? [0x2f6d86, 0x1f4d60] : [0xa9713c, 0x74471f, 0xc48a4e], v: 3, up: 3.4, s: 0.17, life: 1.1 }); } break; }
      case 'mine': { const m = b.mines.find((q) => q.id === e.id); if (m) snd('mine', m.x, m.y); break; }
      case 'status': {
        const p = views[e.side].group.position;
        if (e.kind === 'net') { this.number(e.side, 0, 'n-ctl', L('GEFANGEN', 'CAUGHT')); snd('caught', p.x, p.z); }
        else if (e.kind === 'slow') { this.number(e.side, 0, 'n-ctl', L('VEREIST', 'ICED')); snd('ice', p.x, p.z); }
        else if (e.kind === 'stun') { this.number(e.side, 0, 'n-ctl', L('KURZSCHLUSS', 'SHORTED')); snd('stun', p.x, p.z); }
        else if (e.kind === 'dodge') { snd('dodge', p.x, p.z); this.number(e.side, 0, 'n-block', L('AUSGEWICHEN', 'DODGED')); views[e.side].hop = 1; fx.puff(p.x, 0.1, p.z, 6, { c: 0xcfc9b4, v: 2, s: 0.08, up: 0.8 }); }
        else if (e.kind === 'retreat') { snd('dodge', p.x, p.z, { vol: 0.6 }); views[e.side].hop = 0.5; fx.sparks(p.x, 0.4, p.z, 6); fx.puff(p.x, 0.1, p.z, 7, { c: 0xcfc9b4, v: 2.4, s: 0.1, up: 0.8 }); }
        else if (e.kind === 'charge') { const s = b.bots[e.side]; views[e.side].tiltZ += 0.14; fx.puff(p.x - Math.cos(s.a) * 0.6, 0.1, p.z - Math.sin(s.a) * 0.6, 10, { c: 0xb7b39f, dir: s.a + Math.PI, spread: 0.9, v: 3.4, s: 0.13, up: 1, life: 0.6, grow: 0.8 }); }
        else if (e.kind === 'shieldUp') { snd('shield', p.x, p.z); fx.ring(p.x, p.z, 1.4, VOLT, 0.35); }
        else if (e.kind === 'shieldDown') { snd('shieldDown', p.x, p.z); fx.puff(p.x, 0.7, p.z, 14, { c: [VOLT, 0xffffff], v: 4, up: 2.5, s: 0.08, glow: 1 }); }
        break;
      }
      case 'ram': { snd('ram', e.x, e.y, { vol: Math.min(1.15, 0.6 + e.force * 0.05) }); fx.sparks(e.x, 0.4, e.y, 10); fx.ring(e.x, e.y, 0.9, 0xffffff, 0.2, 0.3); f.shake += Math.min(0.4, e.force * 0.035); buzz(15); break; }
      case 'tide': { f.world.breakRing(e.ring); audio.play('tide'); f.shake += 0.5; const n = 26; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; fx.puff(Math.cos(a) * (5.2 - e.ring), 0, Math.sin(a) * (8 - e.ring), 2, { c: 0xe6fbf4, v: 1.4, up: 4.5, s: 0.14, life: 0.8 }); } break; }
      case 'dead': {
        const p = views[e.side].group.position, view = views[e.side]; audio.setMood('off'); audio.hush(); snd('dead', p.x, p.z); buzz([40, 30, 90]); f.slow = 0.22; f.slowT = 1.15; f.shake += 0.8; f.stop = 0.12;
        fx.boom(p.x, p.z, 1.6); fx.flash(p.x, 0.6, p.z, 1.9, 0xffffff, 0.2); fx.ring(p.x, p.z, 4, 0xffe0a0, 0.6);
        for (const q of view.parts) if (!q.broken) { q.group.getWorldPosition(v); const g = partIconGroup(q.id, q.star); g.position.copy(v); fx.toss(g, Math.random() * 6.28, 5.5); }
        fx.puff(p.x, 0.5, p.z, 26, { c: [view.paint.main, view.paint.dark, 0x3a4143], v: 5, up: 6, s: 0.2, life: 1.8 });
        const husk = new Kit().box(0.9, 0.22, 0.7, 0, 0.12, 0, 0x24292b, { c: 0.05, rz: 0.08 }).box(0.3, 0.2, 0.3, 0.1, 0.28, 0.1, HOT, { glow: 0.5 }).mesh(shared); husk.position.copy(p); husk.rotation.y = view.group.rotation.y; f.fx.group.add(husk); view.group.visible = false; break;
      }
    }
    f.hooks.onEvent(e, b);
  }

  /** Wetter sichtbar machen: Regen, Schnee, Glut, Nebelbänke, Magnetringe. */
  private sky(f: FightState, dt: number) {
    const w = f.b.weather, { fx } = f, c = this.camLook, at = () => [c.x + (Math.random() - 0.5) * 11, c.z + (Math.random() - 0.5) * 15] as const;
    const drops = (rate: number, y: number, o: Parameters<Fx['puff']>[4]) => { for (let n = rate * dt + Math.random(); n >= 1; n--) { const [x, z] = at(); fx.puff(x, y, z, 1, o); } };
    if (w === 'regen' || w === 'springflut') { const k = w === 'regen' ? 90 : 35; drops(k, 4, { c: 0xbfe2ea, v: 0.2, up: -13, s: 0.045, life: 0.3, g: 0 }); drops(k * 0.4, 0.05, { c: 0xe6fbf4, v: 0.8, up: 1.4, s: 0.04, life: 0.2 }); }
    else if (w === 'eis') drops(34, 3.2, { c: 0xffffff, v: 0.5, up: -1.6, s: 0.065, life: 1.8, g: 0 });
    else if (w === 'hitze') drops(16, 0.1, { c: [0xffc060, 0xff8a30], v: 0.3, up: 1.6, s: 0.05, life: 1.2, g: -0.4, glow: 1 });
    else if (w === 'magnet') { f.skyT -= dt; if (f.skyT <= 0) { f.skyT = 0.75; fx.ring(0, 0, 2.6, 0xd9a0ff, 0.7); fx.ring(0, 0, 1.1, 0xffffff, 0.5); } }
    else if (w === 'nebel') {
      if (!f.banks.length) for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(8 + (i % 3) * 2, 6 + (i % 2) * 2).rotateX(-Math.PI / 2), fxMat(0xe3ecea, 0.55, false, haze())); m.position.set((i % 2 ? 1 : -1) * (1.5 + (i % 3)), 1 + i * 0.12, -6 + i * 2.4); fx.group.add(m); f.banks.push(m); }
      f.banks.forEach((m, i) => { m.position.x += dt * (i % 2 ? 0.35 : -0.28); if (Math.abs(m.position.x) > 6) m.position.x *= -0.98; });
    }
  }
  /** Bildpunkt über einem Bot, für das Namensschild. */
  tag(side: 0 | 1): { x: number; y: number } {
    const p = this.fight!.views[side].group.position.clone(); p.y = 1.75; p.project(this.cam); return { x: ((p.x + 1) / 2) * this.cssW, y: ((1 - p.y) / 2) * this.cssH };
  }

  private projectiles(dt: number) {
    const f = this.fight!, { b, fx } = f; const seen = new Set<number>();
    for (const s of b.shots) {
      seen.add(s.id); let o = f.shots.get(s.id);
      if (!o) {
        const g = new THREE.Group(); const z = 1 + (s.star - 1) * 0.22;
        const bx = (w: number, h: number, d: number, c: number, glow: number) => new Kit().box(w, h, d, 0, 0, 0, c, { glow }).mesh(shared);
        if (s.kind === 'gun') g.add(s.dmg > 5 && f.views[s.side].part(s.mount)?.id !== 'nagler' ? bx(0.32, 0.15, 0.15, 0xffe08a, 1) : bx(0.3, 0.055, 0.055, 0xffe9b0, 0.9));
        else if (s.kind === 'frost') g.add(new Kit().add(new THREE.IcosahedronGeometry(0.17, 0), ICE, 0.7).mesh(shared));
        else if (s.kind === 'harpoon') g.add(new Kit().cyl(0.035, 0.6, 0, 0, 0, 0xd9dfd8, { axis: 'x', seg: 5 }).add(new THREE.ConeGeometry(0.1, 0.22, 4).rotateZ(-Math.PI / 2).translate(0.36, 0, 0), 0x8b979c).mesh(shared));
        else if (s.kind === 'net') { const k = new Kit(); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.ball(0.07, 0, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0xf2b632, { seg: 6 }); } for (let i = 0; i < 3; i++) k.box(0.03, 0.6, 0.03, 0, 0, 0, 0xeaffd8, { rx: (i * Math.PI) / 3 }); g.add(k.mesh(shared)); }
        else if (s.kind === 'rocket') g.add(new Kit().cyl(0.06, 0.32, 0, 0, 0, 0xe9dfc4, { axis: 'x', seg: 6 }).add(new THREE.ConeGeometry(0.06, 0.14, 6).rotateZ(-Math.PI / 2).translate(0.22, 0, 0), 0xc23b2a).box(0.06, 0.02, 0.24, -0.14, 0, 0, 0xc23b2a).box(0.05, 0.08, 0.08, -0.18, 0, 0, HOT, { glow: 1 }).mesh(shared));
        else { g.add(new Kit().ball(0.17, 0, 0, 0, 0x2e3639, { seg: 8 }).ball(0.08, -0.12, 0, 0, HOT, { glow: 1, seg: 6 }).mesh(shared)); fx.marker(s.tx, s.ty, s.radius, TEAM[s.side], s.t0); audio.play('whistle', { pan: this.panAt(s.tx, s.ty), delay: Math.max(0, s.t0 / this.speed - 0.6) }); }
        g.scale.setScalar(z); fx.group.add(g); f.shots.set(s.id, (o = g));
      }
      const k = f.acc; let y = 0.55;
      if (s.kind === 'shell') { const q = Math.min(1, (s.t + k) / s.t0); o.position.set(s.x + (s.tx - s.x) * q, 0.9 + Math.sin(q * Math.PI) * 3.6 - q * 0.8, s.y + (s.ty - s.y) * q); if (Math.random() < dt * 40) fx.smoke(o.position.x, o.position.y, o.position.z, 1, 0x8c8a80, 0.07); }
      else { o.position.set(s.x + s.vx * k, y, s.y + s.vy * k); o.rotation.y = -Math.atan2(s.vy, s.vx); if (s.kind === 'net') o.rotation.x += dt * 9; if (s.kind === 'rocket' && Math.random() < dt * 45) fx.puff(o.position.x, y, o.position.z, 1, { c: [0xffc060, 0xd8d4c6, 0xd8d4c6], v: 0.4, up: 0.5, s: 0.1, g: -0.5, life: 0.45, grow: 0.5 }); }
    }
    for (const [id, o] of f.shots) if (!seen.has(id)) { o.removeFromParent(); f.shots.delete(id); }
    seen.clear();
    for (const m of b.mines) {
      seen.add(m.id); let o = f.mines.get(m.id);
      if (!o) { const k = new Kit().ball(0.24, 0, 0.14, 0, 0x2e3639, { seg: 10 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.cyl(0.035, 0.12, Math.cos(a) * 0.24, 0.2, Math.sin(a) * 0.24, 0x8b979c, { seg: 5 }); } k.cyl(0.07, 0.07, 0, 0.38, 0, TEAM[m.side], { glow: 1, seg: 6 }); o = k.mesh(shared); fx.group.add(o); f.mines.set(m.id, o); }
      const s = m.arm > 0 ? 1.3 - m.arm * 0.6 : 1 + Math.sin(this.t * 10) * 0.05; o.position.set(m.x, 0, m.y); o.scale.setScalar(s);
    }
    for (const [id, o] of f.mines) if (!seen.has(id)) { o.removeFromParent(); f.mines.delete(id); }
  }

  // ---------- Bildschleife ----------
  /** Kamera so stellen, dass ein Punkt in der freien Fläche über der Bedienung liegt. */
  private frame(look: THREE.Vector3, dist: number, tilt: number, side: number, dt: number, snap: number) {
    const mid = (this.view.top + this.view.bottom) / 2, off = (mid - 0.5) * 2;
    const half = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)) * dist;
    const pos = new THREE.Vector3(Math.sin(side) * Math.cos(tilt), Math.sin(tilt), Math.cos(side) * Math.cos(tilt)).multiplyScalar(dist).add(look);
    const k = this.camInit ? 1 - Math.exp(-dt * snap) : 1; this.camInit = true;
    this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
    this.cam.position.copy(this.camPos); this.cam.lookAt(this.camLook);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.cam.quaternion); this.cam.position.addScaledVector(up, off * half);
    this.cam.updateMatrixWorld();
  }

  update(dt: number) {
    this.t += dt;
    const f = this.fight;
    if (f) this.updateFight(f, dt); else this.updateShop(dt);
  }

  private updateShop(dt: number) {
    this.shop.update(dt); const v = this.shopBot;
    if (Math.abs(this.yawVel) > 0.01) { if (this.yawIdle < 3.95) this.yaw += this.yawVel * dt; this.yawVel *= Math.exp(-dt * 4); }
    this.yawIdle -= dt; if (this.yawIdle < 0) { let d = -0.62 + Math.sin(this.t * 0.32) * 0.35 - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 1.4); }
    this.shop.table.rotation.y = this.yaw; this.arc.rotation.y = this.yaw;
    for (const o of this.arc.children) ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (o.userData.op as number) * (0.85 + Math.sin(this.t * 5) * 0.15);
    if (v) { this.pop = Math.max(0, this.pop - dt * 3); v.hop = this.pop; v.animate(dt); }
    const span = (this.view.bottom - this.view.top) * this.cssH, need = 2.95;
    const viewH = Math.max((need * this.cssH) / span, (3.55 / this.cssW) * this.cssH);
    this.frame(new THREE.Vector3(0, 0.5, 0), viewH / 2 / Math.tan(THREE.MathUtils.degToRad(15)), 0.4, 0, dt, 8);
    this.pipe.render(this.shop.scene, this.cam);
  }

  /** Dauergeräusche und Dichte der Musik folgen dem Kampf. */
  private hum(f: FightState) {
    const { b } = f; if (b.result || f.ended) { audio.hush(); return; }
    b.bots.forEach((s, i) => {
      const side = i as 0 | 1; if (f.dummy && side) return;
      audio.motor(side, s.driveId, f.intro > 0 ? 0 : Math.hypot(s.vx, s.vy) + (s.dash > 0 ? 2 : 0), this.panAt(s.x, s.y));
      if (s.wet && !f.wet[side]) audio.play('splash', { pan: this.panAt(s.x, s.y) }); f.wet[side] = s.wet;
    });
    audio.saw(f.intro > 0 ? 0 : f.sawT > 0 ? 1 : b.bots.some((s) => s.parts.some((q) => q.def.kind === 'saw' && !q.broken)) ? 0.5 : 0);
    const least = Math.min(...b.bots.map((s) => s.hp / s.maxHp));
    audio.setHeat(f.intro > 0 ? 0 : b.ring > 0 || least < 0.25 ? 3 : least < 0.6 ? 2 : 1);
  }

  private updateFight(f: FightState, dt: number) {
    const { b, views, fx } = f;
    if (this.paused) { audio.hush(); this.pipe.render(f.world.scene, this.cam); return; }
    let sim = 0;
    if (f.intro > 0) { f.intro -= dt; if (f.intro <= 0) audio.play('start'); }
    else if (!b.result && b.time < f.limit) {
      if (f.stop > 0) f.stop -= dt; else sim = dt * this.speed;
    }
    if (f.slowT > 0) f.slowT -= dt;
    const vis = f.slowT > 0 && b.result ? dt * 0.3 : dt * (sim ? this.speed : 1);
    f.acc += sim;
    while (f.acc >= DT && !b.result) {
      f.prev = [0, 1].map((i) => ({ x: b.bots[i].x, y: b.bots[i].y, a: b.bots[i].a })) as [Pose, Pose];
      b.events.length = 0; b.step(); f.acc -= DT;
      for (const e of [...b.events]) this.handle(e);
    }
    if (b.result) f.acc = 0;
    const k = b.result || sim === 0 ? 1 : f.acc / DT;
    const t = b.time, nextTide = b.tideStart + b.ring * TIDE_STEP;
    f.world.warnRing(!f.dummy && b.ring < MAX_RINGS && t > nextTide - 1.2);
    b.bots.forEach((s, i) => {
      const p = f.prev[i]; const x = p.x + (s.x - p.x) * k, y = p.y + (s.y - p.y) * k, a = lerpA(p.a, s.a, k), v = views[i];
      if (!v.group.visible) return;
      v.sync(s, x, y, a, vis, s.parts.some((q) => q.def.kind === 'saw' && !q.broken && q.cd > 0));
      const sp = Math.hypot(s.vx + s.ex, s.vy + s.ey), lat = Math.abs(-(s.vx + s.ex) * Math.sin(a) + (s.vy + s.ey) * Math.cos(a));
      const c = Math.cos(a), n = Math.sin(a);
      if (sim && (lat > 1.6 || s.dash > 0) && !s.wet && s.driveId !== 'beine' && s.driveId !== 'kissen') for (const o of [-1, 1]) fx.skidMark(x - c * 0.35 - n * o * 0.45, y - n * 0.35 + c * o * 0.45, Math.atan2(s.vy + s.ey, s.vx + s.ex), 0.14, 0.22);
      if (sim && sp > 2.4 && Math.random() < vis * 16) fx.puff(x - c * 0.6, 0.08, y - n * 0.6, 1, { c: s.driveId === 'kissen' ? 0xdff6f2 : 0xb7b39f, v: 0.7, up: 0.9, s: 0.1, life: 0.5, g: 0, grow: 0.8 });
      for (const q of s.parts) if (q.worn && Math.random() < vis * 7) { v.muzzle(q.mount, SMOKE); fx.smoke(SMOKE.x, SMOKE.y, SMOKE.z, 1, undefined, 0.08); }
      const frac = s.hp / s.maxHp;
      if (frac < 0.5 && Math.random() < vis * (frac < 0.25 ? 13 : 5)) fx.smoke(x, 0.8, y, 1, undefined, 0.11);
      if (s.burn > 0 && Math.random() < vis * 26) fx.puff(x + (Math.random() - 0.5) * 0.7, 0.55, y + (Math.random() - 0.5) * 0.7, 1, { c: [0xffd070, 0xff8a20], v: 0.3, up: 1.4, s: 0.12, g: -2, glow: 1, life: 0.4 });
      if (s.dash > 0) for (const q of v.parts) if (q.id === 'nitro' && !q.broken) { const m = v.muzzle(q.mount); fx.puff(m.x, m.y, m.z, 2, { c: [0xfff0a0, 0xff9a30, 0x6fd0ff], dir: a + (isRoof(q.mount) ? 3.14 : MOUNT_ANGLE[q.mount]), spread: 0.3, v: 5, up: 0.4, s: 0.14, glow: 1, life: 0.22, g: 0 }); }
      if (s.wet && Math.random() < vis * 30) fx.puff(x + (Math.random() - 0.5) * 1.4, 0, y + (Math.random() - 0.5) * 1.4, 1, { c: 0xe6fbf4, v: 1, up: 3, s: 0.12 });
      if (s.stun > 0.4 && Math.random() < vis * 20) fx.sparks(x, 1, y, 2, undefined, [VOLT, 0xffffff]);
      const na = f.numAcc[i as 0 | 1]; na.t += vis; if (na.v >= 1 && na.t > 0.42) { this.number(i as 0 | 1, na.v, i === 0 ? 'n-own' : 'n-small'); na.v = 0; na.t = 0; }
    });
    f.sawT -= vis; this.hum(f);
    this.projectiles(vis); this.sky(f, vis);
    const [hw, hh] = b.safe(); fx.update(vis, (x, z) => Math.abs(x) > hw || Math.abs(z) > hh);
    f.world.update(vis);
    // Kamera hält beide Bots im Bild und kippt am Ende zum Sieger.
    const A = b.bots[0], B = b.bots[1]; const look = new THREE.Vector3((A.x + B.x) / 2, 0.3, (A.y + B.y) / 2); let ext: number, tilt = 0.98, side = 0;
    const asp = this.cam.aspect, span = this.view.bottom - this.view.top;
    ext = Math.max((Math.abs(A.x - B.x) + 3.6) / asp, (Math.abs(A.y - B.y) * 0.84 + 4) / span, 9.5);
    if (f.intro > 0.4 && !f.dummy) { ext = 7.8; const s = f.intro > 0.95 ? B : A; look.set(s.x, -0.2, s.y); tilt = 0.6; side = f.intro > 0.95 ? 0.5 : -0.5; }
    look.x *= 0.75;
    if (b.result && !f.dummy) { const win = b.result.winner; f.endT += dt; if (f.endT > 0.9 && win >= 0) { const s = b.bots[win as 0 | 1]; look.set(s.x, 0.5, s.y); ext = Math.max(5.5, 3.4 / span); tilt = 0.55; side = Math.sin(f.endT * 0.4) * 0.5; } }
    this.frame(look, ext / 2 / Math.tan(THREE.MathUtils.degToRad(15)), tilt, side, dt, f.intro > 0 ? 5 : b.result ? 3 : 4);
    f.shake = Math.min(0.9, f.shake * Math.exp(-dt * 7)); if (f.shake > 0.01) { this.cam.position.x += (Math.random() - 0.5) * f.shake * 0.7; this.cam.position.y += (Math.random() - 0.5) * f.shake * 0.7; }
    const g = this.pipe.grade; const mood = MOOD[b.weather], tn = f.world.theme.tint; g.uTint.value.setRGB(tn[0] * mood[0], tn[1] * mood[1], tn[2] * mood[2]); g.uSat.value = f.slowT > 0 && b.result ? 0.55 : mood[3];
    this.pipe.render(f.world.scene, this.cam);
    f.hooks.onHud(b);
    if (!f.ended && (b.result ? f.endT > 2.1 || (f.dummy && (f.endT += dt) > 1.4) : b.time >= f.limit)) { f.ended = true; audio.hush(); f.hooks.onEnd(b); }
  }
}

export function specKey(s: BotSpec): string {
  return s.chassis + s.level + LEVEL_MOUNTS[s.level].map((m) => (s.mounts[m] ? s.mounts[m]!.id + s.mounts[m]!.star : '-')).join() + (s.drive ? s.drive.id + s.drive.star : '-');
}
