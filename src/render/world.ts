import * as THREE from 'three';
import { HALF_H, HALF_W, MAX_RINGS, type Crate } from '../sim/battle';
import { L } from '../i18n';
import { Kit, shared } from './kit';
import { solid } from './material';
import { BLACK, BONE, DARK, GOLD, IRON, STEEL } from './partModels';

export interface Theme {
  sun: number; sunI: number; sky: number; ground: number; hemi: number; dir: [number, number, number];
  deep: number; shallow: number; foam: number; deck: string; tint: [number, number, number]; lamps: boolean;
}
export const THEMES: Record<string, Theme> = {
  dock: { sun: 0xfff0d2, sunI: 3.1, sky: 0xcfe9ef, ground: 0x4d6a64, hemi: 1.5, dir: [-5, 10, 4], deep: 0x0c5160, shallow: 0x1c8088, foam: 0xbfeee4, deck: '#4d8079', tint: [1, 1, 1], lamps: false },
  tank: { sun: 0xffc98a, sunI: 3.3, sky: 0xf0cfae, ground: 0x6b5546, hemi: 1.35, dir: [6, 7, 3], deep: 0x33515a, shallow: 0x5f8280, foam: 0xffe3b8, deck: '#94785a', tint: [1.04, 0.99, 0.93], lamps: false },
  nacht: { sun: 0x9fc4ff, sunI: 1.7, sky: 0x6f8fc4, ground: 0x2b3350, hemi: 1.5, dir: [4, 10, -4], deep: 0x0a1b33, shallow: 0x17395a, foam: 0x7fb0d8, deck: '#4c5a75', tint: [0.96, 1, 1.08], lamps: true },
  werkstatt: { sun: 0xfff0d2, sunI: 3.0, sky: 0xd5e8ea, ground: 0x5a5a50, hemi: 1.5, dir: [-4, 8, 5], deep: 0x0c5160, shallow: 0x1c8088, foam: 0xbfeee4, deck: '#6f7a78', tint: [1, 1, 1], lamps: false },
};

function rnd(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

const PX = 30;
/** Bemaltes Stahldeck. Alles auf einer kleinen Leinwand, damit die Pixel zur Szene passen. */
function deckTexture(theme: Theme, id: string): THREE.CanvasTexture {
  const W = HALF_W * 2 * PX, H = HALF_H * 2 * PX, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!; const r = rnd(id.length * 971 + 5);
  g.fillStyle = theme.deck; g.fillRect(0, 0, W, H);
  // Platten, jede mit eigener Helligkeit
  for (let y = 0; y < H; y += PX * 2.5) for (let x = 0; x < W; x += PX * 3) {
    g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${r() * 0.07})` : `rgba(0,0,0,${r() * 0.12})`; g.fillRect(x, y, PX * 3, PX * 2.5);
    g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(x, y, PX * 3, 2); g.fillRect(x, y, 2, PX * 2.5);
    g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(x + 2, y + 2, PX * 3 - 2, 1);
    g.fillStyle = 'rgba(0,0,0,.4)'; for (const [a, b] of [[6, 6], [PX * 3 - 7, 6], [6, PX * 2.5 - 7], [PX * 3 - 7, PX * 2.5 - 7]]) g.fillRect(x + a, y + b, 3, 3);
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; g.fillRect(Math.floor(r() * W / 2) * 2, Math.floor(r() * H / 2) * 2, 2, 2); }
  // Rostnester
  for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, n = 8 + r() * 26; for (let j = 0; j < n; j++) { g.fillStyle = ['rgba(122,62,30,.55)', 'rgba(90,42,22,.5)', 'rgba(160,88,40,.4)'][Math.floor(r() * 3)]; g.fillRect(Math.floor((x + (r() - 0.5) * n * 1.6) / 2) * 2, Math.floor((y + (r() - 0.5) * n) / 2) * 2, 4, 2); } }
  // Reifenspuren
  g.strokeStyle = 'rgba(15,20,22,.2)'; g.lineWidth = 4; for (let i = 0; i < 7; i++) { g.beginPath(); const x = r() * W, y = r() * H; g.arc(x, y, 40 + r() * 80, r() * 6, r() * 6 + 1.2); g.stroke(); }
  // Mittellinie und Pfeile
  g.fillStyle = 'rgba(236,232,214,.62)';
  for (let y = PX * 3; y < H - PX * 3; y += PX) g.fillRect(W / 2 - 3, y, 6, PX * 0.55);
  for (const [y, d] of [[PX * 1.6, -1], [H - PX * 1.6, 1]]) for (const o of [0, 13]) { g.beginPath(); g.moveTo(W / 2 - 26, y + o * d); g.lineTo(W / 2, y + (o + 13) * d); g.lineTo(W / 2 + 26, y + o * d); g.lineTo(W / 2 + 26, y + (o - 7) * d); g.lineTo(W / 2, y + (o + 6) * d); g.lineTo(W / 2 - 26, y + (o - 7) * d); g.fill(); }
  g.save(); g.translate(PX * 1.55, H / 2); g.rotate(-Math.PI / 2); g.font = '900 34px "Big Shoulders Stencil"'; g.textAlign = 'center'; g.fillStyle = 'rgba(236,232,214,.4)'; g.fillText({ dock: 'DOCK 7', tank: L('KEIN FEUER', 'NO FLAMES'), nacht: L('STILLGELEGT', 'OUT OF ORDER') }[id] ?? '', 0, 10); g.restore();
  // Gitterroste
  for (const [x, y] of [[1.4, 1.8], [7.6, 1.8], [1.4, 13.2], [7.6, 13.2], [7.6, 7.5]]) { const a = (x - 0.45) * PX, b = (y - 0.4) * PX; g.fillStyle = '#20302f'; g.fillRect(a, b, 27, 24); g.fillStyle = '#5d6f6e'; for (let i = 0; i < 6; i++) g.fillRect(a + 2 + i * 4, b + 2, 2, 20); }
  // Warnkante
  const bw = 11; g.save(); g.beginPath(); g.rect(0, 0, W, H); g.rect(bw, H - bw, W - 2 * bw, -(H - 2 * bw)); g.clip(); g.fillStyle = '#e9b22c'; g.fillRect(0, 0, W, H); g.fillStyle = '#1d2224'; for (let i = -H; i < W + H; i += 30) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 15, 0); g.lineTo(i + 15 - H, H); g.lineTo(i - H, H); g.fill(); } g.restore();
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeWater(theme: Theme, size = 90): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { t: { value: 0 }, deep: { value: new THREE.Color(theme.deep) }, sh: { value: new THREE.Color(theme.shallow) }, foam: { value: new THREE.Color(theme.foam) }, box: { value: new THREE.Vector2(HALF_W, HALF_H) } },
    vertexShader: 'out vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `precision highp float; in vec3 w; layout(location=0) out highp vec4 c0; layout(location=1) out highp vec4 c1; uniform float t; uniform vec3 deep, sh, foam; uniform vec2 box;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){ vec2 p = floor(w.xz * 10.) / 10.; float tt = floor(t * 8.) / 8.;
 float a = n(p * vec2(.8, 1.7) + vec2(tt * .22, tt * .1)) + .5 * n(p * vec2(2.1, 3.9) - vec2(tt * .3, tt * .15));
 vec3 c = mix(deep, sh, smoothstep(.45, 1.05, a)); c = mix(c, foam, step(1.17, a) * .75);
 vec2 d = max(abs(p) - box, 0.); float e = length(d); c = mix(c, foam, step(e, .2 + .16 * sin(tt * 2. + p.x * 2. + p.y * 1.3)) * step(.001, e) * .8);
 c0 = vec4(c, 1.); c1 = vec4(.5, .9, .7, 0.); }`,
  });
  const w = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), m); w.position.y = -0.55; return w;
}

export function container(k: Kit, x: number, y: number, z: number, color: number, ry = 0, len = 3.6) {
  const w = 1.5, h = 1.5, q = new THREE.Color(color), dark = q.clone().multiplyScalar(0.72).getHex();
  const c = Math.cos(ry), s = Math.sin(ry); const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  k.box(len, h, w, x, y + h / 2, z, color, { ry });
  const n = Math.floor(len / 0.3);
  for (let i = 0; i < n; i++) { const lx = -len / 2 + 0.15 + (i + 0.5) * ((len - 0.3) / n); for (const o of [-1, 1]) { const [a, b] = at(lx, (o * w) / 2 + o * 0.02); k.box(0.12, h - 0.24, 0.06, a, y + h / 2, b, dark, { ry }); } }
  for (const lx of [-len / 2, len / 2]) for (const lz of [-w / 2, w / 2]) { const [a, b] = at(lx, lz); k.box(0.12, h + 0.04, 0.12, a, y + h / 2, b, dark, { ry }); }
  for (let i = 0; i < 4; i++) { const [a, b] = at(-len / 2 + 0.3 + i * ((len - 0.6) / 3), 0); k.box(0.1, 0.05, w - 0.1, a, y + h + 0.01, b, dark, { ry }); }
}

function crateMesh(c: Crate): THREE.Mesh {
  const k = new Kit(), s = c.s;
  if (c.kind === 'barrel') { k.cyl(0.32, 0.8, 0, 0.4, 0, 0xc23b2a, { seg: 12 }).cyl(0.335, 0.06, 0, 0.28, 0, 0x8a2519, { seg: 12 }).cyl(0.335, 0.06, 0, 0.55, 0, 0x8a2519, { seg: 12 }).cyl(0.325, 0.12, 0, 0.42, 0, GOLD, { seg: 12 }).cyl(0.06, 0.04, 0.12, 0.82, 0, BLACK, { seg: 6 }); }
  else if (c.kind === 'container') { container(k, 0, 0, 0, 0x2f6d86, 0, 1.7); }
  else {
    const W = 0xa9713c, D = 0x74471f; k.box(s * 0.9, s * 0.9, s * 0.9, 0, s * 0.45, 0, W);
    for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) k.box(s * 0.14, s * 0.98, s * 0.14, x * s * 0.43, s * 0.48, z * s * 0.43, D);
    for (const o of [-1, 1]) { k.box(s, s * 0.13, s * 0.06, 0, s * 0.92, o * s * 0.46, D).box(s * 0.06, s * 0.13, s, o * s * 0.46, s * 0.92, 0, D).box(s, s * 0.13, s * 0.06, 0, s * 0.07, o * s * 0.46, D).box(s * 1.12, s * 0.12, s * 0.05, 0, s * 0.48, o * s * 0.46, D, { rz: o * 0.78 }); }
    k.box(s * 0.86, s * 0.04, s * 0.1, 0, s * 0.92, 0, D);
  }
  const m = k.mesh(); m.position.set(c.x, 0, c.y); m.rotation.y = c.kind === 'container' ? 0 : (c.id * 1.7) % 0.5 - 0.25; return m;
}

/** Arena mit Dock, Hafenkulisse und Platten, die bei Flut wegbrechen. */
export class ArenaWorld {
  readonly scene = new THREE.Scene();
  readonly theme: Theme;
  private water: THREE.Mesh;
  private full: THREE.Mesh;
  private chunks: { m: THREE.Mesh; ring: number; delay: number; t: number; spin: THREE.Vector3 }[] = [];
  crates = new Map<number, THREE.Mesh>();
  private ring = 0; private warn = 0; private t = 0;
  private deckMat: THREE.MeshToonMaterial;
  private lampGlow: THREE.PointLight[] = [];

  constructor(id: string) {
    const th = (this.theme = THEMES[id]); const s = this.scene;
    s.add(new THREE.HemisphereLight(th.sky, th.ground, th.hemi));
    const sun = new THREE.DirectionalLight(th.sun, th.sunI); sun.position.set(...th.dir).multiplyScalar(2); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = -9; c.right = 9; c.top = 10; c.bottom = -10; c.near = 1; c.far = 50; sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.03; s.add(sun);
    this.water = makeWater(th); s.add(this.water);
    this.deckMat = solid({ map: deckTexture(th, id), wear: 0 });
    this.full = new THREE.Mesh(this.cells(() => true), this.deckMat); this.full.receiveShadow = true; s.add(this.full);
    s.add(this.props(id));
    if (th.lamps) for (const [x, z] of [[-4.6, -4], [4.6, 3.6]]) { const l = new THREE.PointLight(0xffb45a, 34, 9, 1.7); l.position.set(x * 0.86, 2.6, z); s.add(l); this.lampGlow.push(l); }
  }

  /** Deckplatten als Quader, UV passend zur Gesamttextur. */
  private cells(pick: (i: number, j: number) => boolean): THREE.BufferGeometry {
    const pos: number[] = [], nor: number[] = [], uv: number[] = []; const w = HALF_W * 2, h = HALF_H * 2;
    const quad = (p: number[][], n: number[], t: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n); uv.push(...t[i]); } };
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
      if (!pick(i, j)) continue;
      const x = i - HALF_W, z = j - HALF_H, u0 = i / w, u1 = (i + 1) / w, v0 = 1 - j / h, v1 = 1 - (j + 1) / h, b = -0.4;
      quad([[x, 0, z], [x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, 0, z]], [0, 1, 0], [[u0, v0], [u0, v1], [u1, v1], [u1, v0]]);
      const dk = [0.02, 0.5]; const flat = [dk, dk, dk, dk];
      if (!(j + 1 < h && pick(i, j + 1))) quad([[x, 0, z + 1], [x, b, z + 1], [x + 1, b, z + 1], [x + 1, 0, z + 1]], [0, 0, 1], flat);
      if (!(i > 0 && pick(i - 1, j))) quad([[x, 0, z], [x, b, z], [x, b, z + 1], [x, 0, z + 1]], [-1, 0, 0], flat);
      if (!(i + 1 < w && pick(i + 1, j))) quad([[x + 1, 0, z + 1], [x + 1, b, z + 1], [x + 1, b, z], [x + 1, 0, z]], [1, 0, 0], flat);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1)); return g;
  }

  private props(id: string): THREE.Object3D {
    const k = new Kit(), cols = [0xb5472f, 0x2f6d86, 0xd09a2c, 0x4f7d52, 0x8d8f86, 0x7d3b52];
    const r = rnd(id.length * 77 + 3);
    // Kaimauern links, rechts und hinten
    k.box(60, 1.4, 5, 0, -0.35, -11.6, 0x8b8a7c).box(60, 0.12, 0.4, 0, 0.36, -9.2, 0xb9b6a2);
    for (let i = 0; i < 9; i++) { const x = -16 + i * 4.1; container(k, x, 0.35, -11.4 - r(), cols[Math.floor(r() * 6)]); if (r() > 0.35) container(k, x + r() - 0.5, 1.85, -11.5, cols[Math.floor(r() * 6)]); }
    for (const o of [-1, 1]) {
      // Pfähle und Poller am Dockrand
      for (let i = 0; i < 6; i++) { const z = -7.4 + i * 2.96; k.cyl(0.16, 1.7, o * 4.86, -0.5, z, 0x5b4636, { seg: 8 }).cyl(0.2, 0.1, o * 4.86, 0.38, z, i % 2 ? BONE : GOLD, { seg: 8 }); }
      k.box(0.12, 0.16, 15.2, o * 4.62, -0.16, 0, 0x3a3f40);
      // Pontons mit Kram neben dem Dock
      k.box(2.6, 0.5, 5.4, o * 7.3, -0.5, o * 2.6, 0x6f6a5c); container(k, o * 7.3, -0.25, o * 3.4, cols[o > 0 ? 0 : 2], Math.PI / 2 + o * 0.06, 3);
      for (let i = 0; i < 4; i++) k.cyl(0.26, 0.6, o * (6.6 + (i % 2) * 0.62), 0.05, o * 2.6 - o * 1.4 - (i > 1 ? 0.6 * o : 0), [0xc23b2a, 0x2f6d86, GOLD, IRON][i], { seg: 10 });
      k.box(1.8, 0.4, 3, o * 7, -0.55, -o * 4.6, 0x6b5138); for (let i = 0; i < 5; i++) k.ring(0.22, 0.09, o * (6.6 + (i % 3) * 0.4), -0.28 + (i > 2 ? 0.16 : 0), -o * 4.6 + (i % 2) * 0.5, BLACK, { axis: 'y', seg: 10 });
    }
    // Bojen
    for (const [x, z, c] of [[-6.2, 7.6, 0xc23b2a], [6.4, 6.9, 0x4f7d52], [-6.1, -7, GOLD]]) k.cyl(0.34, 0.3, x, -0.42, z, c, { seg: 10 }).cyl(0.2, 0.6, x, 0, z, c, { r2: 0.08, seg: 8 }).ball(0.08, x, 0.36, z, 0xfff0b0, { glow: 0.8, seg: 6 });
    // Portalkran über der Kaimauer
    const Y = 0xdda52b; for (const x of [-7.4, -3.6]) for (const z of [-12.4, -10]) k.box(0.3, 7, 0.3, x, 3.6, z, Y);
    k.box(4.4, 0.4, 0.4, -5.5, 5.4, -10, Y).box(4.4, 0.4, 0.4, -5.5, 5.4, -12.4, Y).box(0.5, 0.45, 9, -5.5, 6.9, -9.2, Y).box(1, 0.9, 1.1, -5.5, 6.1, -8.2, BONE).box(0.9, 0.35, 0.06, -5.5, 6.2, -7.62, BLACK);
    k.cyl(0.03, 3, -5.5, 5.2, -5.6, BLACK, { seg: 4 }).box(0.5, 0.18, 0.4, -5.5, 3.7, -5.6, IRON);
    if (this.theme.lamps) for (const [x, z] of [[-4.95, -4], [4.95, 3.6]]) k.box(0.12, 3.2, 0.12, x, 1.4, z, DARK).box(0.7, 0.1, 0.24, x - Math.sign(x) * 0.3, 3, z, DARK).box(0.5, 0.05, 0.18, x - Math.sign(x) * 0.34, 2.93, z, 0xffd58a, { glow: 1 });
    if (id === 'tank') for (const [x, z] of [[8.6, -7], [11, -5], [-8.8, -5.6]]) k.cyl(1.5, 2.4, x, 0.6, z, BONE, { seg: 16 }).cyl(1.52, 0.3, x, 0.9, z, 0xc2562a, { seg: 16 }).cyl(1.5, 0.3, x, 1.95, z, STEEL, { r2: 0.3, seg: 16 });
    const m = k.mesh(shared); return m;
  }

  setCrates(list: Crate[]) { for (const c of list) { const m = crateMesh(c); this.crates.set(c.id, m); this.scene.add(m); } }
  dropCrate(id: number) { const m = this.crates.get(id); if (m) { m.removeFromParent(); m.geometry.dispose(); this.crates.delete(id); } }

  get ringNow() { return this.ring; }
  /** Bereitet die Bruchplatten vor und lässt einen Ring fallen. */
  breakRing(ring: number) {
    if (!this.chunks.length) {
      this.full.removeFromParent();
      const w = HALF_W * 2, h = HALF_H * 2, ringOf = (i: number, j: number) => Math.min(i, w - 1 - i, j, h - 1 - j);
      const core = new THREE.Mesh(this.cells((i, j) => ringOf(i, j) >= MAX_RINGS), this.deckMat); core.receiveShadow = true; this.scene.add(core);
      const r = rnd(99);
      for (let k = 0; k < MAX_RINGS; k++) {
        const groups = new Map<string, [number, number][]>();
        for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (ringOf(i, j) === k) { const hor = j === k || j === h - 1 - k; const key = hor ? `h${j}-${Math.floor(i / 3)}` : `v${i}-${Math.floor(j / 3)}`; if (!groups.has(key)) groups.set(key, []); groups.get(key)!.push([i, j]); }
        for (const cs of groups.values()) {
          const g = this.cells((i, j) => cs.some((c) => c[0] === i && c[1] === j)); g.computeBoundingBox(); const ctr = g.boundingBox!.getCenter(new THREE.Vector3()); g.translate(-ctr.x, 0, -ctr.z);
          const m = new THREE.Mesh(g, this.deckMat); m.position.set(ctr.x, 0, ctr.z); m.receiveShadow = true; this.scene.add(m);
          this.chunks.push({ m, ring: k + 1, delay: r() * 0.55, t: 0, spin: new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.4, r() - 0.5) });
        }
      }
    }
    this.ring = ring; this.warn = 0;
  }
  /** Kurz vor dem Bruch zittern die Platten. */
  warnRing(on: boolean) { this.warn = on ? 1 : 0; }

  update(dt: number) {
    this.t += dt;
    const u = (this.water.material as THREE.ShaderMaterial).uniforms; u.t.value = this.t;
    u.box.value.set(HALF_W - this.ring, HALF_H - this.ring);
    for (const c of this.chunks) {
      if (c.ring > this.ring) { c.m.position.y = this.warn && c.ring === this.ring + 1 ? Math.sin(this.t * 40 + c.delay * 20) * 0.025 : 0; continue; }
      c.t += dt; const q = c.t - c.delay; if (q <= 0 || !c.m.visible) continue;
      c.m.position.y = -Math.min(2.4, q * q * 3.2); c.m.rotation.set(c.spin.x * q, c.spin.y * q, c.spin.z * q); if (q > 1.1) c.m.visible = false;
    }
    this.lampGlow.forEach((l, i) => { l.intensity = 34 * (Math.sin(this.t * 13 + i * 4) > 0.985 ? 0.4 : 1); });
  }
  dispose() { this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); this.deckMat.map?.dispose(); }
}

/** Werkstatt: Drehteller auf der Kaikante, mit Werkbank, Containern und Hafenblick. */
export class Workshop {
  readonly scene = new THREE.Scene();
  readonly table = new THREE.Group();
  private water: THREE.Mesh; private t = 0; private hook = new THREE.Group();
  constructor() {
    const th = THEMES.werkstatt, s = this.scene;
    s.add(new THREE.HemisphereLight(th.sky, th.ground, th.hemi));
    const sun = new THREE.DirectionalLight(th.sun, th.sunI); sun.position.set(-6, 14, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const c = sun.shadow.camera; c.left = -6; c.right = 6; c.top = 6; c.bottom = -6; c.far = 40; sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.03; s.add(sun);
    this.water = makeWater(th); this.water.position.y = -1.2; (this.water.material as THREE.ShaderMaterial).uniforms.box.value.set(0, 0); s.add(this.water);
    const k = new Kit(); const r = rnd(41);
    // Kai aus Betonplatten
    for (let i = -4; i <= 4; i++) for (let j = -1; j <= 4; j++) { const v = 0.92 + r() * 0.14; k.box(1.58, 0.6, 1.58, i * 1.6, -0.32 - r() * 0.02, j * 1.6 - 0.4, new THREE.Color(0x87897d).multiplyScalar(v).getHex()); }
    k.box(15, 0.3, 0.3, 0, -0.02, -2.75, GOLD); for (let i = 0; i < 24; i++) k.box(0.3, 0.31, 0.31, -7 + i * 0.62, -0.02, -2.75, BLACK);
    for (const x of [-3.2, 3.2]) k.cyl(0.2, 0.5, x, 0.2, -2.3, DARK, { seg: 10 }).cyl(0.28, 0.12, x, 0.48, -2.3, IRON, { seg: 10 });
    container(k, -4, 0, -0.9, 0xb5472f, Math.PI / 2 - 0.12, 3.2); container(k, -4.2, 1.5, -1.1, 0x2f6d86, Math.PI / 2 + 0.05, 3.2);
    // Werkbank
    k.box(1.2, 0.1, 2.2, 3.7, 0.85, 0.2, 0x9b6b3d); for (const [x, z] of [[3.2, -0.8], [4.2, -0.8], [3.2, 1.2], [4.2, 1.2]]) k.box(0.1, 0.85, 0.1, x, 0.42, z, IRON);
    k.box(0.9, 0.55, 0.8, 3.7, 0.4, 0.7, 0xb5472f); for (let i = 0; i < 3; i++) k.box(0.05, 0.05, 0.4, 3.23, 0.24 + i * 0.17, 0.7, STEEL);
    k.box(0.3, 0.24, 0.24, 3.4, 1.02, -0.5, 0x2f6d86).cyl(0.05, 0.5, 3.75, 0.95, 0.2, STEEL, { axis: 'x', seg: 6 }).cyl(0.2, 0.05, 3.6, 0.93, 0.75, STEEL, { seg: 12 }).ball(0.07, 3.5, 1.2, -0.5, 0xff4a3a, { glow: 0.8, seg: 6 });
    for (let i = 0; i < 3; i++) k.ring(0.3, 0.12, -2.9, 0.12 + i * 0.22, 1.9, BLACK, { axis: 'y', seg: 12 });
    k.cyl(0.26, 0.7, 2.9, 0.35, -1.6, 0xc23b2a, { seg: 12 }).cyl(0.27, 0.06, 2.9, 0.5, -1.6, 0x8a2519, { seg: 12 });
    // Gegenufer und Himmel
    k.box(120, 40, 1, 0, 10, -30, 0xbfdde0, { glow: 0.55 }).box(120, 2.4, 1, 0, 1, -27, 0x5f7f78).box(9, 7, 1, -9, 2, -27.5, 0x6d8c86).box(5, 5, 1, 12, 2, -27.5, 0x6d8c86);
    k.box(70, 1.2, 4, 0, -0.9, -17, 0x7f8577); const cols = [0xb5472f, 0x2f6d86, 0xd09a2c, 0x4f7d52, 0x8d8f86];
    for (let i = 0; i < 9; i++) { container(k, -17 + i * 4.2, -0.3, -16.6, cols[Math.floor(r() * 5)]); if (r() > 0.4) container(k, -17 + i * 4.2, 1.2, -16.7, cols[Math.floor(r() * 5)]); }
    k.cyl(0.8, 5, 7.5, 2, -17.5, BONE, { r2: 0.55, seg: 12 }).cyl(0.72, 0.9, 7.5, 2.2, -17.5, 0xb5472f, { r2: 0.66, seg: 12 }).cyl(0.5, 0.7, 7.5, 4.9, -17.5, 0xfff0b0, { glow: 0.7, seg: 10 }).cyl(0.75, 0.5, 7.5, 5.5, -17.5, 0xb5472f, { r2: 0.1, seg: 12 });
    s.add(k.mesh(shared));
    const t = new Kit().cyl(1.75, 0.16, 0, 0.0, 0, DARK, { seg: 28 }).cyl(1.62, 0.18, 0, 0.02, 0, 0x6d787a, { seg: 28 });
    for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283; t.box(0.2, 0.05, 0.17, Math.cos(a) * 1.55, 0.1, Math.sin(a) * 1.55, i % 2 ? GOLD : BLACK, { ry: -a }); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; t.cyl(0.05, 0.03, Math.cos(a) * 1.2, 0.12, Math.sin(a) * 1.2, BLACK, { seg: 6 }); }
    this.table.add(t.mesh(shared)); s.add(this.table);
    this.hook.add(new Kit().cyl(0.03, 6, 0, 3.2, 0, BLACK, { seg: 4 }).box(0.42, 0.26, 0.26, 0, 0.15, 0, GOLD).ring(0.13, 0.04, 0, -0.1, 0, IRON, { axis: 'z', seg: 10 }).mesh(shared)); this.hook.position.set(1.9, 3.0, -1.4); s.add(this.hook);
  }
  update(dt: number) { this.t += dt; (this.water.material as THREE.ShaderMaterial).uniforms.t.value = this.t; this.hook.rotation.z = Math.sin(this.t * 0.9) * 0.035; this.hook.rotation.x = Math.sin(this.t * 0.7) * 0.03; }
}
