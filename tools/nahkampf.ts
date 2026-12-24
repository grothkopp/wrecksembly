/** Misst, wie bewegt Kämpfe zwischen Nahkämpfern sind: npx vite-node tools/nahkampf.ts */
import { ARENAS } from '../src/sim/arenas';
import { Battle, DT } from '../src/sim/battle';
import { emptySpec } from '../src/sim/match';
import type { BotSpec, Mount } from '../src/sim/parts';

const bot = (m: Partial<Record<Mount, string>>, drive: string, chassis = 'keil'): BotSpec => {
  const s = emptySpec(chassis); s.level = 3;
  for (const [k, id] of Object.entries(m)) s.mounts[k as Mount] = { uid: 1, id, star: 1 };
  s.drive = { uid: 2, id: drive, star: 1 }; return s;
};
const DRIVES = ['raeder', 'ketten', 'rallye', 'beine', 'kissen'];
const S: Partial<Record<Mount, string>> = { front: 'saege' }, H: Partial<Record<Mount, string>> = { front: 'hammer' };
const pairs: [string, Partial<Record<Mount, string>>, Partial<Record<Mount, string>>][] = [
  ['Säge / Säge', S, S], ['Säge / Ramme', S, H], ['Ramme / Ramme', H, H],
  ['Säge links / Säge', { left: 'saege' }, S], ['Säge+Platte / Säge+Nagler', { front: 'saege', rear: 'platte' }, { front: 'saege', roof: 'nagler' }],
  ['Säge / Nagler', S, { roof: 'nagler', front: 'platte' }], ['Säge / Laser', S, { roof: 'laser' }],
];
console.log('Paarung'.padEnd(28), 'Fahrwerk  Dauer s  Kontakt%  längster Kontakt s  Angriffe  Tempo  Siege links%');
for (const [name, l, r] of pairs) for (const dr of DRIVES) {
  let time = 0, close = 0, longest = 0, attacks = 0, path = 0, win = 0; const n = 12;
  for (let i = 0; i < n; i++) {
    const f = new Battle(bot(l, dr), bot(r, DRIVES[i % 5], 'klotz'), ARENAS[i % 3], i, [(i % 3) - 1, 0]);
    // Ein Angriff zählt neu, wenn die Bots vorher mehr als ein Feld auseinander waren.
    let away = true, run = 0, top = 0;
    while (!f.result) {
      f.step(); const [a, b] = f.bots, gap = Math.hypot(b.x - a.x, b.y - a.y) - a.r - b.r;
      if (gap < 0.75) { close += DT; run += DT; top = Math.max(top, run); if (away) { attacks++; away = false; } } else { run = 0; if (gap > 1) away = true; }
      path += (Math.hypot(a.vx + a.ex, a.vy + a.ey) + Math.hypot(b.vx + b.ex, b.vy + b.ey)) * DT / 2;
    }
    longest += top; time += f.time; if (f.result!.winner === 0) win++;
  }
  console.log(name.padEnd(28), dr.padEnd(8), (time / n).toFixed(1).padStart(8), String(Math.round(100 * close / time)).padStart(8), (longest / n).toFixed(1).padStart(16), (attacks / n).toFixed(1).padStart(13), (path / time).toFixed(1).padStart(6), String(Math.round(100 * win / n)).padStart(8));
}
