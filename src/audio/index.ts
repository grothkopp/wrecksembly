import { RATE } from './dsp';
import { bpm, INSTRUMENTS, notesAt, swing, type Mood } from './music';
import { gainOf, loadSettings, saveSettings, type SoundSettings } from './settings';
import { DRIVE_LOOP, LOOPS, renderLoop, renderSound, SOUNDS } from './sounds';
import type { Rendered } from './worker';

export interface PlayOpt { /** -1 links bis 1 rechts. */ pan?: number; /** Tonhöhe, 1 ist normal. */ rate?: number; vol?: number; /** Sekunden bis zum Start. */ delay?: number }
interface Loop { src: AudioBufferSourceNode; g: GainNode; p: StereoPannerNode | null; want: number }

const VOICES = 26;
/** Mischt Geräusche, Dauerklänge und Musik. Alles entsteht im Browser, keine Audiodateien. Startet erst nach der ersten Berührung. */
class Audio {
  readonly set: SoundSettings = loadSettings();
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private mus!: GainNode; private duck!: GainNode; private room!: GainNode;
  private bufs = new Map<string, AudioBuffer>(); private last = new Map<string, number>(); private loops = new Map<string, Loop>();
  private voices = 0; private asked = -1e9;
  private mood: Mood = 'off'; private step = 0; private next = 0; private heat = 1; private key = 0; private pending = 0;
  private scene = ''; private far = 0; private band = false;

  // ---------- Start ----------
  /** Bei jeder Berührung aufrufen: Browser geben den Ton erst dann frei und nehmen ihn nach Anrufen wieder weg. */
  unlock() {
    if (!this.ctx) this.build();
    const c = this.ctx; if (c && c.state !== 'running' && !document.hidden) { this.asked = performance.now(); void c.resume().catch(() => undefined); }
  }
  private build() {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    // iPhone: eigene Musik des Spielers läuft weiter, der Stummschalter gilt.
    try { const n = navigator as unknown as { audioSession?: { type: string } }; if (n.audioSession) n.audioSession.type = 'ambient'; } catch { /* ältere Geräte */ }
    const c = (this.ctx = new C({ latencyHint: 'interactive' })), gain = (to: AudioNode) => { const g = c.createGain(); g.connect(to); return g; };
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.16; lim.connect(c.destination);
    this.master = gain(lim); this.sfx = gain(this.master); this.mus = gain(this.master); this.duck = gain(this.mus);
    // Hall einer Kaianlage: kurze Echos von Containerwänden, dann dumpfer Nachhall.
    const n = Math.floor(c.sampleRate * 1.3), ir = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (0.75 - 0.6 * k) * (Math.random() * 2 - 1 - y); d[i] = y * Math.exp(-6 * k); } for (const t of [0.031, 0.067, 0.113]) d[Math.floor((t + ch * 0.006) * c.sampleRate)] += 1.6; }
    const con = c.createConvolver(); con.buffer = ir; const wet = gain(this.sfx); wet.gain.value = 0.5; con.connect(wet); this.room = c.createGain(); this.room.connect(con);
    this.apply(0); this.next = c.currentTime + 0.1;
    window.setInterval(() => this.tick(), 50);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume().catch(() => undefined); });
    this.warm();
  }
  /** Klänge im Hintergrund vorbereiten. Was vorher gebraucht wird oder ohne Worker, entsteht im Moment des Abspielens. */
  private warm() {
    const go = () => { if (!this.band) { this.band = true; this.next = this.ctx!.currentTime + 0.08; } };
    try {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<Rendered | 'music' | 'done'>) => { if (e.data === 'music') go(); else if (e.data === 'done') w.terminate(); else { const { key, data } = e.data; this.buf(key, () => data); } };
      w.onerror = go; window.setTimeout(go, 2500);
    } catch { go(); }
  }
  private buf(key: string, make: () => Float32Array): AudioBuffer {
    let b = this.bufs.get(key); if (!b) { const d = make(); b = this.ctx!.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); this.bufs.set(key, b); } return b;
  }
  private sound(n: string, i: number) { return this.buf(`s:${n}${i}`, () => renderSound(n, i)); }
  private inst(n: keyof typeof INSTRUMENTS) { return this.buf(`i:${n}`, INSTRUMENTS[n]); }
  private loopBuf(n: string) { return this.buf(`l:${n}`, () => renderLoop(n)); }
  /** Läuft der Ton, oder kommt er gleich, weil gerade berührt wurde? */
  private get live() { return !!this.ctx && this.set.on && (this.ctx.state === 'running' || (!document.hidden && performance.now() - this.asked < 600)); }

  // ---------- Einstellungen ----------
  change(o: Partial<SoundSettings>) { Object.assign(this.set, o); saveSettings(this.set); this.apply(0.03); }
  private apply(ease: number) {
    const c = this.ctx; if (!c) return; const s = this.set;
    const to = (g: GainNode, v: number) => { if (ease) g.gain.setTargetAtTime(v, c.currentTime, ease); else g.gain.value = v; };
    to(this.master, s.on ? gainOf(s.vol) * 1.25 : 0); to(this.sfx, gainOf(s.sfx) * 1.2); to(this.mus, gainOf(s.music) * 0.95);
  }

  // ---------- Geräusche ----------
  play(name: string, o: PlayOpt = {}) {
    const d = SOUNDS[name]; if (!d || !this.live || this.set.sfx <= 0) return;
    const c = this.ctx!, t = c.currentTime + (o.delay ?? 0);
    if (t - (this.last.get(name) ?? -9) < (d.gap ?? 0.035)) return;
    // Im Getümmel lieber einen kleinen Treffer weglassen als die große Explosion.
    if (this.voices >= VOICES && !d.big) return;
    this.last.set(name, t);
    const src = c.createBufferSource(), g = c.createGain(); src.buffer = this.sound(name, Math.floor(Math.random() * (d.n ?? 1)));
    src.playbackRate.value = (o.rate ?? 1) * (d.n ? 0.96 + Math.random() * 0.08 : 1); g.gain.value = d.vol * (o.vol ?? 1);
    let out: AudioNode = src.connect(g); if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, o.pan)); out = g.connect(p); }
    out.connect(this.sfx); let send: GainNode | null = null; if (d.room) { send = c.createGain(); send.gain.value = d.room; out.connect(send); send.connect(this.room); }
    this.voices++; src.onended = () => { this.voices--; g.disconnect(); if (out !== g) out.disconnect(); send?.disconnect(); };
    src.start(t);
    if (d.big) { const k = this.duck.gain; k.cancelScheduledValues(t); k.setTargetAtTime(0.55, t, 0.015); k.setTargetAtTime(1, t + 0.22, 0.25); }
  }

  /** Dauerklang auf eine Lautstärke bringen. 0 blendet aus. */
  private loop(id: string, name: string, v: number, rate = 1, pan = 0) {
    const c = this.ctx; if (!c) return; let l = this.loops.get(id);
    if (!l) {
      if (v <= 0 || !this.live) return;
      const src = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null; src.buffer = this.loopBuf(name); src.loop = true; g.gain.value = 0;
      if (p) src.connect(g).connect(p).connect(this.sfx); else src.connect(g).connect(this.sfx);
      src.start(0, Math.random() * src.buffer.duration); l = { src, g, p, want: 0 }; this.loops.set(id, l);
    }
    const t = c.currentTime;
    if (v <= 0) { this.loops.delete(id); l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(0, t, 0.12); l.src.stop(t + 0.9); const { g, p } = l; l.src.onended = () => { g.disconnect(); p?.disconnect(); }; return; }
    const w = v * LOOPS[name].vol; if (Math.abs(w - l.want) > 0.002) { l.want = w; l.g.gain.setTargetAtTime(w, t, 0.08); }
    l.src.playbackRate.setTargetAtTime(rate, t, 0.08); l.p?.pan.setTargetAtTime(pan, t, 0.08);
  }
  /** Fahrgeräusch eines Bots. speed in Feldern pro Sekunde. */
  motor(side: 0 | 1, drive: string, speed: number, pan: number) {
    const k = Math.min(1, speed / 5); this.loop(`m${side}`, DRIVE_LOOP[drive] ?? 'wheels', 0.35 + k * 0.65, (side ? 0.88 : 1) * (0.75 + k * 0.7), pan);
  }
  /** Kreissäge: 0 aus, kleine Werte Leerlauf, 1 im Blech. */
  saw(v: number) { this.loop('saw', 'saw', v > 0 && v < 1 ? v : 0); this.loop('cut', 'cut', v >= 1 ? 1 : 0, 0.95 + Math.random() * 0.1); }
  /** Alle Geräusche des Kampfes abstellen, das Wetter bleibt. */
  hush() { for (const [id, n] of [['m0', 'wheels'], ['m1', 'wheels'], ['saw', 'saw'], ['cut', 'cut']]) this.loop(id, n, 0); }

  /** Klangkulisse: Wasser am Kai und das Wetter der Runde. */
  ambience(weather: string) { this.scene = weather; }
  private backdrop() {
    const w = this.scene, on = w && this.live && this.set.sfx > 0;
    const want: Record<string, number> = on ? { sea: w === 'springflut' ? 2.2 : 1, ...(({ regen: { rain: 1 }, springflut: { rain: 0.35, wind: 0.6 }, eis: { wind: 1 }, nebel: { wind: 0.4 }, hitze: { heat: 1 }, magnet: { magnet: 1 } } as Record<string, Record<string, number>>)[w] ?? {}) } : {};
    for (const n of ['sea', 'rain', 'wind', 'heat', 'magnet']) { const v = want[n] ?? 0; if (v || this.loops.has(`a:${n}`)) this.loop(`a:${n}`, n, v); }
    const t = this.ctx!.currentTime; if (!on || t < this.far) return;
    if (this.far) this.play(w === 'nebel' ? 'farHorn' : ['gull', 'gull', 'farClang', 'farHorn'][Math.floor(Math.random() * 4)], { pan: Math.random() * 1.4 - 0.7 });
    this.far = t + 7 + Math.random() * 11;
  }

  // ---------- Musik ----------
  /** after: Sekunden Pause, bevor das neue Stück einsetzt. variant wechselt Einstieg und Tonart. */
  setMood(m: Mood, after = 0, variant = 0) {
    window.clearTimeout(this.pending); if (after > 0) { this.setMood('off'); this.pending = window.setTimeout(() => this.setMood(m, 0, variant), after * 1000); return; }
    if (m === this.mood && m !== 'fight') return;
    this.mood = m; this.heat = m === 'fight' ? 0 : 1; this.step = m === 'fight' ? (variant % 2) * 128 : 0; this.key = m === 'fight' ? [0, 2, -2, 3][variant % 4] : 0;
    if (this.ctx) this.next = this.ctx.currentTime + 0.06;
  }
  /** Wie heiß der Kampf gerade ist, 0 bis 3. Schaltet Schichten der Musik dazu. */
  setHeat(h: number) { this.heat = h; }
  private tick() {
    const c = this.ctx!; if (c.state !== 'running') return;
    this.backdrop(); if (!this.band) return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.22) {
      const len = 15 / bpm(this.mood, this.heat);
      if (this.set.on && this.set.music > 0) for (const n of notesAt(this.mood, this.step, this.heat)) {
        const pitched = !['kick', 'snare', 'rim', 'hat', 'crash', 'clank'].includes(n.inst), s = c.createBufferSource(), g = c.createGain();
        s.buffer = this.inst(n.inst); s.playbackRate.value = 2 ** ((n.semi + (pitched ? this.key : 0)) / 12); g.gain.value = n.vol;
        s.connect(g).connect(this.duck); s.onended = () => g.disconnect(); s.start(this.next + swing(this.mood, this.step) * len);
      }
      this.next += len; this.step++;
    }
  }
}
export const audio = new Audio();
export const buzz = (ms: number | number[]) => { try { if (audio.set.on) navigator.vibrate?.(ms); } catch { /* nicht überall erlaubt */ } };
