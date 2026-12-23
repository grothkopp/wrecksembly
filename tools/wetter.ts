/** Prüft, ob die Wetterpfeile stimmen: Siegquote je Teil bei Wetter minus bei klarem Himmel. npx vite-node tools/wetter.ts -- [Versatz] [Teiler] */
import { ARENAS } from '../src/sim/arenas';
import { Battle } from '../src/sim/battle';
import { emptySpec } from '../src/sim/match';
import { PARTS, SHOP_PARTS, type BotSpec, type Mount } from '../src/sim/parts';
import { Rng } from '../src/sim/rng';
import { WEATHERS, weatherEffect, type Weather } from '../src/sim/weather';

const shift = Number(process.argv[2] ?? 0), shard = Number(process.argv[3] ?? 1);
const rng = new Rng(11), weapons = SHOP_PARTS.filter((p) => p.kind !== 'drive'), drives = SHOP_PARTS.filter((p) => p.kind === 'drive');
const make = (): BotSpec => { const s = emptySpec(rng.pick(['keil', 'klotz', 'boje', 'kutter'])); s.level = 3; for (const m of ['roof', 'front', 'rear', 'left'] as Mount[]) s.mounts[m] = { uid: 1, id: rng.pick(weapons).id, star: 1 }; s.drive = { uid: 2, id: rng.pick(drives).id, star: 1 }; return s; };
const field = Array.from({ length: 40 }, () => [make(), make()] as const);
const rate = (id: string, w: Weather) => {
  let win = 0; field.forEach(([a, foe], i) => {
    const s = structuredClone(a); if (PARTS[id].kind === 'drive') s.drive = { uid: 9, id, star: 2 }; else s.mounts[(['front', 'roof'] as const)[i % 2]] = { uid: 9, id, star: 2 };
    if (new Battle(s, foe, ARENAS[i % 3], i, [0, 0], { weather: w }).run().winner === 0) win++;
  }); return (100 * win) / field.length;
};
SHOP_PARTS.filter((_, i) => i % shard === shift).forEach((d) => { const base = rate(d.id, 'klar'); console.log(d.id.padEnd(11), `klar ${base.toFixed(0)}`.padEnd(9), WEATHERS.map((w) => `${w} ${['▼', ' ', '▲'][weatherEffect(w, d) + 1]}${(rate(d.id, w) - base).toFixed(0).padStart(4)}`).join('  ')); });
