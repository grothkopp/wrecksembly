/** Misst, wie gut Bots ihre Nahkampfwaffe einsetzen: npx vite-node tools/ausrichtung.ts */
import { ARENAS } from '../src/sim/arenas';
import { Battle, DT } from '../src/sim/battle';
import { emptySpec } from '../src/sim/match';
import { MOUNT_ANGLE, SHOP_PARTS, type BotSpec, type Mount } from '../src/sim/parts';
import { Rng } from '../src/sim/rng';

const bot = (m: Partial<Record<Mount, string>>, drive: string, chassis = 'keil'): BotSpec => { const s = emptySpec(chassis); s.level = 5; for (const [k, id] of Object.entries(m)) s.mounts[k as Mount] = { uid: 1, id, star: 1 }; s.drive = { uid: 2, id: drive, star: 1 }; return s; };
const rng = new Rng(5), W = SHOP_PARTS.filter((p) => p.kind !== 'drive');
const foes = Array.from({ length: 12 }, () => bot({ roof: rng.pick(W).id, front: rng.pick(W).id, rear: rng.pick(W).id }, rng.pick(['raeder', 'ketten', 'rallye', 'beine', 'kissen'])));
const builds: [string, Partial<Record<Mount, string>>, Mount][] = [
  ['Säge vorn', { front: 'saege' }, 'front'], ['Säge vorn+hinten', { front: 'saege', rear: 'saege' }, 'front'], ['Säge vorn, Laser Dach', { front: 'saege', roof: 'laser' }, 'front'],
  ['Säge vorn, Nagler links', { front: 'saege', left: 'nagler' }, 'front'], ['Säge vorn, Nagler li+re, Mörser', { front: 'saege', left: 'nagler', right: 'nagler', roof: 'moerser' }, 'front'],
  ['Säge vorn, Platte links', { front: 'saege', left: 'platte' }, 'front'], ['Säge links, Laser vorn', { left: 'saege', front: 'laser' }, 'left'], ['Ramme vorn, Rail Dach', { front: 'hammer', roof: 'rail' }, 'front'],
];
console.log('Bau'.padEnd(34), 'Fahrwerk  nah%  davon im Winkel%  1. Einsatz s  Siege%');
for (const [name, m, at] of builds) for (const dr of ['raeder', 'ketten', 'rallye', 'beine', 'kissen']) {
  let time = 0, close = 0, good = 0, first = 0, win = 0;
  foes.forEach((foe, i) => {
    const f = new Battle(bot(m, dr), foe, ARENAS[i % 3], i); let hit = 0;
    while (!f.result) {
      f.step(); const [a, b] = f.bots, p = a.parts.find((q) => q.mount === at)!; time += DT;
      const gap = Math.hypot(b.x - a.x, b.y - a.y) - a.r - b.r, off = Math.abs(Math.atan2(Math.sin(Math.atan2(b.y - a.y, b.x - a.x) - a.a - MOUNT_ANGLE[at]), Math.cos(Math.atan2(b.y - a.y, b.x - a.x) - a.a - MOUNT_ANGLE[at])));
      if (gap <= p.reach) { close += DT; if (off <= p.arc) good += DT; }
      if (!hit && p.uses) hit = f.time;
    }
    first += hit || f.time; if (f.result!.winner === 0) win++;
  });
  console.log(name.padEnd(34), dr.padEnd(8), String(Math.round((100 * close) / time)).padStart(5), String(Math.round((100 * good) / (close || 1))).padStart(12), (first / foes.length).toFixed(1).padStart(14), String(Math.round((100 * win) / foes.length)).padStart(10));
}
