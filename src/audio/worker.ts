/** Berechnet alle Klänge neben dem Spiel her, damit das Bild nicht ruckelt. Musik zuerst, sie wird sofort gebraucht. */
import { INSTRUMENTS } from './music';
import { LOOPS, renderLoop, renderSound, SOUNDS } from './sounds';

export interface Rendered { key: string; data: Float32Array<ArrayBuffer> }
const send = (key: string, d: Float32Array) => { const data = d as Float32Array<ArrayBuffer>; (self as unknown as { postMessage(m: Rendered | 'music', t?: Transferable[]): void }).postMessage({ key, data }, [data.buffer]); };
for (const [k, f] of Object.entries(INSTRUMENTS)) send(`i:${k}`, f());
self.postMessage('music');
for (const [k, d] of Object.entries(SOUNDS)) for (let i = 0; i < (d.n ?? 1); i++) send(`s:${k}${i}`, renderSound(k, i));
for (const k of Object.keys(LOOPS)) send(`l:${k}`, renderLoop(k));
self.postMessage('done');
