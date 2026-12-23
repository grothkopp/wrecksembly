import type { ArenaDef } from './battle';

const crate = (x: number, y: number, s = 1) => ({ x, y, s, hp: 24, kind: 'crate' as const });
const barrel = (x: number, y: number) => ({ x, y, s: 0.7, hp: 8, kind: 'barrel' as const });
const box = (x: number, y: number) => ({ x, y, s: 1.7, hp: 90, kind: 'container' as const });

/** Alle Karten sind punktsymmetrisch, damit keine Seite bevorzugt wird. */
export const ARENAS: ArenaDef[] = [
  { id: 'dock', name: 'Dock 7', crates: [crate(-2.6, -2.2), crate(-1.6, -1.5, 0.8), crate(2.6, 2.2), crate(1.6, 1.5, 0.8)] },
  { id: 'tank', name: 'Tanklager', crates: [barrel(0, 0), barrel(-3, 1.2), barrel(3, -1.2), crate(-2, -3), crate(2, 3)] },
  { id: 'nacht', name: 'Nachtschicht', crates: [box(-1.9, 0.4), box(1.9, -0.4), crate(3.4, 3), crate(-3.4, -3)] },
];
export const ARENA_BY_ID = Object.fromEntries(ARENAS.map((a) => [a.id, a]));
export const TEST_ARENA: ArenaDef = { id: 'dock', name: 'Probelauf', crates: [crate(-2.6, -1.4), crate(2.6, 1.6)] };
