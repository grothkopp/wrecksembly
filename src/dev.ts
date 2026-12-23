import * as THREE from 'three';
import { Pipeline } from './render/pipeline';
import { ArenaWorld, Workshop } from './render/world';
import { BotView, partIconGroup } from './render/bot';
import { SHOP_PARTS } from './sim/parts';
import { TEST_ARENA } from './sim/arenas';
const q = new URLSearchParams(location.search), mode = q.get('m') ?? 'arena';
const pl = new Pipeline(document.getElementById('c') as HTMLCanvasElement); pl.resize(innerWidth, innerHeight);
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 80);
const p = (id: string, star = 1) => ({ uid: Math.random(), id, star });
const A = new BotView({ chassis: 'keil', level: 4, mounts: { roof: p('laser', 2), front: p('saege', 2), rear: p('netz'), left: p('nagler', 3), right: p('nagler') }, drive: p('rallye'), mods: [] }, { main: 0xf0b429, dark: 0x4a3b12, number: '07', eye: 0x58e6ff }, 0x3fe0e8);
const B = new BotView({ chassis: 'klotz', level: 5, mounts: { roof: p('moerser', 1), front: p('platte'), rear: p('raketen'), left: p('flammer'), right: p('spule'), roof2: p('kran') }, drive: p('ketten'), mods: [] }, { main: 0xb5372a, dark: 0x5b1d18, number: '88', eye: 0xffc04a }, 0xff6a55);
if (mode === 'arena') { const w = new ArenaWorld(q.get('a') ?? 'dock'); w.setCrates(TEST_ARENA.crates.map((c, i) => ({ ...c, id: i + 1, maxHp: 1 }))); w.scene.add(A.group, B.group); A.place(-1, 3, -1); B.place(1.2, -2, 2); for (let i = 0; i < 5; i++) { A.animate(0.016); B.animate(0.016); w.update(0.1); } cam.position.set(0, 19, 13.5); cam.lookAt(0, 0, 0.3); pl.render(w.scene, cam); }
if (mode === 'shop') { const w = new Workshop(); const C = new BotView({ chassis: q.get('c') ?? 'boje', level: 5, mounts: { roof: p('rail', 3), front: p('hammer'), rear: p('schild'), left: p('kugelfisch'), right: p('frost'), roof2: p('trafo') }, drive: p(q.get('d') ?? 'beine', 2), mods: [] }, { main: 0xf0b429, dark: 0x4a3b12, number: '07', eye: 0x58e6ff }, null); w.table.add(C.group); C.group.position.y = 0.12; w.table.rotation.y = -0.7; w.scene.updateMatrixWorld(true); C.animate(0.016); C.animate(0.016); cam.fov = 28; cam.updateProjectionMatrix(); cam.position.set(0, 4.2, 8.4); cam.lookAt(0, 0.5, 0); w.update(1); pl.render(w.scene, cam); }
if (mode === 'icons') {
  const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xe8f4f4, 0x666655, 1.6)); const l = new THREE.DirectionalLight(0xfff0d8, 3); l.position.set(2, 6, 5); s.add(l); const c = new THREE.PerspectiveCamera(20, 1, 1, 40);
  for (const st of [1, 2, 3, 4]) for (const d of SHOP_PARTS) { const g = partIconGroup(d.id, st); s.add(g); const bx = new THREE.Box3().setFromObject(g), ct = bx.getCenter(new THREE.Vector3()), r = bx.getSize(new THREE.Vector3()).length() / 2; c.position.copy(ct).add(new THREE.Vector3(0.75, 0.7, 1).normalize().multiplyScalar(r / Math.sin(0.165))); c.lookAt(ct); const im = new Image(); im.src = pl.snapshot(s, c, 56); im.width = 62; im.style.imageRendering = 'pixelated'; document.getElementById('i')!.append(im); g.removeFromParent(); }
}
document.title = 'ok';
