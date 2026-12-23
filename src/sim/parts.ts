/** Teilekatalog. Alle Zahlen sind Stufe-1-Werte; Schaden und Haltbarkeit wachsen mit STAR_MULT. */
export type Family = 'werft' | 'raffinerie' | 'umspannwerk' | 'fischerei';
export type Mount = 'roof' | 'front' | 'rear' | 'left' | 'right' | 'roof2';
export type Kind =
  | 'gun' | 'saw' | 'laser' | 'flame' | 'mortar' | 'tesla' | 'hammer' | 'frost' | 'harpoon'
  | 'rocket' | 'rail' | 'net' | 'mine' | 'nitro' | 'spring' | 'plate' | 'shield' | 'crane'
  | 'trafo' | 'spikes' | 'drive';

export interface DriveStats {
  speed: number; accel: number; turn: number; omni: boolean;
  /** Anteil des Rückstoßes, der ankommt. */
  push: number;
  /** Wie schnell fremder Schub abklingt (pro Sekunde). */
  grip: number;
}

export interface PartDef {
  id: string; name: string; kind: Kind; fam: Family | null; tier: 1 | 2 | 3; cost: number;
  hp: number;
  dmg?: number; cd?: number; range?: number; minRange?: number; speed?: number;
  /** Wirkdauer bzw. Effektstärke, je nach Art. */
  power?: number;
  /** Halber Schwenkbereich an Front, Seite und Heck, in Grad. */
  arc?: number;
  drive?: DriveStats;
  /** Kurzer Satz für die Karte. */
  blurb: string;
  /** Einbautipp: was die Position verändert. */
  tip: string;
}

export const STAR_MULT = [0, 1, 1.65, 2.6, 4];
export const MAX_STAR = 4;
/** Effekte wie Netzdauer wachsen flacher als Schaden. */
export const POWER_MULT = [0, 1, 1.25, 1.5, 1.8];

export const FAMILIES: Record<Family, { name: string; code: string; two: string; four: string }> = {
  werft: { name: 'Werft', code: 'WRF', two: 'Teile halten 40 % mehr aus', four: 'Teile halten doppelt so viel aus, Rumpf nimmt 15 % weniger Schaden' },
  raffinerie: { name: 'Raffinerie', code: 'RAF', two: 'Waffentreffer setzen in Brand', four: 'Brand ist dreimal so heiß' },
  umspannwerk: { name: 'Umspannwerk', code: 'UMS', two: 'Alles lädt 15 % schneller', four: 'Alles lädt 25 % schneller' },
  fischerei: { name: 'Fischerei', code: 'FIS', two: '+30 % Schaden gegen Gebremste', four: '+70 % Schaden gegen Gebremste' },
};
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];

const defs: PartDef[] = [
  // --- Werft ---
  { id: 'nagler', name: 'Nagler', kind: 'gun', fam: 'werft', tier: 1, cost: 2, hp: 24, dmg: 2.1, cd: 0.2, range: 4.6, speed: 15, arc: 50, blurb: 'Hämmert Nägel im Dauerfeuer.', tip: 'Ohne Nahkampfwaffe fährt der Bot damit seitlich Breitseiten.' },
  { id: 'saege', name: 'Kreissäge', kind: 'saw', fam: 'werft', tier: 1, cost: 2, hp: 38, dmg: 5.4, cd: 0.25, range: 0.75, arc: 60, blurb: 'Frisst sich bei Kontakt durch alles.', tip: 'Schickt den Bot in den Nahkampf. An der Seite liegt das Blatt flach.' },
  { id: 'platte', name: 'Spundwand', kind: 'plate', fam: 'werft', tier: 1, cost: 2, hp: 72, blurb: 'Fängt Treffer auf ihrer Seite komplett ab.', tip: 'Gehört auf die Seite, zu der in der Werkstatt der rote Pfeil zeigt.' },
  { id: 'ketten', name: 'Ketten', kind: 'drive', fam: 'werft', tier: 1, cost: 2, hp: 0, drive: { speed: 2.7, accel: 9, turn: 3.4, omni: false, push: 0.4, grip: 6 }, blurb: 'Drehen auf der Stelle, kaum wegzuschieben.', tip: 'Gut, wenn eine bestimmte Seite zum Gegner zeigen muss.' },
  { id: 'hammer', name: 'Ramme', kind: 'hammer', fam: 'werft', tier: 2, cost: 3, hp: 42, dmg: 21, cd: 1.7, range: 1.0, power: 7, arc: 60, blurb: 'Ein Schlag, der Gegner durchs Dock schleudert.', tip: 'Schlägt Gegner von den Seiten weg, die du schützen willst.' },
  { id: 'kran', name: 'Bordkran', kind: 'crane', fam: 'werft', tier: 3, cost: 4, hp: 30, power: 3.4, cd: 6, blurb: 'Flickt im Kampf und hängt abgerissene Teile wieder an.', tip: 'Gehört dahin, wo der Gegner nicht hinkommt.' },
  // --- Raffinerie ---
  { id: 'flammer', name: 'Brenner', kind: 'flame', fam: 'raffinerie', tier: 1, cost: 2, hp: 24, dmg: 1.9, cd: 0.15, range: 2.7, power: 3, arc: 45, blurb: 'Kurzer Feuerkegel, der nachbrennt.', tip: 'Am Heck verbrennt er Verfolger.' },
  { id: 'nitro', name: 'Nitrotank', kind: 'nitro', fam: 'raffinerie', tier: 1, cost: 2, hp: 28, cd: 3.2, power: 9, dmg: 28, blurb: 'Schubst den Bot ruckartig los. Rammen tut weh.', tip: 'Schiebt weg von seiner Seite. Am Heck wird er zum Rammbock.' },
  { id: 'rallye', name: 'Slicks', kind: 'drive', fam: 'raffinerie', tier: 1, cost: 2, hp: 0, drive: { speed: 5.6, accel: 13, turn: 4.6, omni: false, push: 0.85, grip: 6 }, blurb: 'Das schnellste Fahrwerk im Hafen.', tip: 'Braucht Platz zum Wenden. Stark für Breitseiten.' },
  { id: 'moerser', name: 'Mörser', kind: 'mortar', fam: 'raffinerie', tier: 2, cost: 3, hp: 26, dmg: 41, cd: 2.4, range: 9, minRange: 2, speed: 8, power: 1.5, arc: 70, blurb: 'Schießt im Bogen über Kisten. Flächenschaden.', tip: 'Trifft aus der Nähe nichts. Halte den Gegner fern oder fest.' },
  { id: 'feder', name: 'Puffer', kind: 'spring', fam: 'raffinerie', tier: 2, cost: 3, hp: 34, dmg: 32, cd: 2.6, range: 1.5, power: 11, arc: 60, blurb: 'Eisenbahnpuffer. Katapultiert jeden weg, der zu nah kommt.', tip: 'Deckt genau eine Seite. Schützt Fernkämpfer.' },
  { id: 'raketen', name: 'Raketen', kind: 'rocket', fam: 'raffinerie', tier: 3, cost: 4, hp: 28, dmg: 9.5, cd: 3, range: 9.5, speed: 6.5, power: 4, arc: 180, blurb: 'Vier Raketen, die ihr Ziel selbst finden.', tip: 'Ausrichtung egal. Gut für den Platz, der übrig bleibt.' },
  // --- Umspannwerk ---
  { id: 'laser', name: 'Laser', kind: 'laser', fam: 'umspannwerk', tier: 1, cost: 2, hp: 20, dmg: 11, cd: 1.15, range: 7.5, arc: 45, blurb: 'Trifft sofort und weit. Kisten halten ihn auf.', tip: 'Am Heck schießt der Bot im Wegfahren.' },
  { id: 'kissen', name: 'Luftkissen', kind: 'drive', fam: 'umspannwerk', tier: 2, cost: 3, hp: 0, drive: { speed: 4.0, accel: 5, turn: 3.6, omni: true, push: 1.5, grip: 1.6 }, blurb: 'Schwebt in jede Richtung, rutscht aber.', tip: 'Dreht jede Seite zum Gegner. Stöße tragen dich weit.' },
  { id: 'spule', name: 'Blitzspule', kind: 'tesla', fam: 'umspannwerk', tier: 2, cost: 3, hp: 26, dmg: 9.5, cd: 0.95, range: 3.5, power: 0.35, arc: 100, blurb: 'Blitze treffen immer und bringen Waffen aus dem Takt.', tip: 'Deckt fast den halben Kreis. Mittlere Distanz.' },
  { id: 'schild', name: 'Schild', kind: 'shield', fam: 'umspannwerk', tier: 2, cost: 3, hp: 22, cd: 6.5, power: 26, blurb: 'Schluckt Schaden von allen Seiten, lädt immer wieder nach.', tip: 'Steht zu Kampfbeginn sofort.' },
  { id: 'rail', name: 'Railgun', kind: 'rail', fam: 'umspannwerk', tier: 3, cost: 4, hp: 24, dmg: 42, cd: 3.4, range: 12, power: 5, arc: 30, blurb: 'Ein Schuss quer durchs Dock, auch durch Kisten.', tip: 'Lädt nur geradeaus voll. Auf dem Dach dreht sie frei.' },
  { id: 'trafo', name: 'Trafo', kind: 'trafo', fam: 'umspannwerk', tier: 3, cost: 4, hp: 26, power: 0.25, blurb: 'Alle anderen Teile laden 25 % schneller.', tip: 'Lohnt sich, wenn der Bot voll bestückt ist.' },
  // --- Fischerei ---
  { id: 'netz', name: 'Netzwerfer', kind: 'net', fam: 'fischerei', tier: 1, cost: 2, hp: 26, dmg: 9, cd: 4, range: 4, power: 1.8, speed: 9, arc: 55, blurb: 'Hält den Gegner am Boden fest.', tip: 'Vorn hält er Beute für die Säge. Hinten rettet er dir den Auspuff.' },
  { id: 'minen', name: 'Minenleger', kind: 'mine', fam: 'fischerei', tier: 1, cost: 2, hp: 22, dmg: 27, cd: 2.0, power: 1.1, blurb: 'Lässt Seeminen fallen, wo der Bot fährt.', tip: 'Am Heck ideal, wenn du gejagt wirst.' },
  { id: 'beine', name: 'Krabbenbeine', kind: 'drive', fam: 'fischerei', tier: 1, cost: 2, hp: 0, drive: { speed: 2.9, accel: 12, turn: 3.2, omni: true, push: 0.9, grip: 5 }, blurb: 'Laufen seitwärts und springen Geschossen aus dem Weg.', tip: 'Weicht Kugeln, Raketen und Mörsern aus. Laser trifft trotzdem.' },
  { id: 'frost', name: 'Eiskanone', kind: 'frost', fam: 'fischerei', tier: 2, cost: 3, hp: 24, dmg: 9.5, cd: 1.35, range: 5.5, speed: 9, power: 2.2, arc: 55, blurb: 'Eisbrocken, die den Gegner ausbremsen.', tip: 'Gebremste Gegner nehmen mit Fischerei-Bonus mehr Schaden.' },
  { id: 'harpune', name: 'Harpune', kind: 'harpoon', fam: 'fischerei', tier: 2, cost: 3, hp: 26, dmg: 25, cd: 2.7, range: 6.5, speed: 13, power: 9, arc: 45, blurb: 'Zieht den Gegner heran.', tip: 'Zieht genau auf die Seite, an der sie sitzt. Dort wartet am besten eine Säge.' },
  { id: 'kugelfisch', name: 'Kugelfisch', kind: 'spikes', fam: 'fischerei', tier: 3, cost: 4, hp: 80, dmg: 4, cd: 0.4, power: 0.5, range: 0.7, arc: 70, blurb: 'Stachelpanzer. Gibt die Hälfte der Treffer zurück.', tip: 'Dreh ihn dorthin, wo es weh tut.' },
  // --- ab Werk ---
  { id: 'basiskanone', name: 'Basiskanone', kind: 'gun', fam: null, tier: 1, cost: 0, hp: 20, dmg: 8, cd: 1.1, range: 5, speed: 10, arc: 180, blurb: 'Gehört zum Bot. Weicht, sobald du das Dach belegst.', tip: '' },
  { id: 'raeder', name: 'Stahlräder', kind: 'drive', fam: null, tier: 1, cost: 0, hp: 0, drive: { speed: 3.2, accel: 7, turn: 2.5, omni: false, push: 1, grip: 4.5 }, blurb: 'Gehören zum Bot. Weichen, sobald du ein Fahrwerk montierst.', tip: '' },
];

export const PARTS: Record<string, PartDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
export const SHOP_PARTS = defs.filter((d) => d.fam !== null);

export interface PartInst { uid: number; id: string; star: number }

export const MOUNT_NAMES: Record<Mount | 'drive', string> = {
  roof: 'Dach', front: 'Front', rear: 'Heck', left: 'Links', right: 'Rechts', roof2: 'Achterdeck', drive: 'Fahrwerk',
};
export const MOUNTS: Mount[] = ['roof', 'front', 'rear', 'left', 'right', 'roof2'];
/** Welche Plätze ein Bot auf welcher Ausbaustufe hat. */
export const LEVEL_MOUNTS: Mount[][] = [
  [], ['roof', 'front'], ['roof', 'front', 'rear'], ['roof', 'front', 'rear', 'left'],
  ['roof', 'front', 'rear', 'left', 'right'], ['roof', 'front', 'rear', 'left', 'right', 'roof2'],
];
export const MAX_LEVEL = 5;
export const MOUNT_ANGLE: Record<Mount, number> = {
  roof: 0, roof2: 0, front: 0, rear: Math.PI, left: -Math.PI / 2, right: Math.PI / 2,
};
export const isRoof = (m: Mount) => m === 'roof' || m === 'roof2';

export interface ChassisDef {
  id: string; name: string; hp: number; speed: number; turn: number; perk: string;
}
export const CHASSIS: Record<string, ChassisDef> = {
  keil: { id: 'keil', name: 'Kipp', hp: 135, speed: 1.14, turn: 1.1, perk: 'Flacher Keil. 14 % schneller und wendig.' },
  klotz: { id: 'klotz', name: 'Klotz', hp: 180, speed: 0.9, turn: 0.9, perk: 'Dicker Rumpf. ein Drittel mehr Substanz, dafür träge.' },
  boje: { id: 'boje', name: 'Boje', hp: 140, speed: 1, turn: 1.5, perk: 'Rund. Dreht schnell, Seitenteile schwenken 20° weiter.' },
  kutter: { id: 'kutter', name: 'Kutter', hp: 145, speed: 1, turn: 0.95, perk: 'Boot auf Rädern. Teile links und rechts wirken 25 % stärker.' },
};

export interface ModDef { id: string; name: string; text: string; eco?: boolean }
/** „Fracht“: einmalige Verbesserungen, die der Kran alle paar Runden absetzt. */
export const MODS: ModDef[] = [
  { id: 'zorn', name: 'Überdruckventil', text: 'Unter 45 % Rumpf lädt alles 50 % schneller.' },
  { id: 'klette', name: 'Enterhaken', text: '+25 % Schaden, solange der Gegner näher als 2,5 Felder ist.' },
  { id: 'fernrohr', name: 'Lotsenfernrohr', text: '+30 % Reichweite und +10 % Schaden über 4 Felder.' },
  { id: 'ersatz', name: 'Ersatzteilkiste', text: 'Das erste kaputte Teil ist nach 2 Sekunden wieder heil.' },
  { id: 'schraeg', name: 'Schräge Bleche', text: 'Jeder vierte Treffer prallt ab.' },
  { id: 'rammbock', name: 'Eisbrecherbug', text: 'Rammen macht viermal so viel Schaden und kostet dich keinen.' },
  { id: 'lenz', name: 'Lenzpumpe', text: '15 % des Schadens fließen als Reparatur zurück.' },
  { id: 'kurz', name: 'Kurzschluss', text: 'Geht dir ein Teil kaputt, steht der Gegner 1,5 Sekunden still.' },
  { id: 'schwung', name: 'Schwungmasse', text: '+25 % Tempo, halber Rückstoß.' },
  { id: 'zwilling', name: 'Zwillingsschaltung', text: 'Zwei gleiche Teile laden 35 % schneller, auch mit verschiedenen Sternen.' },
  { id: 'breitseite', name: 'Stückpforten', text: 'Teile links und rechts machen 35 % mehr Schaden.' },
  { id: 'rueck', name: 'Rückspiegel', text: 'Waffen am Heck machen 60 % mehr Schaden.' },
  { id: 'ballast', name: 'Ballasttanks', text: '+35 % Rumpf.' },
  { id: 'rabatt', name: 'Zollfrei', text: 'Der erste Neuwurf jeder Runde ist gratis.', eco: true },
  { id: 'lohn', name: 'Gefahrenzulage', text: '+2 Muttern pro Runde.', eco: true },
  { id: 'fund', name: 'Strandgut', text: 'Sofort zwei zufällige Teile mit ★★.', eco: true },
];
export const MOD_BY_ID = Object.fromEntries(MODS.map((m) => [m.id, m]));

export interface BotSpec {
  chassis: string; level: number;
  mounts: Partial<Record<Mount, PartInst>>;
  drive: PartInst | null;
  mods: string[];
}

export function familyCounts(spec: Pick<BotSpec, 'mounts' | 'drive'>): Record<Family, number> {
  const c: Record<Family, number> = { werft: 0, raffinerie: 0, umspannwerk: 0, fischerei: 0 };
  for (const p of [...Object.values(spec.mounts), spec.drive]) {
    const f = p && PARTS[p.id].fam;
    if (f) c[f]++;
  }
  return c;
}
export const familyTier = (n: number) => (n >= 4 ? 2 : n >= 2 ? 1 : 0);
