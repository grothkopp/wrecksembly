import { describe, expect, it } from 'vitest';
import { MOD_EN, PART_EN, applyLang } from '../src/texts';
import { PROFILES } from '../src/sim/ai';
import { ARENAS } from '../src/sim/arenas';
import { CHASSIS, FAMILIES, MODS, MOUNT_NAMES, PARTS } from '../src/sim/parts';
import { WEATHERS, weatherName, weatherText } from '../src/sim/weather';

const all = () => JSON.stringify([Object.values(PARTS).map((p) => [p.name, p.blurb, p.tip]), FAMILIES, MODS, MOUNT_NAMES, CHASSIS, PROFILES.map((p) => [p.name, p.hello, p.win, p.lose]), ARENAS.map((a) => a.name), WEATHERS.map((w) => [weatherName(w), weatherText(w)])]);

describe('Sprachen', () => {
  it('jedes Teil und jede Fracht hat eine englische Fassung', () => {
    expect(Object.keys(PART_EN).sort()).toEqual(Object.keys(PARTS).sort()); expect(Object.keys(MOD_EN).sort()).toEqual(MODS.map((m) => m.id).sort());
  });
  it('umschalten und zurück ergibt wieder denselben deutschen Text', () => {
    (globalThis as unknown as { document: unknown }).document ??= { documentElement: {} };
    const de = all(); applyLang('en'); const en = all(); expect(en).not.toMatch(/[äöüß„]/); expect(en).not.toContain('undefined'); applyLang('de'); expect(all()).toBe(de);
  });
});
