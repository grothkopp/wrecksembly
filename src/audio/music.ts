import { Snd, rand } from './dsp';

/**
 * Hafenmusik in e-Moll, als Noten statt als Datei. Werkstatt: gemütlicher Dub mit Kette und Blech.
 * Kampf: dieselben Harmonien, schneller und verzerrt, mit Schichten, die nach Lage dazukommen.
 */
export type Mood = 'off' | 'shop' | 'rest' | 'fight';
export interface Note { inst: keyof typeof INSTRUMENTS; /** Halbtöne über dem Grundton des Instruments. */ semi: number; vol: number }

/** Akkorde als [Grundton über E, Moll]. */
type Chord = [number, 0 | 1];
const Em: Chord = [0, 1], G: Chord = [3, 0], Am: Chord = [5, 1], B: Chord = [7, 0], C: Chord = [8, 0], D: Chord = [10, 0];
const SHOP_CH = [Em, Em, C, D, Em, Em, G, B, Am, Em, C, D, Am, C, B, B];
const FIGHT_CH = [Em, Em, G, Am, C, D, Em, Em, C, D, Em, Em, C, D, B, B];
/** Melodie in Achteln, Halbtöne über E. „-“ hält, „.“ schweigt. */
const lead = (s: string) => s.split('|').map((b) => b.trim().split(/\s+/));
export const SHOP_LEAD = lead('7 - . 10 7 - 5 3 | 0 - - . . . . . | 3 - 5 7 - 5 3 - | 2 - - - . -2 2 5 | 7 - . 10 12 - 10 7 | 5 3 0 - - . . . | 10 - 7 - 3 - 5 - | 2 - - -1 - - . . | 5 - 8 - 12 - 8 - | 7 - - 3 - - 0 - | 3 - 8 - 7 - 3 - | 5 - 2 - - - . . | 12 - 10 8 - 7 5 - | 3 - - 8 - - 7 - | 11 - 7 - 5 - 2 - | -1 - - - . . . .');
export const FIGHT_LEAD = lead('12 . 12 10 . 7 10 . | 7 5 3 5 7 - - . | 10 . 10 7 . 3 7 . | 8 7 5 7 8 - - . | 15 . 15 12 . 8 12 . | 14 12 10 12 14 - - . | 12 - 7 - 10 - 12 - | 12 - - - . . . . | 15 - - - 12 - 8 - | 14 - - - 10 - 5 - | 12 - - - 7 - 3 - | 7 - - - 10 - 11 - | 15 - - - 19 - 15 - | 17 - - - 14 - 10 - | 11 - 14 - 17 - 14 - | 11 - 14 - 17 - 19 -');
const TRIAD = (c: Chord) => [0, c[1] ? 3 : 4, 7];
/** Grundton in die tiefe Lage falten, damit der Bass nicht springt. */
const low = (n: number) => (n > 7 ? n - 12 : n);

export const BARS = 16;
export const bpm = (m: Mood, heat = 0) => (m === 'fight' ? 138 + (heat >= 3 ? 8 : 0) : 94);
/** Swing nur in der Werkstatt: jede zweite Sechzehntel kommt etwas später. */
export const swing = (m: Mood, step: number) => (m !== 'fight' && step % 2 ? 0.2 : 0);

/** Alle Noten eines Sechzehntels. heat: 0 Vorstellung, 1 Kampf, 2 es wird eng, 3 Flut oder letzter Rumpf. */
export function notesAt(mood: Mood, step: number, heat = 1): Note[] {
  const out: Note[] = [], add = (inst: Note['inst'], semi: number, vol: number) => { out.push({ inst, semi, vol }); };
  if (mood === 'off') return out;
  const s = step % 16, bar = Math.floor(step / 16) % BARS, turn = Math.floor(step / 16 / BARS) % 2;
  if (mood === 'fight') {
    const c = FIGHT_CH[bar], r = low(c[0]), minor = c === Em || c === Am;
    if (step === 0) add('crash', 0, 0.6);
    const riff = minor ? [0, , 0, 0, , 0, 12, , 0, , 0, , 3, , 5, 3] : [0, , 0, 0, , 0, 12, , 0, , 0, , 7, , 12, 7];
    if (heat === 0 ? s % 8 === 0 : riff[s] !== undefined) add('growl', r + (riff[s] ?? 0), s % 4 === 0 ? 0.5 : 0.4);
    if (heat >= 3 ? s % 4 === 0 || s === 14 || s === 6 : heat > 0 ? [0, 6, 10].includes(s) || (bar % 2 === 1 && s === 14) : s === 0) add('kick', 0, 0.85);
    if (heat > 0 && (s === 4 || s === 12)) add('snare', 0, 0.55);
    if (heat > 0 && bar % 4 === 3 && s >= 13) add('snare', 0, 0.24 + (s - 13) * 0.1);
    if (heat > 0 && (heat >= 2 || s % 2 === 0)) add('hat', 0, s % 4 === 2 ? 0.26 : s % 2 ? 0.1 : 0.15);
    if (heat > 0 && [3, 11].includes(s)) add('clank', [0, 3, 5, 7][bar % 4], 0.2);
    if (heat > 0 && bar % 8 === 0 && s === 0 && step > 0) add('crash', 0, 0.4);
    if (heat >= 1 && [2, 5, 8, 11, 14].includes(s)) for (const n of TRIAD(c)) add('stab', r + n, 0.15);
    if (heat >= 3) add('blip', r + TRIAD(c)[step % 3] + (s % 4 === 3 ? 12 : 0), 0.13);
    if (heat >= 1 && s % 2 === 0) { const [v, len] = held(FIGHT_LEAD, bar, s / 2); if (v !== null) { add(len > 1 ? 'brass' : 'brassShort', v, 0.34); if (heat >= 2) add(len > 1 ? 'brass' : 'brassShort', v - 12, 0.18); } }
    return out;
  }
  const c = SHOP_CH[bar], r = low(c[0]), calm = mood === 'rest';
  // Bass: Dub mit Lücke auf der Zwei.
  const bass: Record<number, number> = bar % 2 ? { 0: 0, 6: 7, 10: 0, 13: 7, 14: 12 } : { 0: 0, 3: 0, 6: 7, 11: 5 + (c[1] ? 0 : -1) };
  if (s in bass && (!calm || s < 8)) add('bass', r + bass[s], s === 0 ? 0.66 : 0.52);
  if (!calm) {
    if (s === 0 || s === 10 || (bar % 4 === 3 && s === 7)) add('kick', 0, s === 0 ? 0.55 : 0.4);
    if (s === 8) add('rim', 0, 0.4);
    if (s % 2 === 0) add('hat', 0, s % 4 === 2 ? 0.2 : 0.09);
    if ([3, 11, 14].includes(s) && bar % 4 >= 2) add('clank', [0, -5, 3][s % 3], 0.15);
    if (bar % 8 === 7 && s >= 12) add('rim', 0, 0.14 + (s - 12) * 0.06);
  }
  // Gitarre auf den Off-Beats.
  if (s === 4 || s === 12) for (const n of TRIAD(c)) add('skank', r + n, calm ? 0.14 : 0.26);
  if (calm && s === 0) for (const n of TRIAD(c)) add('pad', r + n, 0.12);
  // Die Melodie setzt jede zweite Runde aus, dann spielen nur einzelne Zupfer.
  if (s % 2 === 0) {
    const [v, len] = held(SHOP_LEAD, bar, s / 2);
    if (v !== null) { if (calm || (turn === 1 && bar < 8)) { if (s % 4 === 0) add('pluck', v, 0.3); } else add(len > 2 ? 'reed' : 'reedShort', v, 0.24); }
  }
  return out;
}
function held(tab: string[][], bar: number, i: number): [number | null, number] {
  const v = tab[bar][i]; if (v === '-' || v === '.') return [null, 0];
  let n = 1; while (tab[bar][i + n] === '-') n++; return [Number(v), n];
}

/** Ein Klang je Instrument, die Tonhöhe kommt beim Abspielen über das Tempo. Tief: E1 bzw. E2, Melodie: E4. */
export const INSTRUMENTS = {
  kick: () => new Snd(0.3, rand(1)).tone({ f: 150, to: 44, dur: 0.28, vol: 1.4 }).noise({ f: 2500, dur: 0.012, vol: 0.9 }).drive(1.4).done(),
  snare: () => new Snd(0.24, rand(2)).noise({ f: 1900, dur: 0.2, q: 0.5, vol: 1.1 }).tone({ f: 210, to: 150, dur: 0.1, vol: 0.9 }).metal({ f: 480, dur: 0.12, vol: 0.4 }).drive(1.3).done(),
  rim: () => new Snd(0.12, rand(3)).metal({ f: 820, dur: 0.08 }).noise({ f: 1800, dur: 0.05, vol: 0.5 }).done(),
  hat: () => new Snd(0.06, rand(4)).noise({ f: 5200, type: 'hp', dur: 0.055, fall: 6 }).done(),
  crash: () => new Snd(1.6, rand(5)).noise({ f: 4200, type: 'hp', dur: 1.5, fall: 5 }).metal({ f: 620, dur: 1.2, vol: 0.5, bright: 0.9 }).done(),
  clank: () => new Snd(0.3, rand(6)).metal({ f: 930, dur: 0.26, bright: 0.75 }).done(),
  bass: () => new Snd(0.5, rand(7)).tone({ f: 82.4, dur: 0.48, wave: 'tri', fall: 3.2, att: 0.006 }).tone({ f: 82.4, dur: 0.3, wave: 'saw', fall: 4, vol: 0.55 }).tone({ f: 41.2, dur: 0.48, fall: 3, vol: 0.4 }).lowpass(1700).done(),
  growl: () => new Snd(0.2, rand(8)).tone({ f: 82.4, dur: 0.19, wave: 'saw', fall: 2.5 }).tone({ f: 82.9, dur: 0.19, wave: 'square', fall: 2.5, vol: 0.5 }).tone({ f: 41.2, dur: 0.19, fall: 2, vol: 0.9 }).drive(2.2).lowpass(1700).done(),
  stab: () => new Snd(0.12, rand(9)).tone({ f: 329.6, dur: 0.11, wave: 'saw', fall: 4 }).tone({ f: 331.5, dur: 0.11, wave: 'saw', fall: 4 }).lowpass(2600).done(),
  skank: () => new Snd(0.24, rand(10)).pluck({ f: 329.6, dur: 0.16, soft: 0.35 }).pluck({ at: 0.006, f: 330.6, dur: 0.12, vol: 0.5 }).done(),
  pluck: () => new Snd(0.9, rand(11)).pluck({ f: 329.6, dur: 0.88, soft: 0.5 }).done(),
  blip: () => new Snd(0.1, rand(12)).tone({ f: 329.6, dur: 0.09, wave: 'square', fall: 4 }).lowpass(3200).done(),
  reed: () => new Snd(0.95, rand(13)).tone({ f: 329.6, dur: 0.93, wave: 'square', att: 0.03, fall: 1.6, vib: 0.006, vol: 0.6 }).tone({ f: 330.7, dur: 0.93, wave: 'saw', att: 0.04, fall: 1.6, vol: 0.5 }).noise({ f: 1500, dur: 0.06, vol: 0.12 }).lowpass(2100).done(),
  reedShort: () => new Snd(0.36, rand(14)).tone({ f: 329.6, dur: 0.34, wave: 'square', att: 0.02, fall: 2.4, vol: 0.6 }).tone({ f: 330.7, dur: 0.34, wave: 'saw', att: 0.02, fall: 2.4, vol: 0.5 }).lowpass(2100).done(),
  brass: () => new Snd(0.8, rand(15)).tone({ f: 329.6, dur: 0.78, wave: 'saw', att: 0.012, fall: 1.8, vib: 0.005 }).tone({ f: 332, dur: 0.78, wave: 'saw', att: 0.015, fall: 1.8 }).drive(1.3).lowpass(3300).done(),
  brassShort: () => new Snd(0.2, rand(16)).tone({ f: 329.6, dur: 0.19, wave: 'saw', att: 0.006, fall: 3 }).tone({ f: 332, dur: 0.19, wave: 'saw', att: 0.006, fall: 3 }).drive(1.3).lowpass(3300).done(),
  pad: () => new Snd(2.7, rand(17)).tone({ f: 164.8, dur: 2.65, wave: 'saw', att: 0.5, fall: 1.2 }).tone({ f: 165.7, dur: 2.65, wave: 'saw', att: 0.6, fall: 1.2 }).lowpass(700).done(),
};
