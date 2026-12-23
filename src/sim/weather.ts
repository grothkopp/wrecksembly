import { L } from '../i18n';
import type { DriveStats, PartDef } from './parts';

/**
 * Hafenwetter: gilt für alle Kämpfe einer Runde und steht schon in der Werkstatt fest.
 * Es soll Gründe liefern, die Bank zu nutzen, statt nur eine Waffe hochzuziehen.
 */
export type Weather = 'klar' | 'regen' | 'hitze' | 'nebel' | 'eis' | 'magnet' | 'springflut';
export const WEATHERS: Weather[] = ['regen', 'hitze', 'nebel', 'eis', 'magnet', 'springflut'];
export const FOG_RANGE = 3.6;

export const weatherName = (w: Weather): string => ({
  klar: L('Klar', 'Clear'), regen: L('Regen', 'Rain'), hitze: L('Hitze', 'Heat wave'), nebel: L('Nebel', 'Fog'),
  eis: L('Glatteis', 'Black ice'), magnet: L('Magnetkran', 'Magnet crane'), springflut: L('Springflut', 'Spring tide'),
})[w];
export const weatherText = (w: Weather): string => ({
  klar: L('Nichts Besonderes.', 'Nothing special.'),
  regen: L('Feuer macht nur halben Schaden, Laser und Blitze 35 % mehr.', 'Fire deals half damage, lasers and lightning 35% more.'),
  hitze: L('Feuer, Mörser und Raketen machen 35 % mehr Schaden, Laser und Blitze 25 % weniger.', 'Fire, mortars and rockets deal 35% more damage, lasers and lightning 25% less.'),
  nebel: L('Keine Waffe reicht weiter als vier Felder. Flammer und Ramme machen 35 % mehr Schaden.', 'No weapon reaches further than four tiles. Burner and ram deal 35% more damage.'),
  eis: L('Räder und Ketten rutschen, Beine und Luftkissen nicht. Eiskanone und Ramme machen 35 % mehr Schaden.', 'Wheels and tracks slip, legs and hovercraft do not. Ice cannon and ram deal 35% more damage.'),
  magnet: L('Zieht beide Bots zur Mitte. Säge und Harpune machen 35 % mehr Schaden, Nägel und Raketen lenkt er ab: 25 % weniger.', 'Drags both bots to the center. Saw and harpoon deal 35% more damage. It deflects nails and rockets: 25% less.'),
  springflut: L('Das Wasser kommt schon nach 8 Sekunden. Puffer, Harpune und Minen machen viel mehr Schaden.', 'The water comes after just 8 seconds. Buffer, harpoon and mines deal much more damage.'),
})[w];

/** Schadensfaktor je Waffenart. Einzige Quelle für Kampf, Pfeile und KI. */
const MUL: Record<Weather, Record<string, number>> = {
  klar: {},
  regen: { flame: 0.5, laser: 1.35, tesla: 1.35, rail: 1.35 },
  hitze: { flame: 1.35, mortar: 1.35, rocket: 1.35, laser: 0.75, tesla: 0.75, rail: 0.75 },
  nebel: { flame: 1.35, hammer: 1.35 },
  eis: { frost: 1.35, hammer: 1.35 },
  magnet: { saw: 1.35, harpoon: 1.35, gun: 0.75, rocket: 0.75 },
  springflut: { spring: 1.5, harpoon: 1.35, mine: 1.5 },
};
export const damageMul = (w: Weather, kind: string): number => MUL[w][kind] ?? 1;
export function driveIn(w: Weather, d: DriveStats): DriveStats {
  if (w !== 'eis') return d;
  return d.omni ? { ...d, push: d.push * 1.2 } : { ...d, speed: d.speed * 0.85, accel: d.accel * 0.4, turn: d.turn * 0.7, push: d.push * 1.6, grip: d.grip * 0.5 };
}
/** Für die Anzeige an der Ware: 1 profitiert, -1 leidet, 0 egal. */
export function weatherEffect(w: Weather, d: PartDef): -1 | 0 | 1 {
  if (w === 'eis' && d.kind === 'drive') return d.drive!.omni ? 1 : -1;
  if (w === 'nebel' && (d.range ?? 0) > FOG_RANGE * 1.4) return -1;
  const m = damageMul(w, d.kind); return m > 1 ? 1 : m < 1 ? -1 : 0;
}
