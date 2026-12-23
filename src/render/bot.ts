import * as THREE from 'three';
import { SWIVEL, botRadius, effectiveParts, mountOffset, type BotState } from '../sim/battle';
import { MOUNT_ANGLE, PARTS, isRoof, type BotSpec, type Mount } from '../sim/parts';
import { Kit, decal, stencilTexture } from './kit';
import { fxMat, solid } from './material';
import { BLACK, BONE, DARK, FAM_COLOR, GOLD, ICE, IRON, PALE, RUBBER, STEEL, VOLT, makePart, type PartView } from './partModels';

export interface Paint { main: number; dark: number; number: string; eye: number }

interface DriveView { root: THREE.Group; lift: number; update(dt: number, fwd: number, side: number, turn: number, w: { x: number; z: number; a: number }): void }

export function makeDrive(id: string, star: number, r: number, mat: THREE.Material): DriveView {
  const root = new THREE.Group();
  const trim = star >= 3 ? GOLD : STEEL, tg = star >= 4 ? 0.5 : 0;
  const s = r / 0.71;
  if (id === 'raeder' || id === 'rallye') {
    const slick = id === 'rallye', R = (slick ? 0.27 + star * 0.012 : 0.23) * s, W = (slick ? 0.27 + star * 0.02 : 0.17) * s;
    const wheels: THREE.Mesh[] = [];
    for (const [x, z] of [[0.42, -0.5], [0.42, 0.5], [-0.42, -0.5], [-0.42, 0.5]]) {
      const k = new Kit().cyl(R, W, 0, 0, 0, RUBBER, { axis: 'z', seg: 12 });
      const o = Math.sign(z);
      k.cyl(R * 0.58, W + 0.03, 0, 0, 0, slick ? FAM_COLOR.raffinerie : IRON, { axis: 'z', seg: 8 }).cyl(R * 0.22, W + 0.07, 0, 0, 0, trim, { axis: 'z', seg: 6, glow: tg });
      if (!slick) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(0.07, 0.05, W + 0.01, Math.cos(a) * R, Math.sin(a) * R, 0, BLACK, { rz: a + Math.PI / 2 }); }
      else for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.box(R * 0.9, 0.05, 0.02, Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3, o * (W / 2 + 0.02), BONE, { rz: a }); }
      const m = k.mesh(mat); m.position.set(x * s, R, z * s * (slick ? 1.04 : 1)); wheels.push(m); root.add(m);
    }
    root.add(new Kit().box(0.94 * s, 0.07, 0.12, 0, R, 0, DARK).box(0.08, 0.07, 0.9 * s, 0.42 * s, R, 0, DARK).box(0.08, 0.07, 0.9 * s, -0.42 * s, R, 0, DARK).mesh(mat));
    return { root, lift: R * 0.95, update(dt, fwd, _s, turn) { wheels.forEach((w, i) => { w.rotation.order = 'YXZ'; w.rotation.z -= (fwd * dt) / R; if (i < 2) w.rotation.y += (-turn * 0.35 - w.rotation.y) * Math.min(1, dt * 10); }); } };
  }
  if (id === 'ketten') {
    const L = 1.22 * s, H = 0.32 + star * 0.012, W = 0.24 * s, N = 16;
    const lug = new Kit().box(0.13, 0.05, W + 0.03, 0, 0, 0, BLACK).geometry();
    const sets: THREE.InstancedMesh[] = []; const phase = [0, 0];
    const k = new Kit();
    for (const o of [-1, 1]) {
      const z = o * 0.5 * s;
      k.box(L - H, H - 0.04, W * 0.9, 0, H / 2 + 0.02, z, RUBBER);
      for (const x of [-1, 1]) k.cyl(H / 2 - 0.01, W * 0.9, x * (L - H) / 2, H / 2 + 0.02, z, RUBBER, { axis: 'z', seg: 10 }).cyl(H * 0.3, W + 0.05, x * (L - H) / 2, H / 2 + 0.02, z, trim, { axis: 'z', seg: 8, glow: tg });
      for (const x of [-0.16, 0.16]) k.cyl(H * 0.22, W + 0.05, x * s, H * 0.42, z, IRON, { axis: 'z', seg: 8 });
      k.box(L * 0.72, 0.05, W + 0.04, 0, H + 0.075, z, FAM_COLOR.werft, { c: 0.015 });
      const im = new THREE.InstancedMesh(lug, mat, N); im.castShadow = true; im.frustumCulled = false; sets.push(im); root.add(im);
    }
    root.add(k.mesh(mat));
    const straight = L - H, per = 2 * straight + Math.PI * H, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    const place = () => sets.forEach((im, j) => {
      const z = (j ? 1 : -1) * 0.5 * s;
      for (let i = 0; i < N; i++) {
        let d = (((i / N) * per + phase[j]) % per + per) % per, x: number, y: number, a: number;
        const c = H / 2 + 0.02, R = H / 2 + 0.015;
        if (d < straight) { x = d - straight / 2; y = c + R; a = 0; }
        else if (d < straight + (Math.PI * H) / 2) { const t = (d - straight) / (H / 2); x = straight / 2 + Math.sin(t) * R; y = c + Math.cos(t) * R; a = -t; }
        else if (d < 2 * straight + (Math.PI * H) / 2) { d -= straight + (Math.PI * H) / 2; x = straight / 2 - d; y = c - R; a = Math.PI; }
        else { const t = (d - 2 * straight - (Math.PI * H) / 2) / (H / 2); x = -straight / 2 - Math.sin(t) * R; y = c - Math.cos(t) * R; a = Math.PI - t; }
        im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, 0, a)), one));
      }
      im.instanceMatrix.needsUpdate = true;
    });
    place();
    return { root, lift: 0.27, update(dt, fwd, _s, turn) { phase[0] += (fwd + turn * 0.6) * dt; phase[1] += (fwd - turn * 0.6) * dt; place(); } };
  }
  if (id === 'beine') {
    const hip = 0.34 + star * 0.01;
    const legs: { hip: THREE.Vector3; rest: THREE.Vector3; foot: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number; up: THREE.Mesh; lo: THREE.Mesh; set: number }[] = [];
    const xs = star >= 3 ? [0.44, 0, -0.44] : [0.42, -0.42];
    const upG = new Kit().box(0.13, 1, 0.13, 0, 0, 0, FAM_COLOR.fischerei, { c: 0.03 }).cyl(0.1, 0.16, 0, 0.5, 0, trim, { axis: 'z', seg: 8, glow: tg }).geometry();
    const loG = new Kit().box(0.09, 0.95, 0.1, 0, 0, 0, IRON).box(0.12, 0.3, 0.13, 0, 0.3, 0, FAM_COLOR.fischerei).add(new THREE.ConeGeometry(0.075, 0.2, 5), PALE, 0, new Kit().at(0, -0.44, 0, Math.PI)).geometry();
    xs.forEach((x, i) => { for (const o of [-1, 1]) {
      const up = new THREE.Mesh(upG, mat), lo = new THREE.Mesh(loG, mat); up.castShadow = lo.castShadow = true; root.add(up, lo);
      legs.push({ hip: new THREE.Vector3(x * s, hip, o * 0.34 * s), rest: new THREE.Vector3(x * 1.5 * s, 0, o * 0.86 * s), foot: new THREE.Vector3(NaN), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, up, lo, set: (i + (o > 0 ? 1 : 0)) % 2 });
    } });
    const tmp = new THREE.Vector3(), knee = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    const seg = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => { dir.subVectors(b, a); const l = dir.length(); m.position.copy(a).addScaledVector(dir, 0.5); m.quaternion.setFromUnitVectors(Y, dir.normalize()); m.scale.set(1, l, 1); };
    return {
      root, lift: hip - 0.03,
      update(dt, fwd, side, _t, w) {
        const c = Math.cos(w.a), n = Math.sin(w.a);
        const toW = (v: THREE.Vector3, o: THREE.Vector3) => o.set(w.x + v.x * c - v.z * n, v.y, w.z + v.x * n + v.z * c);
        const busy = [0, 0]; for (const l of legs) if (l.t < 1) busy[l.set]++;
        for (const l of legs) {
          tmp.copy(l.rest); tmp.x += fwd * 0.09; tmp.z += side * 0.09;
          toW(tmp, l.to);
          if (Number.isNaN(l.foot.x)) l.foot.copy(l.to);
          const d = l.foot.distanceTo(l.to);
          if (d > 1.6) { l.foot.copy(l.to); l.t = 1; }
          if (l.t >= 1 && d > 0.24 && !busy[1 - l.set]) { l.t = 0; l.from.copy(l.foot); busy[l.set]++; }
          if (l.t < 1) { l.t = Math.min(1, l.t + dt * 8); l.foot.lerpVectors(l.from, l.to, l.t); l.foot.y = Math.sin(l.t * Math.PI) * 0.22; }
          const dx = l.foot.x - w.x, dz = l.foot.z - w.z;
          const f = new THREE.Vector3(dx * c + dz * n, l.foot.y + 0.02, -dx * n + dz * c);
          knee.copy(l.hip).lerp(f, 0.5); knee.y = 0.62 + l.foot.y * 0.6;
          seg(l.up, l.hip, knee); seg(l.lo, f, knee);
        }
      },
    };
  }
  // Luftkissen
  const k = new Kit();
  k.add(new THREE.TorusGeometry(0.52 * s, 0.17, 8, 16).rotateX(Math.PI / 2).scale(1.16, 1, 1), RUBBER, 0, k.at(0, 0.16, 0));
  k.add(new THREE.TorusGeometry(0.52 * s, 0.05, 6, 16).rotateX(Math.PI / 2).scale(1.2, 1, 1), FAM_COLOR.umspannwerk, 0, k.at(0, 0.32, 0));
  k.add(new THREE.TorusGeometry(0.6 * s, 0.035, 4, 18).rotateX(Math.PI / 2).scale(1.14, 1, 1), VOLT, 0.9, k.at(0, 0.03, 0));
  if (star >= 2) for (const z of [-0.34, 0.34]) k.cyl(0.13, 0.08, -0.56 * s, 0.42, z * s, trim, { axis: 'x', glow: tg });
  const m = k.mesh(mat); root.add(m);
  let t = 0;
  return { root, lift: 0.3, update(dt, fwd, side) { t += dt; m.position.y = Math.sin(t * 5) * 0.025 + 0.03; root.rotation.x = side * 0.03; root.rotation.z = -fwd * 0.03; } };
}

const ROOF_Y: Record<string, number> = { keil: 0.46, klotz: 0.56, boje: 0.5, kutter: 0.44 };

function makeBody(spec: BotSpec, paint: Paint, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group(), k = new Kit(), P = paint.main, D = paint.dark, L = spec.level;
  const eye = (x: number, y: number, w: number, rz: number) => { k.box(0.05, 0.13, w + 0.1, x, y, 0, BLACK, { rz }); for (const z of [-1, 1]) k.box(0.05, 0.06, w * 0.3, x + 0.018, y + 0.005, z * w * 0.27, paint.eye, { rz, glow: 1 }); };
  const num = stencilTexture(paint.number, '#f6f1e4', 48, 28);
  const put = (x: number, y: number, z: number, w: number, rx: number, ry: number, rz: number) => { const d = decal(num, w, w * 0.58); d.rotation.set(rx, ry, rz, 'YXZ'); d.position.set(x, y, z); g.add(d); };
  if (spec.chassis === 'keil') {
    k.prism([[-0.62, 0.04], [0.6, 0.0], [0.72, 0.1], [0.3, 0.38], [0.12, 0.46], [-0.46, 0.46], [-0.62, 0.32]], 0.76, P, { bevel: 0.07 });
    k.prism([[-0.5, 0.0], [0.5, 0.0], [0.5, 0.12], [-0.5, 0.12]], 0.9, D); eye(0.34, 0.355, 0.44, 0.62);
    k.box(0.3, 0.04, 0.5, -0.3, 0.475, 0, D); for (const z of [-0.15, 0, 0.15]) k.box(0.26, 0.05, 0.05, -0.3, 0.485, z, BLACK);
    k.box(0.1, 0.1, 0.62, 0.68, 0.06, 0, IRON, { c: 0.02 }); for (const z of [-0.28, 0.28]) k.box(0.05, 0.05, 0.1, 0.72, 0.13, z, 0xfff3c0, { glow: 0.9 });
    put(-0.12, 0.25, 0.386, 0.36, 0, 0, 0); put(-0.12, 0.25, -0.386, 0.36, 0, Math.PI, 0);
  } else if (spec.chassis === 'klotz') {
    k.box(1.22, 0.42, 0.86, -0.02, 0.2, 0, P, { c: 0.05 }).box(0.5, 0.18, 0.7, -0.28, 0.48, 0, P, { c: 0.05 }).box(0.46, 0.1, 0.76, 0.28, 0.44, 0, D, { c: 0.03 }).box(1.3, 0.1, 0.92, -0.02, 0.04, 0, D);
    eye(0.6, 0.29, 0.5, 0); k.box(0.06, 0.12, 0.7, 0.62, 0.1, 0, IRON); for (let i = 0; i < 6; i++) k.box(0.03, 0.1, 0.05, 0.66, 0.1, -0.27 + i * 0.108, BLACK);
    for (const z of [-0.36, 0.36]) k.cyl(0.055, 0.34, -0.52, 0.56, z, IRON, { seg: 8 }).cyl(0.04, 0.02, -0.52, 0.735, z, BLACK, { seg: 8 });
    for (let i = 0; i < 4; i++) for (const z of [-0.435, 0.435]) k.box(0.05, 0.05, 0.02, -0.5 + i * 0.32, 0.34, z, STEEL);
    put(0, 0.21, 0.436, 0.42, 0, 0, 0); put(0, 0.21, -0.436, 0.42, 0, Math.PI, 0);
  } else if (spec.chassis === 'boje') {
    k.cyl(0.62, 0.24, 0, 0.14, 0, P, { r2: 0.6, seg: 16 }).cyl(0.605, 0.08, 0, 0.14, 0, BONE, { r2: 0.63, seg: 16 }).cyl(0.6, 0.16, 0, 0.33, 0, P, { r2: 0.42, seg: 16 }).cyl(0.4, 0.08, 0, 0.44, 0, D, { r2: 0.36, seg: 12 });
    eye(0.53, 0.32, 0.34, 0.75); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; k.cyl(0.03, 0.05, Math.cos(a) * 0.52, 0.27, Math.sin(a) * 0.52, STEEL, { seg: 6 }); }
    k.cyl(0.02, 0.36, -0.34, 0.56, 0.2, IRON, { seg: 5 }).ball(0.05, -0.34, 0.76, 0.2, 0xff4a3a, { glow: 0.9, seg: 6 });
    put(-0.42, 0.372, 0, 0.3, -0.75, -Math.PI / 2, 0);
  } else {
    const hull = (y: number, h: number, sc: number, c: number, glow = 0) => { const sh = new THREE.Shape([[-0.62, -0.38], [0.2, -0.42], [0.56, -0.22], [0.78, 0], [0.56, 0.22], [0.2, 0.42], [-0.62, 0.38]].map(([x, z]) => new THREE.Vector2(x * sc, z * sc))); k.add(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), c, glow, k.at(0, y, 0)); };
    hull(-0.02, 0.14, 0.92, D); hull(0.12, 0.06, 0.98, BONE); hull(0.18, 0.18, 1, P); hull(0.36, 0.03, 0.86, 0x9b6b3d);
    k.box(0.3, 0.24, 0.42, -0.36, 0.5, 0, BONE, { c: 0.04 }).box(0.36, 0.04, 0.48, -0.36, 0.64, 0, P).box(0.04, 0.1, 0.34, -0.2, 0.52, 0, BLACK); for (const z of [-0.09, 0.09]) k.box(0.04, 0.05, 0.1, -0.185, 0.525, z, paint.eye, { glow: 1 });
    for (const z of [-0.27, 0.27]) k.cyl(0.035, 0.1, 0.42, 0.42, z * 0.7, IRON, { seg: 6 }); k.cyl(0.02, 0.4, -0.5, 0.82, 0, IRON, { seg: 5 });
    for (const x of [-0.42, 0, 0.3]) for (const z of [-0.42, 0.42]) k.ring(0.075, 0.03, x, 0.24, z * (x > 0.2 ? 0.92 : 0.97), BLACK, { axis: 'z', seg: 10 });
    put(0.52, 0.27, 0.3, 0.26, 0, 0.55, 0); put(0.52, 0.27, -0.3, 0.26, 0, Math.PI - 0.55, 0);
  }
  // Ausbau: jeder Rahmen wird sichtbar größer und voller.
  if (L >= 2) k.box(0.16, 0.12, 0.62, -0.6, 0.12, 0, IRON, { c: 0.03 });
  if (L >= 3) for (const z of [-1, 1]) k.box(0.7, 0.07, 0.07, -0.02, 0.02, z * 0.5, GOLD);
  if (L >= 4) for (const z of [-1, 1]) for (let i = 0; i < 3; i++) k.box(0.14, 0.07, 0.075, -0.24 + i * 0.22, 0.02, z * 0.502, BLACK);
  if (L >= 5) { k.box(0.1, 0.28, 0.06, -0.62, 0.5, -0.3, IRON).box(0.1, 0.28, 0.06, -0.62, 0.5, 0.3, IRON).box(0.24, 0.05, 0.92, -0.66, 0.66, 0, P); }
  g.add(k.mesh(mat));
  return g;
}

export interface MountedView { mount: Mount; id: string; star: number; view: PartView; group: THREE.Group; kick: number; broken: boolean; pop: number; flash: number }

/** Sichtbarer Bot. Liest nur Zustände, kennt keine Regeln. */
export class BotView {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly parts: MountedView[] = [];
  readonly drive: DriveView;
  readonly mat = solid();
  readonly r: number;
  readonly scale: number;
  private shield: THREE.Mesh; private shieldRim: THREE.Mesh; private net: THREE.LineSegments; private ice: THREE.Mesh;
  private ring: THREE.Mesh;
  flash = 0; tiltX = 0; tiltZ = 0; hop = 0; private time = Math.random() * 9; netT = 0; private prev = { x: 0, z: 0, a: 0, set: false };
  shieldPulse = 0;

  constructor(readonly spec: BotSpec, readonly paint: Paint, teamColor: number | null) {
    this.r = botRadius(spec.level); this.scale = this.r / 0.71;
    this.drive = makeDrive(spec.drive?.id ?? 'raeder', spec.drive?.star ?? 1, this.r, this.mat);
    const b = makeBody(spec, paint, this.mat); b.scale.setScalar(this.scale);
    this.body.position.y = this.drive.lift; this.body.add(b);
    this.group.add(this.drive.root, this.body);
    for (const p of effectiveParts(spec)) this.attach(p.mount, p.id, p.star);
    const dome = new THREE.IcosahedronGeometry(this.r * 1.55, 2); dome.scale(1, 0.8, 1);
    this.shield = new THREE.Mesh(dome, fxMat(VOLT, 0.13)); this.shield.position.y = 0.4;
    this.shieldRim = new THREE.Mesh(new THREE.IcosahedronGeometry(this.r * 1.56, 1).scale(1, 0.8, 1), fxMat(VOLT, 0.35)); (this.shieldRim.material as THREE.MeshBasicMaterial).wireframe = true; this.shieldRim.position.y = 0.4;
    const ng = new THREE.WireframeGeometry(new THREE.SphereGeometry(this.r * 1.35, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2));
    this.net = new THREE.LineSegments(ng, fxMat(0xeaffd8, 1, false) as unknown as THREE.LineBasicMaterial); this.net.position.y = 0.05;
    this.ice = new THREE.Mesh(new THREE.RingGeometry(this.r * 0.7, this.r * 1.35, 10).rotateX(-Math.PI / 2), fxMat(ICE, 0.5)); this.ice.position.y = 0.03;
    this.shield.visible = this.shieldRim.visible = this.net.visible = this.ice.visible = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(this.r * 1.28, this.r * 1.4, 28).rotateX(-Math.PI / 2), fxMat(teamColor ?? 0xffffff, 0.75, false)); this.ring.position.y = 0.025; this.ring.visible = teamColor !== null;
    this.group.add(this.shield, this.shieldRim, this.net, this.ice, this.ring);
  }

  /** Lokale Position eines Montageplatzes (auch leer). */
  mountPoint(m: Mount): THREE.Vector3 {
    const [f, s] = mountOffset(m, this.r);
    const y = m === 'roof' ? ROOF_Y[this.spec.chassis] * this.scale : m === 'roof2' ? (ROOF_Y[this.spec.chassis] + (this.spec.chassis === 'kutter' ? 0.2 : 0.06)) * this.scale : 0.24 * this.scale;
    const k = m === 'left' || m === 'right' ? 0.72 : m === 'front' ? 1 : 0.95;
    return new THREE.Vector3(f * k, y, s * k);
  }

  private attach(mount: Mount, id: string, star: number) {
    const roof = isRoof(mount);
    const view = makePart(id, star, roof);
    const group = new THREE.Group();
    group.position.copy(this.mountPoint(mount)); group.rotation.y = -MOUNT_ANGLE[mount];
    group.scale.setScalar(roof ? 1.02 : 0.95);
    // Seitlich liegt das Sägeblatt flach und ragt weiter heraus.
    if (id === 'saege' && (mount === 'left' || mount === 'right')) { view.pivot.rotation.x = Math.PI / 2; view.root.scale.setScalar(1.18); }
    group.add(view.root); this.body.add(group);
    group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = this.mat; });
    this.parts.push({ mount, id, star, view, group, kick: 0, broken: false, pop: 0, flash: 0 });
  }
  part(m: Mount) { return this.parts.find((p) => p.mount === m); }
  muzzle(m: Mount, out = new THREE.Vector3()): THREE.Vector3 {
    const p = this.part(m);
    if (!p) return out.copy(this.group.position).setY(0.5);
    out.copy(p.view.muzzle); return p.view.pivot.localToWorld(out);
  }
  setHighlight(team: number | null) { this.ring.visible = team !== null; if (team !== null) (this.ring.material as THREE.MeshBasicMaterial).color.set(team); }

  place(x: number, z: number, a: number) { this.group.position.x = x; this.group.position.z = z; this.group.rotation.y = -a; }

  /** Übernimmt den Simulationszustand. */
  sync(b: BotState, x: number, z: number, a: number, dt: number, spinBoost = false) {
    this.place(x, z, a);
    for (const p of this.parts) {
      const q = b.parts.find((s) => s.mount === p.mount); if (!q) continue;
      const rel = q.aim - (isRoof(p.mount) ? 0 : MOUNT_ANGLE[p.mount]);
      // Seitlich Montiertes schwenkt nur ein Stück, sonst dreht es sich in den eigenen Rumpf.
      const side = p.mount === 'left' || p.mount === 'right', flat = p.id === 'saege' && side, swing = SWIVEL.has(q.def.kind) && !isRoof(p.mount);
      const lim = isRoof(p.mount) ? Math.PI : flat ? 0 : swing ? 2.05 : p.id === 'saege' || p.id === 'hammer' ? 0.45 : 0.85;
      const turn = Math.atan2(Math.sin(rel), Math.cos(rel));
      const shown = THREE.MathUtils.clamp(turn, -lim, lim);
      p.view.pivot.rotation.y = -shown;
      p.view.pivot.rotation.x = (flat ? Math.PI / 2 : 0) + (q.worn ? 0.28 : 0);
      // Weit ausgeschwenkte Waffen rücken nach außen, damit sie am Rumpf vorbeikommen.
      p.view.root.position.x = swing ? Math.min(1, Math.max(0, Math.abs(shown) - 0.5)) * 0.24 : 0;
      if (q.broken && !p.broken) { p.broken = true; p.group.visible = false; }
      if (!q.broken && p.broken) { p.broken = false; p.group.visible = true; p.pop = 1; }
    }
    this.shield.visible = this.shieldRim.visible = b.shield > 0;
    this.net.visible = b.net > 0; this.ice.visible = b.slow > 0;
    this.group.position.y += ((b.wet ? -0.32 : 0) - this.group.position.y) * Math.min(1, dt * 6);
    this.animate(dt, spinBoost);
  }

  animate(dt: number, fast = false) {
    this.time += dt;
    const { x, z } = this.group.position, a = -this.group.rotation.y;
    if (!this.prev.set) this.prev = { x, z, a, set: true };
    const k = dt > 0 ? 1 / dt : 0, vx = (x - this.prev.x) * k, vz = (z - this.prev.z) * k;
    let da = a - this.prev.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const fwd = vx * Math.cos(a) + vz * Math.sin(a), side = -vx * Math.sin(a) + vz * Math.cos(a);
    this.prev = { x, z, a, set: true };
    if (Math.abs(fwd) < 30) this.drive.update(dt, fwd, side, da * k * 0.35, { x, z, a });
    const bob = Math.sin(this.time * 9) * 0.008 * (1 + Math.min(2, Math.abs(fwd)));
    this.hop = Math.max(0, this.hop - dt * 4);
    this.body.position.y = this.drive.lift + bob + Math.sin(this.hop * Math.PI) * 0.3;
    this.tiltX *= Math.exp(-dt * 9); this.tiltZ *= Math.exp(-dt * 9);
    this.body.rotation.x = this.tiltX + THREE.MathUtils.clamp(side * 0.02, -0.12, 0.12); this.body.rotation.z = this.tiltZ + THREE.MathUtils.clamp(fwd * 0.012, -0.1, 0.1);
    this.flash = Math.max(0, this.flash - dt * 6);
    const u = this.mat.userData.u; u.uFlash.value = this.flash > 0.55 ? 0.28 : 0;
    for (const p of this.parts) {
      p.kick = Math.max(0, p.kick - dt * 5.5);
      const hammer = p.id === 'hammer' || p.id === 'feder';
      if (p.view.recoil) p.view.recoil.position.x = hammer ? Math.sin(p.kick * Math.PI) * 0.42 : -p.kick * 0.14;
      if (p.view.spin) p.view.spin.rotation[p.view.spinAxis] -= dt * (fast ? 26 : 7);
      if (p.pop > 0) { p.pop = Math.max(0, p.pop - dt * 4); }
      const base = isRoof(p.mount) ? 1.02 : 0.95; p.group.scale.setScalar(base * (1 + Math.sin(p.pop * Math.PI) * 0.35));
    }
    if (this.shield.visible) { this.shieldRim.rotation.y += dt * 0.6; this.shieldPulse = Math.max(0, this.shieldPulse - dt * 4); (this.shield.material as THREE.MeshBasicMaterial).opacity = 0.12 + this.shieldPulse * 0.3; }
  }

  dispose() {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    this.group.removeFromParent();
  }
}

/** Nur das Teil, für Karten und Bank. */
export function partIconGroup(id: string, star: number): THREE.Group {
  const g = new THREE.Group();
  if (PARTS[id].kind === 'drive') { const d = makeDrive(id, star, 0.71, solid()); d.update(0.001, 0, 0, 0, { x: 0, z: 0, a: 0 }); g.add(d.root); }
  else g.add(makePart(id, star, false).root);
  return g;
}
