import * as THREE from 'three';
import { fxMat, solid } from './material';

const MAX = 420;
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; life: number; max: number; g: number; grow: number; spin: number; glow: number; c: THREE.Color; drag: number }

/** Alle kurzlebigen Effekte: Würfelpartikel, Strahlen, Ringe, Trümmer, Reifenspuren. */
export class Fx {
  readonly group = new THREE.Group();
  private im: THREE.InstancedMesh; private ps: P[] = []; private glowAttr: THREE.InstancedBufferAttribute;
  private temps: { o: THREE.Object3D; t: number; max: number; f: (k: number, o: THREE.Object3D) => void }[] = [];
  private debris: { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; t: number }[] = [];
  private skid: THREE.InstancedMesh; private si = 0;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private sc = new THREE.Vector3();

  constructor() {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    this.glowAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); g.setAttribute('glow', this.glowAttr);
    this.im = new THREE.InstancedMesh(g, solid({ wear: 0 }), MAX); this.im.frustumCulled = false; this.im.count = 0; this.im.castShadow = false;
    this.im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(this.im);
    this.skid = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fxMat(0x101618, 0.3, false), 500); this.skid.count = 0; this.skid.frustumCulled = false; this.skid.renderOrder = -1; this.group.add(this.skid);
  }

  puff(x: number, y: number, z: number, n: number, o: { c: number | number[]; v?: number; up?: number; s?: number; life?: number; g?: number; grow?: number; glow?: number; dir?: number; spread?: number; drag?: number }) {
    for (let i = 0; i < n; i++) {
      if (this.ps.length >= MAX) this.ps.shift();
      const a = o.dir !== undefined ? o.dir + (Math.random() - 0.5) * (o.spread ?? 1) : Math.random() * Math.PI * 2;
      const v = (o.v ?? 2) * (0.4 + Math.random() * 0.8), cs = Array.isArray(o.c) ? o.c[Math.floor(Math.random() * o.c.length)] : o.c;
      const life = (o.life ?? 0.5) * (0.6 + Math.random() * 0.7);
      this.ps.push({ x, y, z, vx: Math.cos(a) * v, vy: (o.up ?? 2) * (0.3 + Math.random()), vz: Math.sin(a) * v, s: (o.s ?? 0.09) * (0.7 + Math.random() * 0.7), life, max: life, g: o.g ?? 9, grow: o.grow ?? 0, spin: Math.random() * 9, glow: o.glow ?? 0, c: new THREE.Color(cs), drag: o.drag ?? 1 });
    }
  }
  sparks(x: number, y: number, z: number, n: number, dir?: number, c: number | number[] = [0xffe08a, 0xffb347, 0xffffff]) { this.puff(x, y, z, n, { c, v: 5, up: 3, s: 0.055, life: 0.35, glow: 1, dir, spread: 1.6, g: 12 }); }
  smoke(x: number, y: number, z: number, n: number, c: number | number[] = [0x3c4244, 0x565d5e, 0x2a2f31], s = 0.16) { this.puff(x, y, z, n, { c, v: 0.7, up: 1.4, s, life: 0.9, g: -0.6, grow: 0.7, drag: 2 }); }

  temp(o: THREE.Object3D, max: number, f: (k: number, o: THREE.Object3D) => void) { this.group.add(o); this.temps.push({ o, t: 0, max, f }); f(0, o); }

  beam(a: THREE.Vector3, b: THREE.Vector3, color: number, w: number, dur: number) {
    const l = a.distanceTo(b), g = new THREE.Group();
    const inner = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), fxMat(0xffffff, 1)), outer = new THREE.Mesh(inner.geometry, fxMat(color, 0.85));
    inner.scale.set(w * 0.45, w * 0.45, l); outer.scale.set(w, w, l); g.add(inner, outer); g.position.copy(a).lerp(b, 0.5); g.lookAt(b);
    this.temp(g, dur, (k) => { const s = 1 - k; inner.scale.x = inner.scale.y = w * 0.45 * s; outer.scale.x = outer.scale.y = w * (1 + k) * s; (outer.material as THREE.MeshBasicMaterial).opacity = 0.85 * s; });
  }
  bolt(a: THREE.Vector3, b: THREE.Vector3, color: number, w: number) {
    let p = a.clone(); const n = 6; for (let i = 1; i <= n; i++) { const q = a.clone().lerp(b, i / n); if (i < n) q.add(new THREE.Vector3((Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.45, (Math.random() - 0.5) * 0.55)); this.beam(p, q, color, w, 0.16); p = q; }
  }
  ring(x: number, z: number, r: number, color: number, dur = 0.4, y = 0.06) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 26).rotateX(-Math.PI / 2), fxMat(color, 0.9)); m.position.set(x, y, z);
    this.temp(m, dur, (k, o) => { const s = r * (0.25 + 0.75 * Math.sqrt(k)); o.scale.set(s, 1, s); (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); });
  }
  flash(x: number, y: number, z: number, r: number, color: number, dur = 0.14) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), fxMat(color, 1)); m.position.set(x, y, z);
    this.temp(m, dur, (k, o) => { o.scale.setScalar(0.6 + k * 0.7); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
  }
  boom(x: number, z: number, r: number) {
    this.flash(x, 0.4, z, r * 0.75, 0xffd27a, 0.16); this.ring(x, z, r * 1.25, 0xffb15a, 0.38);
    const n = Math.round(9 + r * 9);
    this.puff(x, 0.3, z, n, { c: [0xffe59a, 0xff9a2e, 0xe2491a], v: r * 3, up: 3.4, s: 0.13 + r * 0.03, life: 0.42, glow: 0.9, g: 5 });
    this.smoke(x, 0.35, z, Math.round(n * 0.6), undefined, 0.17 + r * 0.05);
  }
  /** Bodenmarkierung für Mörser. */
  marker(x: number, z: number, r: number, color: number, dur: number) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 24).rotateX(-Math.PI / 2), fxMat(color, 0.8, false)); m.position.set(x, 0.04, z);
    const d = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), fxMat(color, 0.25, false)); m.add(d); m.scale.setScalar(r);
    this.temp(m, dur, (k) => { d.scale.setScalar(Math.max(0.01, k)); });
  }
  /** Lässt ein abgerissenes Teil davonfliegen. */
  toss(o: THREE.Object3D, a: number, v = 4) {
    this.group.add(o); this.debris.push({ o, v: new THREE.Vector3(Math.cos(a) * v, 4.5 + Math.random() * 2, Math.sin(a) * v), w: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14), t: 0 });
  }
  skidMark(x: number, z: number, a: number, w: number, l: number) {
    this.m4.compose(this.v.set(x, 0.015, z), this.q.setFromEuler(this.e.set(0, -a, 0)), this.sc.set(l, 1, w));
    this.skid.setMatrixAt(this.si, this.m4); this.si = (this.si + 1) % 500; this.skid.count = Math.min(500, Math.max(this.skid.count, this.si)); this.skid.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, inWater: (x: number, z: number) => boolean) {
    const keep: P[] = [];
    let i = 0;
    for (const p of this.ps) {
      p.life -= dt; if (p.life <= 0) continue;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.04 && p.g > 0 && !inWater(p.x, p.z)) { p.y = 0.04; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      const k = p.life / p.max, s = p.s * (p.grow ? 1 + p.grow * (1 - k) * 2 : 1) * Math.min(1, k * 2.2);
      this.im.setMatrixAt(i, this.m4.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.spin + p.life * 5, p.spin, 0)), this.sc.set(s, s, s)));
      this.im.setColorAt(i, p.c); this.glowAttr.setX(i, p.glow * k); i++; keep.push(p);
    }
    this.ps = keep; this.im.count = i; this.im.instanceMatrix.needsUpdate = true; this.im.instanceColor!.needsUpdate = true; this.glowAttr.needsUpdate = true;
    this.temps = this.temps.filter((t) => { t.t += dt; const k = t.t / t.max; if (k >= 1) { t.o.removeFromParent(); t.o.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); return false; } t.f(k, t.o); return true; });
    for (const d of this.debris) {
      if (d.t > 12) continue;
      d.t += dt; d.v.y -= 14 * dt; d.o.position.addScaledVector(d.v, dt);
      const wet = inWater(d.o.position.x, d.o.position.z), floor = wet ? -1.4 : 0.14;
      if (d.o.position.y < floor) { d.o.position.y = floor; if (d.v.y < -2) { d.v.y *= -0.4; this.puff(d.o.position.x, 0.1, d.o.position.z, 4, { c: 0x9aa5a0, v: 1.5, up: 1, s: 0.06 }); } else d.v.y = 0; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.55); }
      else { d.o.rotation.x += d.w.x * dt; d.o.rotation.y += d.w.y * dt; d.o.rotation.z += d.w.z * dt; }
    }
  }
}
