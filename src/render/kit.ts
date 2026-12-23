import * as THREE from 'three';
import { solid } from './material';

/** Baukasten: sammelt einfache Körper mit Farbe und verschmilzt sie zu einer Geometrie. */
export class Kit {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private glo: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  private static c = new THREE.Color();
  add(g: THREE.BufferGeometry, color: number, glow = 0, m?: THREE.Matrix4): this {
    const geo = g.index ? g.toNonIndexed() : g;
    const mat = this.stack[this.stack.length - 1].clone(); if (m) mat.multiply(m);
    const nm = new THREE.Matrix3().getNormalMatrix(mat);
    const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3();
    Kit.c.set(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(mat); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n as THREE.BufferAttribute, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(Kit.c.r, Kit.c.g, Kit.c.b); this.glo.push(glow);
    }
    return this;
  }
  at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): THREE.Matrix4 {
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
  }
  /** Quader mit gebrochenen oberen Kanten (c), Mitte bei x,y,z. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, o: { c?: number; glow?: number; rx?: number; ry?: number; rz?: number } = {}): this {
    const m = this.at(x, y, z, o.rx, o.ry, o.rz);
    if (!o.c) return this.add(new THREE.BoxGeometry(w, h, d), color, o.glow, m);
    const c = o.c, a = w / 2, b = h / 2;
    const s = new THREE.Shape([[-a, -b], [a, -b], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c]].map(([p, q]) => new THREE.Vector2(p, q)));
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: 0, bevelSegments: 1, steps: 1 }).translate(0, 0, -(d - 2 * c) / 2);
    return this.add(g, color, o.glow, m);
  }
  /** Zylinder, Achse wählbar. */
  cyl(r: number, h: number, x: number, y: number, z: number, color: number, o: { axis?: 'x' | 'y' | 'z'; r2?: number; seg?: number; glow?: number; rx?: number; ry?: number; rz?: number } = {}): this {
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 12);
    if (o.axis === 'x') g.rotateZ(-Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2);
    return this.add(g, color, o.glow, this.at(x, y, z, o.rx, o.ry, o.rz));
  }
  ball(r: number, x: number, y: number, z: number, color: number, o: { glow?: number; seg?: number; half?: boolean; sy?: number } = {}): this {
    const g = new THREE.SphereGeometry(r, o.seg ?? 12, Math.ceil((o.seg ?? 12) * 0.6), 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI);
    if (o.sy) g.scale(1, o.sy, 1);
    return this.add(g, color, o.glow, this.at(x, y, z));
  }
  ring(r: number, t: number, x: number, y: number, z: number, color: number, o: { axis?: 'x' | 'y' | 'z'; glow?: number; seg?: number } = {}): this {
    const g = new THREE.TorusGeometry(r, t, 6, o.seg ?? 14);
    if (o.axis === 'x') g.rotateY(Math.PI / 2); else if (o.axis === 'y') g.rotateX(Math.PI / 2);
    return this.add(g, color, o.glow, this.at(x, y, z));
  }
  /** Seitenprofil (x,y) über die Breite d gezogen, mit Fase. */
  prism(pts: [number, number][], d: number, color: number, o: { x?: number; y?: number; z?: number; bevel?: number; inset?: number; ry?: number; glow?: number } = {}): this {
    const b = o.bevel ?? 0;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: 0, bevelOffset: 0, bevelSegments: 1, steps: 1 }).translate(0, 0, -(d - 2 * b) / 2);
    return this.add(g, color, o.glow, this.at(o.x ?? 0, o.y ?? 0, o.z ?? 0, 0, o.ry ?? 0));
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glo, 1));
    return g;
  }
  mesh(mat: THREE.Material = shared): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = m.receiveShadow = true; return m;
  }
}

export const shared = solid();

/** Schreibt Schablonenschrift auf eine kleine Textur. */
export function stencilTexture(text: string, color = '#f4efe2', w = 64, h = 32): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.font = `900 ${h * 0.95}px "Big Shoulders Stencil", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  g.fillText(text, w / 2, h / 2 + 1, w - 2);
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  return t;
}
export function decal(tex: THREE.Texture, w: number, h: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(w, h);
  g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
  const m = solid({ map: tex, wear: 0 }); m.alphaTest = 0.5; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}
