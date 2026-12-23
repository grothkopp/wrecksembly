/** Alle Klänge entstehen im Browser, keine Audiodateien. Startet erst nach der ersten Berührung. */
type Mood = 'off' | 'shop' | 'fight';

class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private mus!: GainNode;
  private noise!: AudioBuffer;
  private mood: Mood = 'off'; private step = 0; private next = 0; private timer = 0;
  private last: Record<string, number> = {};
  private saw: { g: GainNode; o: OscillatorNode; f: BiquadFilterNode } | null = null;
  muted = localStorage.getItem('wr-mute') === '1';

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = 0.32; this.mus.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.1; this.timer = window.setInterval(() => this.sequence(), 60);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume(); });
  }
  toggle(): boolean { this.muted = !this.muted; localStorage.setItem('wr-mute', this.muted ? '1' : '0'); if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.03); return this.muted; }
  setMood(m: Mood) { this.mood = m; if (m !== 'fight') this.sawLevel(0); }

  private ok(name: string, gap: number): boolean {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime; if (t - (this.last[name] ?? -1) < gap) return false; this.last[name] = t; return true;
  }
  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'square', at = 0, out: AudioNode = this.sfx) {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0006, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  private hiss(f: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', at = 0, f1 = f, out: AudioNode = this.sfx) {
    const c = this.ctx!, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0006, t + dur); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  }

  play(n: string) {
    const gap: Record<string, number> = { nail: 0.05, hit: 0.05, flame: 0.09, tick: 0.02 };
    if (!this.ok(n, gap[n] ?? 0.03)) return;
    switch (n) {
      case 'tick': this.tone(900, 700, 0.03, 0.12); break;
      case 'pick': this.tone(320, 520, 0.06, 0.16, 'triangle'); this.hiss(2600, 2, 0.04, 0.12); break;
      case 'mount': this.tone(140, 60, 0.12, 0.5, 'square'); this.hiss(1800, 3, 0.09, 0.4); this.tone(1250, 1180, 0.1, 0.1, 'triangle', 0.03); break;
      case 'buy': this.tone(1300, 1300, 0.05, 0.13); this.tone(1950, 1950, 0.09, 0.13, 'square', 0.05); this.tone(140, 60, 0.12, 0.4, 'square', 0.08); this.hiss(1800, 3, 0.09, 0.35, 'bandpass', 0.08); break;
      case 'sell': this.tone(1500, 1500, 0.05, 0.12); this.tone(1000, 1000, 0.08, 0.12, 'square', 0.06); break;
      case 'no': this.tone(170, 120, 0.16, 0.22, 'sawtooth'); break;
      case 'roll': for (let i = 0; i < 4; i++) this.hiss(700 + i * 260, 4, 0.05, 0.35, 'bandpass', i * 0.05); break;
      case 'merge': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.16, 0.16, 'square', i * 0.055)); this.hiss(4000, 1, 0.5, 0.16, 'highpass', 0.1); this.tone(90, 45, 0.3, 0.55, 'sine'); break;
      case 'level': [196, 247, 294, 392].forEach((f, i) => this.tone(f, f, 0.22, 0.2, 'sawtooth', i * 0.09)); this.hiss(500, 2, 0.4, 0.4, 'lowpass'); break;
      case 'horn': for (const f of [98, 123.5, 147]) this.tone(f, f * 0.98, 1.1, 0.2, 'sawtooth'); break;
      case 'nail': this.hiss(3200, 2, 0.035, 0.3); this.tone(420, 180, 0.04, 0.12); break;
      case 'gun': this.tone(260, 55, 0.13, 0.42, 'square'); this.hiss(1100, 1, 0.1, 0.4); break;
      case 'laser': this.tone(1700, 260, 0.17, 0.2, 'sawtooth'); this.tone(2500, 500, 0.1, 0.08); break;
      case 'rail': this.tone(3000, 90, 0.35, 0.3, 'sawtooth'); this.hiss(2400, 0.7, 0.4, 0.5, 'bandpass', 0, 200); this.tone(70, 35, 0.4, 0.6, 'sine'); break;
      case 'tesla': for (let i = 0; i < 4; i++) this.hiss(2800 + Math.random() * 2500, 5, 0.03, 0.6, 'bandpass', i * 0.028); break;
      case 'flame': this.hiss(700, 0.8, 0.16, 0.22, 'bandpass', 0, 400); break;
      case 'mortar': this.tone(130, 50, 0.2, 0.55, 'sine'); this.hiss(400, 1, 0.16, 0.45); break;
      case 'rocket': this.hiss(900, 0.8, 0.4, 0.26, 'bandpass', 0, 2600); break;
      case 'net': this.hiss(1500, 1.5, 0.18, 0.35, 'bandpass', 0, 500); this.tone(300, 620, 0.14, 0.15, 'triangle'); break;
      case 'harpoon': this.tone(700, 150, 0.12, 0.25, 'triangle'); for (let i = 0; i < 5; i++) this.hiss(3500, 6, 0.02, 0.25, 'bandpass', 0.06 + i * 0.035); break;
      case 'frost': this.tone(1500, 900, 0.14, 0.12, 'triangle'); this.hiss(5200, 2, 0.16, 0.22); break;
      case 'hammer': this.tone(110, 32, 0.32, 0.9, 'sine'); this.hiss(900, 1, 0.14, 0.7); this.tone(660, 610, 0.25, 0.1, 'triangle'); break;
      case 'spring': this.tone(160, 720, 0.2, 0.3, 'triangle'); this.tone(100, 40, 0.18, 0.6, 'sine'); break;
      case 'nitro': this.hiss(500, 0.7, 0.45, 0.5, 'bandpass', 0, 2200); break;
      case 'hit': this.hiss(1300 + Math.random() * 900, 3, 0.05, 0.3); this.tone(210, 90, 0.05, 0.16); break;
      case 'clank': this.tone(880 + Math.random() * 300, 760, 0.13, 0.15, 'triangle'); this.hiss(2400, 5, 0.06, 0.4); break;
      case 'ram': this.tone(95, 38, 0.22, 0.8, 'sine'); this.hiss(700, 1, 0.16, 0.65); break;
      case 'break': this.hiss(1900, 1, 0.3, 0.7, 'bandpass', 0, 400); this.tone(520, 80, 0.28, 0.3, 'sawtooth'); this.tone(90, 40, 0.25, 0.6, 'sine'); break;
      case 'boom': this.hiss(420, 0.6, 0.5, 1, 'lowpass', 0, 80); this.tone(85, 28, 0.42, 0.9, 'sine'); break;
      case 'crate': this.hiss(900, 2, 0.14, 0.6); this.hiss(520, 4, 0.1, 0.5, 'bandpass', 0.05); break;
      case 'shield': this.tone(300, 900, 0.25, 0.14, 'sine'); this.tone(450, 1350, 0.25, 0.1, 'sine'); break;
      case 'tide': this.hiss(260, 0.7, 1.3, 0.9, 'lowpass', 0, 90); for (let i = 0; i < 3; i++) this.tone(740, 740, 0.13, 0.13, 'square', i * 0.24); break;
      case 'dead': this.hiss(700, 0.5, 1.2, 1, 'lowpass', 0, 60); this.tone(120, 22, 1, 1, 'sine'); this.tone(400, 40, 0.7, 0.3, 'sawtooth'); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, f, 0.2, 0.18, 'square', i * 0.11)); break;
      case 'lose': [392, 349, 311, 233].forEach((f, i) => this.tone(f, f * 0.97, 0.3, 0.18, 'sawtooth', i * 0.19)); break;
      case 'life': this.tone(240, 70, 0.3, 0.4, 'square'); break;
      case 'radio': for (let i = 0; i < 5; i++) this.tone(180 + Math.random() * 190, 180, 0.05, 0.07, 'square', i * 0.06); break;
    }
  }

  /** Dauerton der Kreissäge, 0 bis 1. */
  sawLevel(v: number) {
    if (!this.ctx) return;
    if (!this.saw) {
      if (v <= 0) return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = 190; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2; g.gain.value = 0; o.connect(f).connect(g).connect(this.sfx); o.start(); this.saw = { g, o, f };
    }
    const t = this.ctx.currentTime; this.saw.g.gain.setTargetAtTime(v * 0.3, t, 0.04); this.saw.o.frequency.setTargetAtTime(150 + v * 130, t, 0.05);
  }

  /** Kleiner Hafen-Groove: Werkstatt gelassen, Kampf treibend. */
  private sequence() {
    const c = this.ctx!; if (c.state !== 'running') { this.next = c.currentTime + 0.1; return; }
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.16) {
      const fight = this.mood === 'fight', at = Math.max(0, this.next - c.currentTime), s = this.step % 16, bar = Math.floor(this.step / 16) % 8;
      if (this.mood !== 'off' && !this.muted) {
        const root = [41.2, 41.2, 49, 36.7, 41.2, 41.2, 55, 49][bar];
        const bass = fight ? [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1.5, 0, 2, 1.5] : [1, 0, 0, 0, 0, 0, 1.5, 0, 0, 0, 2, 0, 0, 0, 0, 0];
        if (bass[s]) this.tone(root * 2 * bass[s], root * 2 * bass[s] * 0.99, fight ? 0.13 : 0.34, 0.42, fight ? 'sawtooth' : 'triangle', at, this.mus);
        if (fight ? s % 4 === 0 : s === 0 || s === 10) this.tone(115, 38, 0.16, fight ? 0.95 : 0.6, 'sine', at, this.mus);
        if (fight ? s % 8 === 4 : s === 8) this.hiss(fight ? 1700 : 2600, 1, fight ? 0.13 : 0.06, fight ? 0.5 : 0.28, 'bandpass', at, 900, this.mus);
        if (s % 2 === 0) this.hiss(7500, 1, 0.025, s % 4 === 2 ? 0.24 : 0.1, 'highpass', at, 7500, this.mus);
        // Metallschläge auf Containerwand
        if ((!fight && [3, 11, 14].includes(s) && bar % 2 === 1) || (fight && [7, 15].includes(s))) this.tone([1240, 930, 1480][s % 3], 1000, 0.09, 0.1, 'triangle', at, this.mus);
        const mel = [[0, 3, 7, 10], [0, 7, 12, 10], [3, 7, 10, 15], [0, 5, 7, 12]][bar % 4];
        if (fight ? s % 2 === 0 && bar >= 2 : s % 4 === 2) { const n = mel[(this.step >> 1) % 4]; const f = 164.8 * 2 ** (n / 12) * (fight ? 1 : 0.5); this.tone(f, f, fight ? 0.09 : 0.3, fight ? 0.13 : 0.16, fight ? 'square' : 'triangle', at, this.mus); }
      }
      this.next += 60 / (fight ? 134 : 92) / 4; this.step++;
    }
  }
  stop() { clearInterval(this.timer); }
}
export const audio = new Audio();
export const buzz = (ms: number | number[]) => { try { if (!audio.muted) navigator.vibrate?.(ms); } catch { /* nicht überall erlaubt */ } };
