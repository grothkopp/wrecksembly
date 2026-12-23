import { setLang, type Lang } from './i18n';
import { PROFILES } from './sim/ai';
import { ARENAS } from './sim/arenas';
import { CHASSIS, FAMILIES, MODS, MOUNT_NAMES, PARTS, type Family, type Mount } from './sim/parts';

/** Englische Fassung der Kataloge. Deutsch steht direkt an den Teilen. */
export const PART_EN: Record<string, [string, string, string]> = {
  nagler: ['Nailer', 'Hammers out nails nonstop.', 'On a side it fires broadsides, unless a melee weapon leads.'],
  saege: ['Buzz saw', 'Chews through anything it touches.', 'Sends the bot into close combat. On a side the blade lies flat.'],
  platte: ['Bulkhead', 'Soaks up every hit on its side.', 'Belongs on the side the red arrow in the workshop points to.'],
  ketten: ['Tracks', 'Turn on the spot, hard to shove.', 'Good when one side has to face the enemy.'],
  hammer: ['Ram', 'One blow that flings enemies across the dock.', 'Knocks enemies away from the side you want safe.'],
  kran: ['Deck crane', 'Repairs in battle and rehangs lost parts.', 'Belongs where the enemy cannot reach.'],
  flammer: ['Burner', 'Short cone of fire that keeps burning.', 'At the rear it roasts pursuers.'],
  nitro: ['Nitro tank', 'Kicks the bot forward. Ramming hurts.', 'Pushes away from its side. At the rear it makes a battering ram.'],
  rallye: ['Slicks', 'The fastest wheels in the harbor.', 'Need room to turn. Strong for broadsides.'],
  moerser: ['Mortar', 'Lobs shells over crates. Area damage.', 'Useless up close. Keep the enemy away or pinned.'],
  feder: ['Buffer', 'Railway buffer. Launches anyone who gets too close.', 'Covers exactly one side. Protects shooters.'],
  raketen: ['Rockets', 'Four rockets that find their own target.', 'Direction does not matter. Good for the spot left over.'],
  laser: ['Laser', 'Hits instantly and far. Crates stop it.', 'At the rear, the bot shoots while driving off.'],
  kissen: ['Hovercraft', 'Floats in any direction, but slides.', 'Turns any side to the enemy. Knocks carry you far.'],
  spule: ['Tesla coil', 'Lightning never misses and throws weapons off beat.', 'Covers almost half a circle. Mid range.'],
  schild: ['Shield', 'Swallows damage from all sides, recharges again and again.', 'Up right from the start.'],
  rail: ['Railgun', 'One shot across the whole dock, even through crates.', 'Full reload speed only straight ahead. On the roof it turns freely.'],
  trafo: ['Transformer', 'All other parts reload 25% faster.', 'Pays off when the bot is fully loaded.'],
  netz: ['Net gun', 'Pins the enemy to the ground.', 'In front it holds prey for the saw. At the rear it saves your exhaust.'],
  minen: ['Minelayer', 'Drops sea mines wherever the bot drives.', 'Ideal at the rear when you are being chased.'],
  beine: ['Crab legs', 'Walk sideways and hop out of the way of shots.', 'Dodge bullets, rockets and mortars. Lasers still hit.'],
  frost: ['Ice cannon', 'Chunks of ice that slow the enemy.', 'With the fishery bonus, slowed enemies take more damage.'],
  harpune: ['Harpoon', 'Reels the enemy in.', 'Pulls to the side it sits on. Best have a saw waiting there.'],
  kugelfisch: ['Pufferfish', 'Spiked armor. Returns half of every hit.', 'Point it where it hurts.'],
  basiskanone: ['Basic cannon', 'Comes with the bot. Makes way once you use the roof.', ''],
  raeder: ['Steel wheels', 'Come with the bot. Make way once you mount a drive.', ''],
};
const FAM_EN: Record<Family, [string, string, string]> = {
  werft: ['Shipyard', 'Parts last 40% longer', 'Parts last twice as long, hull takes 15% less damage'],
  raffinerie: ['Refinery', 'Weapon hits set enemies on fire', 'Fire burns three times as hot'],
  umspannwerk: ['Power plant', 'Everything reloads 15% faster', 'Everything reloads 25% faster'],
  fischerei: ['Fishery', '+30% damage to slowed enemies', '+70% damage to slowed enemies'],
};
const MOUNT_EN: Record<Mount | 'drive', string> = { roof: 'Roof', front: 'Front', rear: 'Rear', left: 'Left', right: 'Right', roof2: 'Aft deck', drive: 'Drive' };
const CHASSIS_EN: Record<string, [string, string]> = {
  keil: ['Tipper', 'Low wedge. 14% faster and nimble.'], klotz: ['Brick', 'Thick hull. A third more substance, but sluggish.'],
  boje: ['Buoy', 'Round. Turns fast, side parts swivel 20° further.'], kutter: ['Cutter', 'A boat on wheels. Parts on the left and right work 25% better.'],
};
export const MOD_EN: Record<string, [string, string]> = {
  zorn: ['Relief valve', 'Below 45% hull, everything reloads 50% faster.'], klette: ['Boarding hook', '+25% damage while the enemy is closer than 2.5 tiles.'],
  fernrohr: ['Pilot’s spyglass', '+30% range and +10% damage beyond 4 tiles.'], ersatz: ['Spare parts box', 'The first part you lose is back after 2 seconds.'],
  schraeg: ['Sloped plates', 'Every fourth hit bounces off.'], rammbock: ['Icebreaker bow', 'Ramming deals four times the damage and costs you none.'],
  lenz: ['Bilge pump', '15% of your damage comes back as repairs.'], kurz: ['Short circuit', 'When one of your parts fails, the enemy freezes for 1.5 seconds.'],
  schwung: ['Flywheel', '+25% speed, half the knockback.'], zwilling: ['Twin wiring', 'Two of the same part reload 35% faster, even with different stars.'],
  breitseite: ['Gun ports', 'Parts on the left and right deal 35% more damage.'], rueck: ['Rear-view mirror', 'Weapons at the rear deal 60% more damage.'],
  ballast: ['Ballast tanks', '+35% hull.'], rabatt: ['Duty free', 'The first new stock of each round is free.'], lohn: ['Hazard pay', '+2 nuts per round.'], fund: ['Flotsam', 'Two random ★★ parts right away.'],
};
const PROFILE_EN: Record<string, { name: string; hello: string[]; win: string[]; lose: string[] }> = {
  rost: { name: 'Rusty', hello: ['Sharpened it just for you.', 'Come on, closer.', 'My blade has 24 teeth. You have none.'], win: ['Sweep up your own shavings.', 'Fits in the trunk now.'], lose: ['Blade was dull. Doesn’t count.', 'That was my good gearbox!'] },
  funke: { name: 'Sparky', hello: ['Please keep your distance. I will too.', 'Rubber boots on? Recommended.', 'I can see you fine from here.'], win: ['Blew a fuse, did you?', 'Properly grounded.'], lose: ['Loose contact. Clearly.', 'Who spilled water here?'] },
  krabbe: { name: 'Crabby', hello: ['Sideways is forward too.', 'Fresh today: you.', 'Tide’s going out. So are you.'], win: ['Into the box with ice.', 'Too small, but I’ll keep you.'], lose: ['Net tore. Happens.', 'I was going for a swim anyway.'] },
  amboss: { name: 'Anvil', hello: ['I’m standing here. Soon you’ll be lying here.', 'Bring some time.', 'Forty tons. Empty.'], win: ['Hardly felt a thing.', 'Was that all?'], lose: ['Hm. Felt that one.', 'Fine, fifty tons then.'] },
  reif: { name: 'Frosty', hello: ['Put a coat on.', 'Everything keeps longer with me.', 'No rush. Really, none.'], win: ['Flash frozen.', 'Best before next summer.'], lose: ['Cold chain broken.', 'I’m getting warm. Gross.'] },
  niete: { name: 'Rivet', hello: ['Two are better than one.', 'Got a spare of that?', 'I’m on a roll today.'], win: ['Ha! And that was just leftovers.', 'Luck? No. Yes. Whatever.'], lose: ['I’ll trade you for two nailers.', 'Next time with more of it.'] },
};
const ARENA_EN: Record<string, string> = { dock: 'Dock 7', tank: 'Tank farm', nacht: 'Night shift' };

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const DE = { parts: clone(PARTS), fam: clone(FAMILIES), mounts: clone(MOUNT_NAMES), chassis: clone(CHASSIS), mods: clone(MODS), prof: clone(PROFILES), arenas: clone(ARENAS.map((a) => a.name)) };

/** Stellt alle Kataloge auf eine Sprache um. */
export function applyLang(l: Lang) {
  setLang(l); document.documentElement.lang = l; const en = l === 'en';
  for (const [id, p] of Object.entries(PARTS)) [p.name, p.blurb, p.tip] = en ? PART_EN[id] : [DE.parts[id].name, DE.parts[id].blurb, DE.parts[id].tip];
  for (const f of Object.keys(FAMILIES) as Family[]) [FAMILIES[f].name, FAMILIES[f].two, FAMILIES[f].four] = en ? FAM_EN[f] : [DE.fam[f].name, DE.fam[f].two, DE.fam[f].four];
  Object.assign(MOUNT_NAMES, en ? MOUNT_EN : DE.mounts);
  for (const c of Object.values(CHASSIS)) [c.name, c.perk] = en ? CHASSIS_EN[c.id] : [DE.chassis[c.id].name, DE.chassis[c.id].perk];
  MODS.forEach((m, i) => { [m.name, m.text] = en ? MOD_EN[m.id] : [DE.mods[i].name, DE.mods[i].text]; });
  PROFILES.forEach((p, i) => Object.assign(p, en ? PROFILE_EN[p.id] : { name: DE.prof[i].name, hello: DE.prof[i].hello, win: DE.prof[i].win, lose: DE.prof[i].lose }));
  ARENAS.forEach((a, i) => { a.name = en ? ARENA_EN[a.id] : DE.arenas[i]; });
}
