/** Toneinstellungen. Werte von 0 bis 1, so wie sie auf den Reglern stehen. */
export interface SoundSettings { on: boolean; vol: number; sfx: number; music: number }
export const DEFAULTS: SoundSettings = { on: true, vol: 0.8, sfx: 0.8, music: 0.6 };
const KEY = 'wr-sound-1', OLD = 'wr-mute';

/** Liest gespeicherte Werte, auch unvollständige oder kaputte. mute ist der alte Schalter aus Version 1.2. */
export function parseSettings(raw: string | null, mute: string | null = null): SoundSettings {
  const s = { ...DEFAULTS, on: mute !== '1' };
  try {
    const o = JSON.parse(raw ?? '{}') as Partial<SoundSettings> | null;
    if (typeof o?.on === 'boolean') s.on = o.on;
    for (const k of ['vol', 'sfx', 'music'] as const) { const v = o?.[k]; if (typeof v === 'number' && Number.isFinite(v)) s[k] = Math.min(1, Math.max(0, v)); }
  } catch { /* unlesbar: Vorgabe */ }
  return s;
}
/** Das Ohr hört Lautstärke nicht linear: halber Regler soll auch halb so laut klingen. */
export const gainOf = (v: number) => v ** 1.7;
export function loadSettings(): SoundSettings { try { return parseSettings(localStorage.getItem(KEY), localStorage.getItem(OLD)); } catch { return { ...DEFAULTS }; } }
export function saveSettings(s: SoundSettings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privates Fenster */ } }
