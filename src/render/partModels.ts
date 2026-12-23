import * as THREE from 'three';
import { PARTS, type Family } from '../sim/parts';
import { Kit } from './kit';

export const STEEL = 0x8b979c, DARK = 0x2e3639, IRON = 0x566064, BLACK = 0x191d1f, PALE = 0xd9dfd8, GOLD = 0xf2b632, RUBBER = 0x24272a, BONE = 0xe9dfc4;
export const FAM_COLOR: Record<Family, number> = { werft: 0xb8402c, raffinerie: 0xe8871a, umspannwerk: 0x2f8fd6, fischerei: 0x2c9b74 };
export const HOT = 0xff7a1f, VOLT = 0x58e6ff, ICE = 0xb8f4ff;

export interface PartView {
  root: THREE.Group;
  /** Dreht sich zum Ziel. */
  pivot: THREE.Group;
  recoil: THREE.Object3D | null;
  spin: THREE.Object3D | null; spinAxis: 'x' | 'y' | 'z';
  muzzle: THREE.Vector3;
}

/**
 * Teile zeigen in lokales +X, Ursprung sitzt an der Montagefläche. Auf dem Dach steht das Teil auf
 * einem Drehkranz. Sterne bauen sichtbar an: Rohre, Zähne, Zellen, ab drei Sternen Messing.
 */
export function makePart(id: string, star: number, roof: boolean): PartView {
  const def = PARTS[id];
  const F = def.fam ? FAM_COLOR[def.fam] : 0xc9a63a;
  const trim = star >= 3 ? GOLD : STEEL;
  const tg = star >= 4 ? 0.55 : 0;
  const root = new THREE.Group(), pivot = new THREE.Group(); root.add(pivot);
  const k = new Kit(), r = new Kit(), s = new Kit();
  let spinPos: [number, number, number] | null = null; let spinAxis: 'x' | 'y' | 'z' = 'x';
  let muzzle = new THREE.Vector3(0.7, 0.05, 0); let hasRecoil = false;
  const barrels = (n: number): [number, number][] => n <= 1 ? [[0, 0]] : n === 2 ? [[0, -0.09], [0, 0.09]] : n === 3 ? [[0.08, 0], [-0.05, -0.1], [-0.05, 0.1]] : [[0.08, -0.09], [0.08, 0.09], [-0.08, -0.09], [-0.08, 0.09]];

  switch (def.kind) {
    case 'gun': {
      const nail = id === 'nagler';
      k.box(0.4, 0.27, 0.34, 0.16, 0, 0, F, { c: 0.05 }).box(0.16, 0.2, 0.2, 0.02, 0.17, 0, DARK, { c: 0.03 });
      if (nail) k.cyl(0.14, 0.12, 0.08, -0.02, 0.24, GOLD, { axis: 'z', seg: 10 }).box(0.1, 0.07, 0.1, 0.22, 0.16, 0.0, trim, { glow: tg });
      for (const [y, z] of barrels(nail ? star + 1 : star)) { r.cyl(nail ? 0.04 : 0.075, 0.42, 0.5, y, z, IRON, { axis: 'x', seg: 8 }).cyl(nail ? 0.055 : 0.1, 0.09, 0.7, y, z, trim, { axis: 'x', seg: 8, glow: tg }); }
      hasRecoil = true; muzzle.set(0.78, 0, 0); break;
    }
    case 'saw': {
      k.box(0.3, 0.2, 0.36, 0.1, 0, 0, F, { c: 0.04 }).box(0.36, 0.08, 0.07, 0.36, 0, 0.13, trim, { glow: tg }).box(0.36, 0.08, 0.07, 0.36, 0, -0.13, trim, { glow: tg });
      const R = 0.34 + star * 0.045, teeth = 10 + star * 2;
      const blade = (z: number) => {
        s.cyl(R, 0.045, 0, 0, z, 0xc4cdd0, { axis: 'z', seg: 18 }).cyl(R * 0.62, 0.055, 0, 0, z, 0x9aa5a9, { axis: 'z', seg: 14 }).cyl(0.1, 0.1, 0, 0, z, trim, { axis: 'z', seg: 8, glow: tg });
        for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2; s.add(new THREE.ConeGeometry(0.065, 0.13, 3), PALE, 0, k.at(Math.cos(a) * (R + 0.03), Math.sin(a) * (R + 0.03), z, 0, 0, a - Math.PI / 2 - 0.5)); }
      };
      if (star >= 2) { blade(-0.07); blade(0.07); } else blade(0);
      spinPos = [0.52, roof ? 0.12 : 0, 0]; spinAxis = 'z'; muzzle.set(0.8, 0, 0); break;
    }
    case 'laser': {
      k.box(0.44, 0.22, 0.26, 0.12, 0, 0, F, { c: 0.05 }).box(0.2, 0.08, 0.3, 0.04, 0.12, 0, DARK, { c: 0.02 });
      for (const [y, z] of barrels(star)) r.cyl(0.07, 0.34, 0.48, y, z, DARK, { axis: 'x', seg: 8 }).cyl(0.075, 0.05, 0.42, y, z, VOLT, { axis: 'x', seg: 8, glow: 0.9 }).cyl(0.075, 0.05, 0.53, y, z, VOLT, { axis: 'x', seg: 8, glow: 0.9 }).cyl(0.1, 0.07, 0.66, y, z, trim, { axis: 'x', seg: 8 }).cyl(0.06, 0.04, 0.7, y, z, VOLT, { axis: 'x', seg: 8, glow: 1 });
      hasRecoil = true; muzzle.set(0.74, 0, 0); break;
    }
    case 'flame': {
      k.cyl(0.15, 0.4, 0.04, 0.02, 0.15, F, { axis: 'x' }).cyl(0.15, 0.4, 0.04, 0.02, -0.15, star >= 2 ? F : BONE, { axis: 'x' }).box(0.12, 0.34, 0.36, 0.06, 0.02, 0, trim, { glow: tg });
      r.cyl(0.05, 0.4, 0.4, 0, 0, IRON, { axis: 'x', seg: 8 }).cyl(0.07, 0.14, 0.62, 0, 0, DARK, { axis: 'x', r2: 0.12 + star * 0.015, seg: 10 }).cyl(0.05, 0.05, 0.68, 0, 0, HOT, { axis: 'x', glow: 1, seg: 8 });
      muzzle.set(0.74, 0, 0); break;
    }
    case 'mortar': {
      k.box(0.36, 0.16, 0.44, 0.08, -0.06, 0, F, { c: 0.04 }).box(0.08, 0.3, 0.07, 0.12, 0.1, 0.18, trim, { glow: tg }).box(0.08, 0.3, 0.07, 0.12, 0.1, -0.18, trim, { glow: tg });
      const n = star >= 3 ? 2 : 1;
      for (let i = 0; i < n; i++) { const z = n === 1 ? 0 : i ? 0.11 : -0.11, R = n === 1 ? 0.13 + star * 0.015 : 0.105; r.cyl(R, 0.5, 0.2, 0.22, z, IRON, { rz: -0.75 }).cyl(R + 0.04, 0.1, 0.36, 0.4, z, F, { rz: -0.75 }).cyl(R - 0.03, 0.03, 0.4, 0.44, z, BLACK, { rz: -0.75 }); }
      hasRecoil = true; muzzle.set(0.42, 0.46, 0); break;
    }
    case 'tesla': {
      k.cyl(0.2, 0.12, 0.1, -0.06, 0, F).cyl(0.07, 0.42, 0.1, 0.16, 0, BONE, { seg: 8 });
      for (let i = 0; i < 2 + star; i++) k.ring(0.14 - i * 0.012, 0.03, 0.1, 0.04 + i * 0.085, 0, i % 2 ? trim : 0xb5672c, { axis: 'y' });
      k.ball(0.12 + star * 0.015, 0.1, 0.2 + star * 0.075, 0, VOLT, { glow: 0.95, seg: 10 });
      muzzle.set(0.1, 0.24 + star * 0.075, 0); break;
    }
    case 'hammer': {
      k.box(0.28, 0.3, 0.4, 0.06, 0, 0, F, { c: 0.05 }).cyl(0.1, 0.2, 0.22, 0, 0, trim, { axis: 'x', glow: tg });
      r.cyl(0.06, 0.4, 0.38, 0, 0, PALE, { axis: 'x', seg: 8 }).box(0.24, 0.34 + star * 0.05, 0.36 + star * 0.05, 0.64, 0, 0, IRON, { c: 0.05 }).box(0.06, 0.24, 0.26, 0.78, 0, 0, GOLD);
      hasRecoil = true; muzzle.set(0.85, 0, 0); break;
    }
    case 'frost': {
      k.box(0.4, 0.28, 0.34, 0.1, 0, 0, F, { c: 0.06 }).cyl(0.12, 0.24, 0.02, 0.2, 0, PALE).cyl(0.1, 0.04, 0.02, 0.33, 0, ICE, { glow: 0.6 });
      for (const [y, z] of barrels(Math.min(3, star))) r.cyl(0.08, 0.32, 0.44, y, z, PALE, { axis: 'x', r2: 0.13, seg: 8 }).cyl(0.09, 0.03, 0.6, y, z, ICE, { axis: 'x', glow: 0.9, seg: 8 });
      if (star >= 3) k.box(0.42, 0.05, 0.36, 0.1, 0.1, 0, trim, { glow: tg });
      hasRecoil = true; muzzle.set(0.64, 0, 0); break;
    }
    case 'harpoon': {
      k.box(0.34, 0.2, 0.24, 0.1, 0, 0, F, { c: 0.04 }).cyl(0.14, 0.16, 0.0, 0.0, 0.2, 0xb98b4e, { axis: 'z' }).cyl(0.16, 0.03, 0.0, 0.0, 0.29, trim, { axis: 'z', glow: tg }).cyl(0.16, 0.03, 0.0, 0.0, 0.11, trim, { axis: 'z', glow: tg });
      r.cyl(0.035, 0.56, 0.42, 0.02, 0, PALE, { axis: 'x', seg: 6 }).add(new THREE.ConeGeometry(0.1 + star * 0.012, 0.22, 4), STEEL, 0, k.at(0.78, 0.02, 0, 0, 0, -Math.PI / 2));
      for (const q of [-1, 1]) k.box(0.05, 0.05, 0.34, 0.3, 0.02, q * 0.12, IRON, { ry: q * 0.7 });
      hasRecoil = true; muzzle.set(0.8, 0.02, 0); break;
    }
    case 'rocket': {
      k.box(0.44, 0.3, 0.46, 0.08, 0.02, 0, F, { c: 0.04 }).box(0.08, 0.34, 0.5, -0.08, 0.02, 0, trim, { glow: tg });
      const n = star >= 3 ? 3 : 2;
      for (let y = 0; y < 2; y++) for (let z = 0; z < n; z++) { const zz = (z - (n - 1) / 2) * (0.38 / n), yy = y * 0.14 - 0.05; k.cyl(0.055, 0.03, 0.31, yy, zz, BLACK, { axis: 'x', seg: 8 }).add(new THREE.ConeGeometry(0.045, 0.1, 8), PALE, 0, k.at(0.35, yy, zz, 0, 0, -Math.PI / 2)); }
      muzzle.set(0.4, 0.02, 0); break;
    }
    case 'rail': {
      k.box(0.36, 0.26, 0.3, 0.02, 0, 0, F, { c: 0.05 }).box(0.16, 0.12, 0.34, -0.06, 0.14, 0, DARK, { c: 0.02 });
      r.box(0.86, 0.06, 0.07, 0.56, 0, 0.09, IRON).box(0.86, 0.06, 0.07, 0.56, 0, -0.09, IRON).box(0.8, 0.03, 0.06, 0.52, 0, 0, VOLT, { glow: 0.7 });
      for (let i = 0; i < 2 + star; i++) r.box(0.06, 0.14, 0.3, 0.26 + i * (0.6 / (1 + star)), 0, 0, trim, { glow: tg });
      hasRecoil = true; muzzle.set(1.0, 0, 0); break;
    }
    case 'net': {
      k.cyl(0.2, 0.34, 0.12, 0, 0, F, { axis: 'x' }).cyl(0.21, 0.06, 0.02, 0, 0, trim, { axis: 'x', glow: tg }).cyl(0.18, 0.08, 0.33, 0, 0, DARK, { axis: 'x', r2: 0.27 });
      const n = 4 + star; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; k.ball(0.05, 0.38, Math.cos(a) * 0.19, Math.sin(a) * 0.19, GOLD, { seg: 6 }); }
      k.ball(0.13, 0.32, 0, 0, 0xcfe8d6, { seg: 8 }); muzzle.set(0.45, 0, 0); break;
    }
    case 'mine': {
      k.box(0.26, 0.1, 0.5, 0.12, 0.12, 0, F).box(0.3, 0.08, 0.5, 0.14, -0.12, 0, F, { rz: -0.3 }).box(0.05, 0.3, 0.52, 0.0, 0, 0, trim, { glow: tg });
      const n = Math.min(3, star); for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 0.19; k.ball(0.1, 0.16, 0.0, z, DARK, { seg: 8 }).cyl(0.02, 0.05, 0.16, 0.11, z, 0xff4a3a, { glow: 0.9, seg: 6 }); }
      if (n === 1) k.ball(0.1, 0.05, 0.0, 0.17, DARK, { seg: 8 }); muzzle.set(0.4, -0.1, 0); break;
    }
    case 'nitro': {
      const n = star >= 3 ? 3 : 2;
      for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 0.22; k.cyl(0.11, 0.4, 0.04, 0.02, z, i % 2 ? BONE : F, { axis: 'x' }).cyl(0.08, 0.14, 0.32, 0.02, z, DARK, { axis: 'x', r2: 0.13 }).cyl(0.07, 0.03, 0.38, 0.02, z, HOT, { axis: 'x', glow: 0.8, seg: 8 }); }
      k.box(0.07, 0.28, 0.24 * n, 0.08, 0.02, 0, trim, { glow: tg }); muzzle.set(0.45, 0, 0); break;
    }
    case 'spring': {
      k.box(0.12, 0.34, 0.46, 0.0, 0, 0, F, { c: 0.03 });
      for (const z of [-0.14, 0.14]) { r.cyl(0.05, 0.36, 0.2, 0, z, IRON, { axis: 'x', seg: 8 }).cyl(0.16 + star * 0.012, 0.07, 0.42, 0, z, trim, { axis: 'x', glow: tg }); for (let i = 0; i < 4; i++) r.ring(0.09, 0.024, 0.12 + i * 0.07, 0, z, GOLD, { axis: 'x', seg: 10 }); }
      hasRecoil = true; muzzle.set(0.5, 0, 0); break;
    }
    case 'plate': {
      const w = 0.86 + star * 0.06, n = 5;
      k.box(0.14, 0.12, 0.5, 0.02, 0, 0, DARK);
      for (let i = 0; i < n; i++) k.box(i % 2 ? 0.1 : 0.12, 0.5 + star * 0.05, w / n + 0.02, i % 2 ? 0.15 : 0.1, 0.02, (i - 2) * (w / n), F);
      k.box(0.05, 0.08, w + 0.04, 0.2, 0.2, 0, star >= 2 ? trim : GOLD, { glow: tg }).box(0.05, 0.08, w + 0.04, 0.2, -0.14, 0, star >= 2 ? trim : BLACK, { glow: tg });
      if (star >= 3) for (const z of [-0.3, 0, 0.3]) k.add(new THREE.ConeGeometry(0.08, 0.2, 4), PALE, 0, k.at(0.32, 0.02, z, 0, 0, -Math.PI / 2));
      muzzle.set(0.2, 0, 0); break;
    }
    case 'shield': {
      k.cyl(0.24, 0.1, 0.08, -0.06, 0, F, { seg: 6 }).cyl(0.17, 0.12, 0.08, 0.04, 0, DARK, { seg: 6 });
      k.ball(0.17, 0.08, 0.1, 0, VOLT, { half: true, glow: 0.7 }); for (let i = 0; i < 2 + star; i++) { const a = (i / (2 + star)) * Math.PI * 2; k.box(0.05, 0.24, 0.05, 0.08 + Math.cos(a) * 0.21, 0.08, Math.sin(a) * 0.21, trim, { glow: tg }); }
      muzzle.set(0.1, 0.2, 0); break;
    }
    case 'crane': {
      k.box(0.24, 0.2, 0.28, 0.02, 0, 0, F, { c: 0.04 }).box(0.09, 0.62, 0.09, 0.0, 0.34, 0, GOLD);
      k.box(0.56, 0.08, 0.08, 0.2, 0.62, 0, GOLD, { rz: 0.12 }).box(0.14, 0.12, 0.14, -0.14, 0.58, 0, DARK).cyl(0.012, 0.26, 0.42, 0.5, 0, BLACK, { seg: 4 }).box(0.1, 0.08, 0.06, 0.42, 0.36, 0, trim, { glow: tg });
      for (let i = 1; i < star; i++) k.box(0.1, 0.1, 0.1, 0.12, 0.06 + i * 0.1, 0.16, STEEL);
      muzzle.set(0.42, 0.36, 0); break;
    }
    case 'trafo': {
      k.box(0.36, 0.34, 0.42, 0.1, 0.02, 0, F, { c: 0.03 }); for (let i = 0; i < 5; i++) k.box(0.4, 0.26, 0.03, 0.1, 0.02, -0.17 + i * 0.085, DARK);
      for (let i = 0; i < Math.min(4, star + 1); i++) { const z = (i - (Math.min(4, star + 1) - 1) / 2) * 0.12; k.cyl(0.045, 0.16, 0.1, 0.26, z, BONE, { seg: 8 }).ball(0.045, 0.1, 0.36, z, VOLT, { glow: 0.9, seg: 6 }); }
      k.box(0.03, 0.1, 0.12, 0.31, 0.04, 0, GOLD, { glow: 0.2 + tg }); muzzle.set(0.1, 0.35, 0); break;
    }
    case 'spikes': {
      const R = 0.3 + star * 0.02; k.ball(R, 0.12, 0.02, 0, F, { seg: 12 }).ball(R * 0.9, 0.17, -0.03, 0, BONE, { seg: 10 });
      const dirs = 22; for (let i = 0; i < dirs; i++) { const y = 1 - (i / (dirs - 1)) * 2, q = Math.sqrt(1 - y * y), a = i * 2.4, x = Math.cos(a) * q, z = Math.sin(a) * q; if (x < -0.3) continue; const d = new THREE.Vector3(x, y, z); const m = new THREE.Matrix4().compose(d.clone().multiplyScalar(R + 0.05).add(new THREE.Vector3(0.12, 0.02, 0)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(1, 1, 1)); k.add(new THREE.ConeGeometry(0.045, 0.18, 4), trim === STEEL ? PALE : trim, tg, m); }
      for (const z of [-0.14, 0.14]) k.ball(0.07, 0.34, 0.16, z, 0xffffff, { seg: 8 }).ball(0.04, 0.4, 0.17, z, BLACK, { seg: 6 });
      muzzle.set(0.4, 0, 0); break;
    }
    case 'drive': break;
  }
  if (roof) root.add(new Kit().cyl(0.23, 0.08, 0, 0.04, 0, DARK).cyl(0.16, 0.1, 0, 0.1, 0, IRON).mesh());
  pivot.add(k.mesh());
  let recoil: THREE.Object3D | null = null, spin: THREE.Object3D | null = null;
  const rm = r.mesh(); if ((rm.geometry.attributes.position?.count ?? 0) > 0) { pivot.add(rm); if (hasRecoil) recoil = rm; }
  if (spinPos) { spin = s.mesh(); spin.position.set(...spinPos); pivot.add(spin); }
  if (roof) { pivot.position.set(-0.08, 0.26, 0); }
  return { root, pivot, recoil, spin, spinAxis, muzzle };
}
