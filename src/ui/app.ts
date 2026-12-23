import { audio, buzz } from '../audio';
import type { Paint } from '../render/bot';
import { Stage } from '../render/stage';
import { aiTurn, PROFILES, PROFILE_BY_ID } from '../sim/ai';
import { TEST_ARENA } from '../sim/arenas';
import { L, getLang, type Lang } from '../i18n';
import { applyLang } from '../texts';
import { weatherEffect, weatherName, weatherText } from '../sim/weather';
import { Battle, TIDE_START, describeTactic, maxHull, reaches, SWIVEL, type Ev } from '../sim/battle';
import {
  allLocs, autoMerge, autoTarget, buy, canMerge, createBattle, emptySpec, fits, forge, forgeCost, forgeOffers, getPart, move, newMatch, opponentOf, resolveRound, roll, sameLoc, sell, sellValue, takeFreight, upgrade, ROLL_COST,
  type Difficulty, type Loc, type Match, type Outcome, type Pilot,
} from '../sim/match';
import {
  CHASSIS, FAMILIES, FAMILY_IDS, LEVEL_MOUNTS, MAX_LEVEL, MOD_BY_ID, MOUNT_NAMES, PARTS, POWER_MULT, STAR_MULT, familyCounts,
  type BotSpec, type Mount, type PartDef,
} from '../sim/parts';
import { Rng } from '../sim/rng';

declare const __BUILD__: string;
const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const stars = (n: number) => '★'.repeat(n);
const nut = '<span class="nut"></span>';
const fc = (id: string) => (PARTS[id]?.fam ? `var(--${PARTS[id].fam})` : 'var(--werk)');
const locKey = (l: Loc) => (l.k === 'mount' ? `mount:${l.m}` : l.k === 'drive' ? 'drive' : `${l.k}:${l.i}`);
const parseLoc = (s: string): Loc => { const [k, v] = s.split(':'); return k === 'mount' ? { k, m: v as Mount } : k === 'drive' ? { k } : { k: k as 'bench' | 'shop', i: Number(v) }; };
const de = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', L(',', '.'));
const q$ = (s: string) => L(`„${s}“`, `“${s}”`);
const heart = '<svg class="hrt" viewBox="0 0 20 18" aria-hidden="true"><path d="M10 18 1 9V4l4-4h2l3 3 3-3h2l4 4v5z"/></svg>';
const lifeWord = (n: number) => `${n} ${L('Leben', n === 1 ? 'life' : 'lives')}`;
const nameOf = (q: Pilot) => (q.human ? L('Du', 'You') : PROFILE_BY_ID[q.profile].name);

const PAINTS: { main: number; dark: number }[] = [
  { main: 0xf4b728, dark: 0x4a3b12 }, { main: 0x3fae8f, dark: 0x174438 }, { main: 0xe9e2cf, dark: 0x5c5648 }, { main: 0xd65a86, dark: 0x5a1f36 }, { main: 0x3f7fd6, dark: 0x173763 }, { main: 0x3b4346, dark: 0x14191b },
];
const SAVE = 'wr-match-1', META = 'wr-meta-1';
interface Meta { chassis: string; paint: number; diff: Difficulty; games: number; wins: number; best: number; lang: Lang | '' }

const hints = () => [
  L('Tippe eine Ware an. Der Bot probiert sie sofort aus.', 'Tap a part. The bot tries it on right away.'),
  L('Zieh Teile direkt auf den Bot. Der Platz bestimmt, wie er fährt.', 'Drag parts onto the bot. The spot decides how it drives.'),
  L('Zwei gleiche Teile verschmelzen von selbst zu einem stärkeren.', 'Two identical parts merge on their own into a stronger one.'),
  L('Mit Ausbau bekommt der Bot mehr Plätze.', 'Upgrading gives the bot more slots.'),
];

export class App {
  private m: Match | null = null;
  private meta: Meta = { chassis: 'keil', paint: 0, diff: 'normal', games: 0, wins: 0, best: 0, lang: '' };
  private sel: Loc | null = null;
  private screen: 'title' | 'shop' | 'fight' = 'title';
  private drag: { loc: Loc; x: number; y: number; on: boolean; hot: string | null } | null = null;
  private stage: Stage; private hudAt = 0; private ticker = ''; private tickT = 0; private toastT = 0;
  private battle: Battle | null = null; private test = false; private speed = 1; private hintDone = new Set<number>();
  private others: { pair: Match['pairs'][number]; result: Battle['result'] & object; maxHp: [number, number] }[] = [];
  private flags = { firstBreak: '', netted: 0, dodged: 0, tide: false };
  private W = 0; private H = 0; private told = 0; private lastSec = 0; private alarmed = false;

  constructor() {
    try { Object.assign(this.meta, JSON.parse(localStorage.getItem(META) ?? '{}')); } catch { /* neuer Stand */ }
    if (!CHASSIS[this.meta.chassis]) this.meta.chassis = 'keil';
    applyLang(this.meta.lang || (navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en'));
    this.speed = Number(localStorage.getItem('wr-speed') ?? 1) || 1;
    this.stage = new Stage($('view') as HTMLCanvasElement);
    this.resize(); window.addEventListener('resize', () => { this.resize(); this.measure(); });
    this.input();
    this.load() ? (this.m!.locked ? this.fight() : this.showShop()) : this.showTitle();
    let last = performance.now();
    const loop = (t: number) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; this.frame(dt); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  /** Für automatische Prüfungen. */
  get debug() { return { match: this.m, stage: this.stage, app: this }; }
  private get me(): Pilot { return this.m!.pilots[0]; }
  private resize() { const r = $('app').getBoundingClientRect(); this.W = r.width; this.H = r.height; this.stage.resize(r.width, r.height); }
  private measure() {
    if (this.screen === 'fight') { this.stage.view = { top: 0.12, bottom: 0.91 }; return; }
    const d = document.querySelector('.deck'); if (!d) return;
    const top = d.getBoundingClientRect().top - $('app').getBoundingClientRect().top;
    this.stage.view = { top: this.screen === 'title' ? 0.3 : 0.17, bottom: Math.max(0.35, top / this.H - 0.01) };
  }
  private save() { try { if (this.m) localStorage.setItem(SAVE, JSON.stringify(this.m)); else localStorage.removeItem(SAVE); localStorage.setItem(META, JSON.stringify(this.meta)); } catch { /* privates Fenster */ } }
  private load(): boolean { try { const m = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as Match | null; if (m?.v === 1 && m.phase === 'shop' && m.pilots[0].lives > 0) { m.weather ??= 'klar'; m.pilots.forEach(autoMerge); this.m = m; return true; } } catch { /* unlesbar */ } return false; }
  private paintOf(seat: number): Paint {
    const p = this.m?.pilots[seat];
    if (!p || p.human) return { ...PAINTS[this.meta.paint], number: '07', eye: 0x58e6ff };
    const q = PROFILE_BY_ID[p.profile]; return { main: q.paint[0], dark: q.paint[1], number: q.number, eye: 0xffc04a };
  }

  private toast(t: string, good = false, dur = 2) { const e = $('toast'); e.textContent = t; e.className = 'on' + (good ? ' good' : ''); this.toastT = dur; }

  // ---------- Startseite ----------
  private showTitle() {
    this.screen = 'title'; this.stage.endFight(); audio.setMood('shop'); audio.ambience('klar'); this.sel = null; $('sockets').innerHTML = ''; $('modal').innerHTML = '';
    const c = CHASSIS[this.meta.chassis], M = this.meta;
    $('ui').innerHTML = `<div class="title"><h1>Wreck<span>sembly</span></h1><p>${L('Bau ihn. Lass ihn los. Bau ihn um.', 'Build it. Let it loose. Build it better.')}</p></div><button class="lang" data-a="lang" lang="${L('en', 'de')}">${L('English', 'Deutsch')}</button>${spk()}
      <div class="deck"><div class="pick"><button data-a="ch-" aria-label="${L('Vorheriger Rumpf', 'Previous hull')}">‹</button><div><h2>${c.name}</h2><p>${c.perk}</p></div><button data-a="ch+" aria-label="${L('Nächster Rumpf', 'Next hull')}">›</button></div>
      <div class="paints">${PAINTS.map((p, i) => `<button data-a="paint${i}" class="${i === M.paint ? 'on' : ''}" style="--c:${hex(p.main)}" aria-label="${L('Lack', 'Paint')} ${i + 1}"></button>`).join('')}</div>
      <div class="seg">${(['leicht', 'normal', 'schwer'] as Difficulty[]).map((d) => `<button data-a="diff-${d}" class="${M.diff === d ? 'on' : ''}">${{ leicht: L('Leicht', 'Easy'), normal: 'Normal', schwer: L('Schwer', 'Hard') }[d]}</button>`).join('')}</div>
      <button class="go wide" data-a="start">${L('Abfahrt', 'Set off')}</button>
      <div class="foot"><span>${M.games ? L(`${M.games} Partien, ${M.wins} gewonnen`, `${M.games} games, ${M.wins} won`) : L('Vier Bots, zehn Leben, einer bleibt.', 'Four bots, ten lives, one remains.')}</span><button data-a="help">${L('So geht’s', 'How to play')}</button><span>${__BUILD__}</span></div></div>`;
    this.stage.showShop(this.titleSpec(), this.paintOf(0)); this.stage.showArc(null, null); this.measure();
  }
  private titleSpec(): BotSpec {
    const s = emptySpec(this.meta.chassis); s.level = 3; const p = (id: string, star = 1) => ({ uid: 0, id, star });
    const t: Record<string, [string, string, string, string, string]> = { keil: ['laser', 'saege', 'nitro', 'nagler', 'rallye'], klotz: ['moerser', 'platte', 'raketen', 'flammer', 'ketten'], boje: ['spule', 'harpune', 'schild', 'frost', 'kissen'], kutter: ['rail', 'kugelfisch', 'minen', 'nagler', 'beine'] };
    const [a, b, c, d, e] = t[s.chassis]; s.mounts = { roof: p(a, 2), front: p(b), rear: p(c), left: p(d) }; s.drive = p(e); return s;
  }
  private start() {
    const r = new Rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    const rivals = r.shuffle([...PROFILES]).slice(0, 3).map((p) => ({ name: p.name, profile: p.id, chassis: p.chassis }));
    this.m = newMatch(r.int(2 ** 31), { name: 'Du', chassis: this.meta.chassis }, rivals, this.meta.diff);
    this.told = 0; audio.play('horn'); this.save(); this.showShop();
  }

  // ---------- Werkstatt ----------
  private showShop() {
    this.screen = 'shop'; this.stage.endFight(); this.test = false; audio.setMood('shop'); audio.ambience(this.m!.weather); this.sel = null; $('nums').innerHTML = '';
    this.render(); this.measure();
    if (this.me.freight) this.showFreight(); else $('modal').innerHTML = '';
    // Neues Wetter einmal ansagen, danach steht es oben links.
    const m = this.m!; if (m.weather !== 'klar' && this.told !== m.round) { this.told = m.round; this.toast(`${weatherName(m.weather)}: ${weatherText(m.weather)}`, true, 4.5); }
  }

  /** Bauplan, der gerade auf dem Drehteller steht: bei gewählter Ware mit Probeteil. */
  private preview(): { spec: BotSpec; at: Loc | null; trial: boolean } {
    if (this.sel?.k === 'shop' && this.me.shop[this.sel.i]) {
      const c = structuredClone(this.m!); c.pilots[0].nuts = 99; const o = buy(c, c.pilots[0], this.sel.i);
      if (o.ok && o.at && o.at.k !== 'bench') return { spec: c.pilots[0].spec, at: o.at, trial: true };
    }
    return { spec: this.me.spec, at: this.sel, trial: false };
  }

  private render(pulse?: Mount | 'drive' | 'all') {
    const m = this.m!, p = this.me, opp = opponentOf(m, 0)!, foe = m.pilots[opp.seat];
    const pv = this.preview();
    this.stage.showShop(pv.spec, this.paintOf(0), pulse);
    const selPart = this.sel ? getPart(p, this.sel) : null;
    this.stage.showArc(selPart?.id ?? null, pv.at?.k === 'mount' ? pv.at.m : null, selPart?.star, describeTactic(pv.spec, m.weather));
    const cnt = familyCounts(pv.spec);
    const own = allLocs(p).map((l) => getPart(p, l)).filter(Boolean);
    const wx = m.weather, mark = (id: string) => { const e = weatherEffect(wx, PARTS[id]); return e ? `<u class="wx ${e > 0 ? 'up' : 'dn'}"></u>` : ''; };
    const face = (q: Pilot) => this.stage.portrait(q.human ? p.spec : m.seen[q.seat], this.paintOf(q.seat));
    const duel = (q: Pilot, label: string, cls: string) => `<button class="duel ${cls}" style="--c:${hex(this.paintOf(q.seat).main)}" data-a="who${q.seat}" aria-label="${label}: ${esc(nameOf(q))}, ${lifeWord(q.lives)}"><img alt="" src="${face(q)}"><span><small>${label}</small><b>${esc(nameOf(q))}</b><i>${heart}${q.lives}</i></span></button>`;
    const rest = m.pilots.filter((q) => !q.human && q.seat !== opp.seat).map((q) => `<button class="mate ${q.lives <= 0 ? 'out' : ''}" data-a="who${q.seat}" aria-label="${esc(nameOf(q))}, ${lifeWord(q.lives)}"><img alt="" src="${face(q)}"><i>${heart}${q.lives}</i></button>`).join('');
    const card = (id: string | null, i: number) => {
      if (!id) return `<div class="card gone"></div>`;
      const d = PARTS[id], pair = own.some((o) => o!.id === id && o!.star === 1), kin = !pair && own.some((o) => o!.id === id);
      return `<button class="card ${this.sel?.k === 'shop' && this.sel.i === i ? 'sel' : ''} ${pair ? 'can' : ''} ${p.nuts < d.cost ? 'poor' : ''}" style="--fc:${fc(id)}" data-loc="shop:${i}" aria-label="${d.name}, ${d.cost} ${L('Muttern', 'nuts')}">${mark(id)}<img alt="" src="${this.stage.icon(id, 1)}"><b class="${d.name.length > 9 ? 'long' : ''}">${d.name}</b>${pair ? '<em>★★</em>' : kin ? '<em>★</em>' : ''}<span>${d.cost} ${nut}</span></button>`;
    };
    const bench = p.bench.map((q, i) => { const l: Loc = { k: 'bench', i }; const mg = selPart && this.sel && !sameLoc(l, this.sel) && canMerge(selPart, q); return `<button class="slot ${sameLoc(this.sel, l) ? 'sel' : ''} ${mg ? 'mrg' : ''}" data-loc="bench:${i}" aria-label="${L('Bank', 'Bench')} ${i + 1}${q ? ', ' + PARTS[q.id].name : L(', leer', ', empty')}">${q ? `${mark(q.id)}<img alt="" src="${this.stage.icon(q.id, q.star)}"><span class="stars">${stars(q.star)}</span>` : ''}</button>`; }).join('');
    const up = p.spec.level < MAX_LEVEL ? `<button class="upg ${p.nuts >= p.upCost ? 'yes' : ''}" data-a="up"><b>${L('Ausbau', 'Upgrade')}</b><small>+ ${MOUNT_NAMES[LEVEL_MOUNTS[p.spec.level + 1].at(-1)!]}</small><span>${p.upCost} ${nut}</span></button>` : `<div class="upg"><b>${L('Voll', 'Maxed')}</b><small>${L('ausgebaut', 'out')}</small></div>`;
    $('ui').innerHTML = `<div class="top"><div class="line">${duel(p, L('Dein Bot', 'Your bot'), 'me')}<b class="versus">vs</b>${duel(foe, opp.copy ? L('Gegner (Kopie)', 'Opponent (copy)') : L('Nächster Gegner', 'Next opponent'), 'foe')}<button class="icon-btn" data-a="menu" aria-label="${L('Menü', 'Menu')}"><svg viewBox="0 0 20 20"><path d="M2 5h16M2 10h16M2 15h16"/></svg></button></div>
      <div class="line low"><button class="wet ${wx}" data-a="weather">${L('Runde', 'Round')} ${m.round}<b>${weatherName(wx)}</b></button><div class="rest"><small>${rest ? L('Auch dabei', 'Also in') : ''}</small>${rest}</div></div></div>
      <div class="fams">${FAMILY_IDS.filter((f) => cnt[f] > 0).map((f) => `<button class="fam ${cnt[f] >= 2 ? 'on' : ''}" style="--fc:var(--${f})" data-a="fam-${f}">${FAMILIES[f].name}<i>${[0, 1, 2, 3].map((i) => `<u class="${i < cnt[f] ? 'f' : ''}"></u>`).join('')}</i></button>`).join('')}${p.spec.mods.map((id) => `<button class="fam" style="--fc:var(--ink)" data-a="mod-${id}">${MOD_BY_ID[id].name}</button>`).join('')}</div>
      <div class="deck"><div class="purse">${p.nuts} ${nut}</div><div class="plate">${this.plate(pv)}</div>
      <div class="bench">${bench}${up}</div>
      <div class="lower"><div class="shop">${p.shop.map(card).join('')}</div>
      <div class="bar"><button class="sq ${!p.freeRoll && p.nuts < ROLL_COST ? 'dim' : ''}" data-a="roll"><b>${L('Neue Ware', 'New stock')}</b>${p.freeRoll ? L('gratis', 'free') : `${ROLL_COST} ${nut}`}</button><button class="sq ${p.frozen ? 'on' : ''}" data-a="lock"><b>${p.frozen ? L('Liegt fest', 'Held') : L('Festhalten', 'Hold')}</b>${p.frozen ? L('bleibt da', 'stays here') : L('für später', 'for later')}</button><button class="go" data-a="go">${L('Kampf', 'Fight')}</button></div>
      <div class="sellzone" data-sell="1"><span></span></div></div></div>`;
    this.renderSockets(pv.spec); this.measure();
  }

  private plate(pv: { spec: BotSpec; at: Loc | null; trial: boolean }): string {
    const p = this.me;
    if (this.sel) {
      const q = getPart(p, this.sel);
      if (q) {
        const d = PARTS[q.id];
        const shop = this.sel.k === 'shop';
        const target = shop ? autoTarget(p, q.id) : null, mg = target && canMerge(getPart(p, target), { ...q, uid: -5 });
        const we = weatherEffect(this.m!.weather, d), sky = we ? `<p class="${we > 0 ? 'good' : 'bad'}">${weatherName(this.m!.weather)}: ${we > 0 ? L('hilft diesem Teil', 'helps this part') : L('schadet diesem Teil', 'hurts this part')}</p>` : '';
        const at = pv.at?.k === 'mount' && d.kind !== 'drive' && (!shop || pv.trial) ? pv.at.m : null, cover = at ? coverText(d, at, p.spec.chassis) : '';
        const line = shop && at ? `<p class="tip">${L('Probe', 'Trial')} ${MOUNT_NAMES[at]}: ${cover}</p>` : `<p class="tip">${d.tip}</p>`;
        return `<div class="t"><h2>${d.name}<span class="s">${stars(q.star)}</span></h2><p>${statLine(d, q.star)}</p><p>${!shop && cover ? cover : d.blurb}</p>${sky || line}</div>${shop ? `<button class="act" data-a="buy" ${p.nuts < d.cost ? 'disabled' : ''}>${mg ? L('Ver&shy;schmelzen', 'Merge') : L('Kaufen', 'Buy')}</button>` : `<div class="acts"><button class="act forge" data-a="forge" ${p.forged ? 'disabled' : ''}>${p.forged ? L('Esse kalt', 'Forge cold') : L('Umschmieden', 'Reforge')}</button><button class="act sell" data-a="sell">${L('Verkaufen', 'Sell')} +${sellValue(q)} ${nut}</button></div>`}`;
      }
      if (this.sel.k === 'mount' || this.sel.k === 'drive') return `<div class="t"><h2>${MOUNT_NAMES[this.sel.k === 'drive' ? 'drive' : this.sel.m]}</h2><p>${this.sel.k === 'drive' ? L('Stahlräder ab Werk. Zieh ein anderes Fahrwerk hierher.', 'Stock steel wheels. Drag another drive here.') : this.sel.m === 'roof' ? L('Basiskanone ab Werk. Dachwaffen drehen sich rundum.', 'Stock basic cannon. Roof weapons turn all the way round.') : L('Frei. Zieh ein Teil hierher.', 'Free. Drag a part here.')}</p></div>`;
    }
    const t = describeTactic(p.spec, this.m!.weather), r = this.m!.round;
    const hint = r <= 4 && !this.hintDone.has(r) && this.meta.games === 0 ? hints()[r - 1] : `${cap(t.detail)}. ${t.lead && t.lead.def.id !== 'basiskanone' ? `${L('Vorgabe', 'Set by')}: ${t.lead.def.name}. ` : ''}${maxHull(p.spec)} ${L('Rumpf', 'hull')}.`;
    return `<div class="t"><h2>${t.label}</h2><p>${hint}</p></div><button class="act sell" data-a="test">${L('Probe&shy;lauf', 'Test run')}</button>`;
  }

  private renderSockets(spec: BotSpec) {
    const p = this.me, sel = this.sel ? getPart(p, this.sel) : null, dragging = this.drag?.on ? getPart(p, this.drag.loc) : null, act = dragging ?? sel;
    const from = this.drag?.on ? this.drag.loc : this.sel;
    const locs: Loc[] = [{ k: 'drive' }, ...LEVEL_MOUNTS[p.spec.level].map((m): Loc => ({ k: 'mount', m }))];
    $('sockets').innerHTML = locs.map((l) => {
      const q = getPart(p, l), name = MOUNT_NAMES[l.k === 'drive' ? 'drive' : (l as { m: Mount }).m];
      const ok = act && !sameLoc(l, from) && fits(act.id, l, spec), mg = ok && canMerge(act, q);
      return `<button class="sock ${q ? 'full' : ''} ${sameLoc(l, this.sel) ? 'sel' : ''} ${mg ? 'mrg' : ok ? 'can' : ''}" data-loc="${locKey(l)}" aria-label="${name}${q ? ', ' + PARTS[q.id].name : L(', frei', ', free')}"><i>${mg ? '★' : q ? stars(q.star) : l.k === 'drive' || (l as { m: Mount }).m === 'roof' ? (ok ? '+' : '·') : '+'}</i><small>${name}</small></button>`;
    }).join('') + `<div class="foe-mark">${L('Gegner', 'Enemy')}</div>`;
    this.placeSockets();
  }
  private placeSockets() {
    for (const e of $('sockets').children) { if (e.className === 'foe-mark') { const f = this.stage.foeMark(), st = (e as HTMLElement).style; st.display = f ? '' : 'none'; if (f) { st.left = `${Math.max(30, Math.min(this.W - 30, f.x))}px`; st.top = `${f.y}px`; } continue; } const l = parseLoc((e as HTMLElement).dataset.loc!); const s = this.stage.socket(l.k === 'drive' ? 'drive' : (l as { m: Mount }).m); if (!s) continue; const st = (e as HTMLElement).style; st.left = `${Math.max(24, Math.min(this.W - 24, s.x))}px`; st.top = `${s.y}px`; e.classList.toggle('behind', s.behind); }
  }

  private after(o: Outcome, sound: string, pulse?: Loc) {
    if (!o.ok) { audio.play('no'); this.toast(o.why); return false; }
    const at = o.at ?? pulse; this.hintDone.add(this.m!.round);
    if (o.merged) { audio.play(sound === 'forge' ? 'forge' : 'merge', { rate: 1 + (o.merged.star - 2) * 0.12 }); buzz([15, 25, 40]); this.toast(`${PARTS[o.merged.id].name} ${stars(o.merged.star)}`, true); }
    else {
      audio.play(sound); const q = o.at && o.at.k !== 'bench' && ['buy', 'mount'].includes(sound) ? getPart(this.me, o.at) : null, fam = q && PARTS[q.id].fam;
      if (fam) audio.play(fam, { delay: 0.1 });
    }
    this.sel = null; this.save(); this.render(at?.k === 'mount' ? at.m : at?.k === 'drive' ? 'drive' : undefined); return true;
  }
  private tap(l: Loc) {
    const p = this.me, q = getPart(p, l);
    if (this.sel && !sameLoc(this.sel, l) && l.k !== 'shop') {
      const s = getPart(p, this.sel);
      if (s && fits(s.id, l, p.spec) && (this.sel.k !== 'shop' || !q || canMerge(q, { ...s, uid: -5 }) || l.k !== 'bench')) {
        // Zweiter Tipp auf ein Ziel: kaufen oder umstecken.
        if (this.sel.k === 'shop') { this.after(buy(this.m!, p, this.sel.i, l), 'buy'); return; }
        this.after(move(p, this.sel, l), 'mount'); return;
      }
    }
    if (sameLoc(this.sel, l)) { if (l.k === 'shop') { this.after(buy(this.m!, p, l.i), 'buy'); return; } this.sel = null; }
    else this.sel = q || l.k === 'mount' || l.k === 'drive' ? l : null;
    audio.play('pick'); this.render(this.sel?.k === 'mount' ? this.sel.m : undefined);
  }

  // ---------- Eingabe ----------
  private input() {
    const app = $('app'); let rot = false, rx = 0;
    app.addEventListener('pointerdown', (e) => {
      audio.unlock(); const t = (e.target as HTMLElement).closest<HTMLElement>('[data-loc]');
      if (this.screen === 'shop' && t && !this.drag && !$('modal').firstChild) { this.drag = { loc: parseLoc(t.dataset.loc!), x: e.clientX, y: e.clientY, on: false, hot: null }; e.preventDefault(); return; }
      if (this.screen !== 'fight' && ((e.target as HTMLElement).id === 'view' || !(e.target as HTMLElement).closest('#ui > *, #modal > *'))) { rot = true; rx = e.clientX; }
      if (this.screen === 'fight' && !this.test) this.stage.skipIntro();
    });
    window.addEventListener('pointermove', (e) => {
      if (rot) { this.stage.rotate(e.clientX - rx); rx = e.clientX; return; }
      const d = this.drag; if (!d) return;
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
        const q = getPart(this.me, d.loc); if (!q) { this.drag = null; return; }
        d.on = true; this.sel = null; audio.play('pick'); const g = $('ghost'); g.innerHTML = `<img alt="" src="${this.stage.icon(q.id, q.star)}">`; g.style.display = 'block';
        this.render();
        if (d.loc.k !== 'shop') { $('app').classList.add('dragging-own'); document.querySelector('.sellzone span')!.innerHTML = `${L('Verkaufen', 'Sell')} +${sellValue(q)} ${nut}`; }
        for (const el of document.querySelectorAll<HTMLElement>('.slot')) { const l = parseLoc(el.dataset.loc!); if (!sameLoc(l, d.loc)) el.classList.add(canMerge(getPart(this.me, l), q) ? 'mrg' : 'can'); }
      }
      $('ghost').style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      const hot = this.dropAt(e.clientX, e.clientY);
      if (hot !== d.hot) { d.hot = hot; for (const s of document.querySelectorAll<HTMLElement>('.sock')) s.classList.toggle('hot', s.dataset.loc === hot); document.querySelector('.sellzone')?.classList.toggle('hot', hot === 'sell'); if (hot) { audio.play('tick'); const q = getPart(this.me, d.loc); const l = hot !== 'sell' ? parseLoc(hot) : null; this.stage.showArc(q && l?.k === 'mount' ? q.id : null, l?.k === 'mount' ? l.m : null); } }
    });
    const end = (e: PointerEvent) => {
      rot = false; const d = this.drag; if (!d) return; this.drag = null;
      if (!d.on) { if (e.type === 'pointerup') this.tap(d.loc); return; }
      $('ghost').style.display = 'none'; $('app').classList.remove('dragging-own');
      const hot = e.type === 'pointerup' ? this.dropAt(e.clientX, e.clientY, d.loc) : null;
      let done = false;
      if (hot === 'sell') done = this.after(sell(this.me, d.loc), 'sell');
      else if (hot && !sameLoc(parseLoc(hot), d.loc)) { const l = parseLoc(hot); done = d.loc.k === 'shop' ? this.after(buy(this.m!, this.me, d.loc.i, l), 'buy') : this.after(move(this.me, d.loc, l), 'mount', l); }
      if (!done) this.render();
    };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    app.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (t && !(t as HTMLButtonElement).disabled) this.action(t.dataset.a!); });
    // Tastatur: Enter auf einem Platz wirkt wie Antippen.
    app.addEventListener('keydown', (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-loc]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const k = t.dataset.loc!; this.tap(parseLoc(k)); document.querySelector<HTMLElement>(`[data-loc="${k}"]`)?.focus(); } });
    // Auf dem Handy zählt erst das Loslassen als Berührung, die den Ton freigibt.
    for (const t of ['pointerup', 'touchend', 'keydown']) window.addEventListener(t, () => audio.unlock(), { capture: true, passive: true });
    for (const t of ['input', 'change'] as const) app.addEventListener(t, (e) => { const q = e.target as HTMLInputElement; if (q.dataset?.vol) this.slide(q, t === 'change'); });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private dropAt(x: number, y: number, from = this.drag?.loc): string | null {
    const r = $('app').getBoundingClientRect(), deck = document.querySelector('.deck')?.getBoundingClientRect(); const q = from ? getPart(this.me, from) : null; if (!q || !deck) return null;
    if (y < deck.top + 10) {
      let best: string | null = null, bd = 95;
      for (const el of document.querySelectorAll<HTMLElement>('.sock')) { const l = parseLoc(el.dataset.loc!); if (!fits(q.id, l, this.me.spec)) continue; const d = Math.hypot(parseFloat(el.style.left) - (x - r.left), parseFloat(el.style.top) - (y - 24 - r.top)); const lim = PARTS[q.id].kind === 'drive' ? 220 : 95; if (d < Math.max(bd, lim === 220 ? 220 : 0) && (best === null || d < bd)) { bd = d; best = el.dataset.loc!; } }
      return best;
    }
    for (const el of document.querySelectorAll<HTMLElement>('.slot')) { const b = el.getBoundingClientRect(); if (x > b.left && x < b.right && y > b.top - 8 && y < b.bottom + 8) return el.dataset.loc!; }
    const s = document.querySelector('.lower')!.getBoundingClientRect(); return from!.k !== 'shop' && y > s.top ? 'sell' : null;
  }

  private action(a: string) {
    const p = this.m?.pilots[0];
    if (a.startsWith('ch')) { const k = Object.keys(CHASSIS), i = k.indexOf(this.meta.chassis); this.meta.chassis = k[(i + (a === 'ch+' ? 1 : 3)) % 4]; audio.play('mount'); this.save(); this.showTitle(); this.stage.showShop(this.titleSpec(), this.paintOf(0), 'all'); return; }
    if (a.startsWith('paint')) { this.meta.paint = Number(a.slice(5)); audio.play('pick'); this.save(); this.showTitle(); return; }
    if (a.startsWith('diff-')) { this.meta.diff = a.slice(5) as Difficulty; audio.play('pick'); this.save(); this.showTitle(); return; }
    if (a.startsWith('who')) { { const q = this.m!.pilots[Number(a.slice(3))]; if (q.human) audio.play('open'); else audio.play('radio', { rate: voice(q.profile) }); } this.inspect(Number(a.slice(3))); return; }
    if (a.startsWith('fam-')) { audio.play(a.slice(4)); this.famInfo(); return; }
    if (a.startsWith('mod-')) { const q = MOD_BY_ID[a.slice(4)]; this.toast(`${q.name}: ${q.text}`, true); return; }
    if (a.startsWith('take-')) { takeFreight(this.m!, p!, a.slice(5)); audio.play('level'); buzz(30); $('modal').innerHTML = ''; this.save(); this.render('all'); return; }
    if (a.startsWith('forge-')) { const id = a.slice(6), l = this.sel; if (l && this.after(forge(this.m!, p!, l, id), 'forge')) $('modal').innerHTML = ''; return; }
    switch (a) {
      case 'forge': if (this.sel) this.forgeSheet(this.sel); break;
      case 'weather': audio.play('open'); this.weatherSheet(); break;
      case 'lang': {
        const l: Lang = getLang() === 'de' ? 'en' : 'de'; this.meta.lang = l; applyLang(l); audio.play('tick'); this.save();
        if (this.screen === 'title') this.showTitle(); else { this.render(); this.menu(); } break;
      }
      case 'start': this.start(); break;
      case 'buy': if (this.sel?.k === 'shop') this.after(buy(this.m!, p!, this.sel.i), 'buy'); break;
      case 'sell': if (this.sel) this.after(sell(p!, this.sel), 'sell'); break;
      case 'roll': this.after(roll(this.m!, p!), 'roll'); break;
      case 'lock': p!.frozen = !p!.frozen; audio.play('lock'); this.save(); this.render(); break;
      case 'up': { const o = upgrade(p!); if (this.after(o, 'level')) { this.render('all'); buzz(40); } break; }
      case 'test': this.testRun(); break;
      case 'go': this.lockIn(); break;
      case 'speed': this.speed = this.speed >= 3 ? 1 : this.speed + 1; localStorage.setItem('wr-speed', String(this.speed)); this.stage.speed = this.speed; { const b = document.querySelector('[data-a=speed]')!; b.textContent = `${this.speed}×`; b.classList.toggle('on', this.speed > 1); } audio.play('tick'); break;
      case 'skip': this.skip(); break;
      case 'back': this.showShop(); break;
      case 'again': this.fight(true); break;
      case 'next': this.commit(); break;
      case 'close': this.closeSheet(); audio.play('close'); break;
      case 'menu': audio.play('open'); this.menu(); break;
      case 'sound': audio.play('open'); if (this.screen === 'fight') this.stage.paused = true; this.soundSheet(); break;
      case 'help': audio.play('open'); this.help(); break;
      case 'mute': audio.change({ on: !audio.set.on }); audio.play('pick'); this.showSound(); break;
      case 'quit': this.m = null; this.save(); this.showTitle(); break;
      case 'title': this.showTitle(); break;
    }
  }

  // ---------- Tafeln ----------
  private sheet(html: string, shade = true) { this.toastT = 0; $('toast').className = ''; $('modal').innerHTML = `${shade ? '<div class="shade" data-a="close"></div>' : ''}<div class="sheet">${html}</div>`; }
  private menu() { this.sheet(`<h1 style="margin-bottom:12px">${L('Pause', 'Paused')}</h1><div class="seg"><button data-a="lang" class="${getLang() === 'de' ? 'on' : ''}" ${getLang() === 'de' ? 'disabled' : ''}>Deutsch</button><button data-a="lang" class="${getLang() === 'en' ? 'on' : ''}" ${getLang() === 'en' ? 'disabled' : ''}>English</button></div>${this.soundPanel()}<button class="sq wide" style="width:100%;margin-bottom:8px" data-a="help"><b>${L('So geht’s', 'How to play')}</b></button><div class="two"><button class="sq" data-a="quit"><b>${L('Aufgeben', 'Give up')}</b>${L('zur Startseite', 'to the start page')}</button><button class="go" data-a="close">${L('Weiter', 'Resume')}</button></div>`); }
  /** Regler für den Ton, im Menü und auf der eigenen Tafel. */
  private soundPanel(): string {
    const s = audio.set, row = (k: 'vol' | 'sfx' | 'music', name: string) => { const v = Math.round(s[k] * 100); return `<label class="vol"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${v}" data-vol="${k}" style="--v:${v}%" aria-label="${name}"><output>${v}</output></label>`; };
    return `<div class="sound ${s.on ? '' : 'off'}" id="sound"><button class="ton" data-a="mute" role="switch" aria-checked="${s.on}">${speaker(s.on)}<b>${L('Ton', 'Sound')}</b><i>${s.on ? L('an', 'on') : L('aus', 'off')}</i></button>${row('vol', L('Gesamt', 'Overall'))}${row('sfx', L('Effekte', 'Effects'))}${row('music', L('Musik', 'Music'))}</div>`;
  }
  private soundSheet() { this.sheet(`<h1 style="margin-bottom:12px">${L('Ton', 'Sound')}</h1>${this.soundPanel()}<button class="go wide" data-a="close">${L('Fertig', 'Done')}</button>`); }
  /** Regler und Lautsprecherknöpfe nachziehen, ohne die Tafel neu aufzubauen. */
  private showSound() {
    const s = audio.set, box = document.getElementById('sound'); if (box) { const had = box.contains(document.activeElement); box.outerHTML = this.soundPanel(); if (had) document.querySelector<HTMLElement>('#sound .ton')?.focus(); }
    for (const e of document.querySelectorAll('.spk')) e.innerHTML = speaker(s.on);
  }
  private slide(e: HTMLInputElement, done: boolean) {
    const k = e.dataset.vol as 'vol' | 'sfx' | 'music', v = Number(e.value) / 100, was = audio.set.on;
    // Wer am Regler dreht, will etwas hören.
    audio.change(was ? { [k]: v } : { [k]: v, on: true }); e.style.setProperty('--v', `${e.value}%`); e.nextElementSibling!.textContent = e.value;
    if (!was) { document.getElementById('sound')?.classList.remove('off'); const t = document.querySelector('#sound .ton')!; t.setAttribute('aria-checked', 'true'); t.innerHTML = `${speaker(true)}<b>${L('Ton', 'Sound')}</b><i>${L('an', 'on')}</i>`; for (const q of document.querySelectorAll('.spk')) q.innerHTML = speaker(true); }
    if (k !== 'music') audio.play(done ? 'mount' : 'tick');
  }
  private closeSheet() { $('modal').innerHTML = ''; this.stage.paused = false; }
  private help() {
    const li = (h: string, t: string) => `<div class="li" style="--fc:var(--kipp)"><div><b>${h}</b><br>${t}</div></div>`;
    this.sheet(`<h1>${L('So geht’s', 'How to play')}</h1><div class="list">${[
      li(L('Der Platz ist der Plan', 'The spot is the plan'), L('Eine Säge vorn sucht Kontakt. Nagler links lassen den Bot Breitseiten fahren. Ein Laser am Heck schießt im Wegfahren.', 'A saw in front goes in close. Nailers on the left make the bot fire broadsides. A laser at the rear shoots while driving off.')),
      li(L('Die kürzeste Waffe führt', 'The shortest weapon leads'), L('Der Bot fährt so nah heran, dass die Waffe mit der kürzesten Reichweite trifft, und zeigt ihre Seite zum Gegner. Der rote Pfeil in der Werkstatt zeigt, wo er den Gegner haben will.', 'The bot gets close enough for its shortest-range weapon to hit and points that side at the enemy. The red arrow in the workshop shows where it wants the enemy.')),
      li(L('Wer wohin zielt', 'What aims where'), L('Dachwaffen drehen rundum. Schusswaffen an der Seite zielen auch nach vorn und hinten, laden dabei aber 25 % langsamer. Sägen an der Seite liegen flach. Spundwand und Kugelfisch schützen nur die Seite, an der sie sitzen, das Schild den ganzen Bot.', 'Roof weapons turn all the way round. Guns on a side also aim forward and back, but reload 25% slower there. Saws on a side lie flat. Bulkhead and pufferfish protect only the side they sit on, the shield covers the whole bot.')),
      li(L('Zwei werden eins', 'Two become one'), L('Zwei gleiche Teile mit gleich vielen Sternen verschmelzen von selbst, egal wo sie liegen. Bis ★★★★.', 'Two identical parts with the same stars merge on their own, wherever they are. Up to ★★★★.')),
      li(L('Das Wetter wechselt', 'The weather changes'), L('Es steht oben links und gilt für den nächsten Kampf. Grüne Pfeile an den Teilen: gut für heute. Rote: schlecht.', 'See the top left. It applies to the next fight. Green arrows on parts: good for today. Red: bad.')),
      li(L('Umschmieden', 'Reforge'), L('Einmal pro Runde wird aus einem Teil ein anderes. Die Sterne bleiben. So wechselst du die Waffe, ohne neu anzufangen.', 'Once per round, turn one part into another. It keeps its stars, so you can switch weapons without starting over.')),
      li(L('Waffen halten, Technik reißt ab', 'Weapons hold, gadgets tear off'), L('Jeder Treffer trifft eine Seite. Was dort sitzt, fängt ihn ab. Waffen schießen beschädigt halb so schnell weiter, Schilde und Technik gehen verloren. Nach dem Kampf ist alles wieder heil.', 'Every hit lands on one side, and the part there takes it. Damaged weapons keep firing at half speed, shields and gadgets fall off. After the fight everything is whole again.')),
      li(L('Baureihen', 'Product lines'), L('Zwei oder vier Teile einer Farbe geben einen Bonus. Tippe links auf die Farbe.', 'Two or four parts of one color give a bonus. Tap the color on the left.')),
      li(L('Die Flut', 'The tide'), L(`Nach ${TIDE_START} Sekunden bricht das Dock von außen weg. Im Wasser rostet man schnell.`, `After ${TIDE_START} seconds the dock breaks away from the outside. You rust quickly in the water.`)),
    ].join('')}</div><button class="go wide" data-a="close">${L('Alles klar', 'Got it')}</button>`);
  }
  private famInfo() {
    const c = familyCounts(this.me.spec);
    this.sheet(`<h1>${L('Baureihen', 'Product lines')}</h1><div class="list">${FAMILY_IDS.map((f) => `<div class="li" style="--fc:var(--${f})"><div><b>${FAMILIES[f].name} ${c[f]}</b><br>${c[f] >= 2 && c[f] < 4 ? '<span style="color:var(--kipp)">' : '<span>'}2 ${L('Teile', 'parts')}: ${FAMILIES[f].two}</span><br>${c[f] >= 4 ? '<span style="color:var(--kipp)">' : '<span>'}4 ${L('Teile', 'parts')}: ${FAMILIES[f].four}</span></div></div>`).join('')}</div><button class="go wide" data-a="close">${L('Zurück', 'Back')}</button>`);
  }
  private weatherSheet() {
    const w = this.m!.weather, seen = new Set<string>(), p = this.me;
    const pick = (s: 1 | -1) => [...allLocs(p).map((l) => getPart(p, l)?.id), ...p.shop].filter((id): id is string => { if (!id || seen.has(id) || weatherEffect(w, PARTS[id]) !== s) return false; seen.add(id); return true; });
    const row = (ids: string[], h: string, c: string) => (ids.length ? `<div class="li" style="--fc:var(--${c})"><div><b>${h}</b><div class="mini">${ids.map((id) => `<span><img alt="" src="${this.stage.icon(id, 1)}">${PARTS[id].name}</span>`).join('')}</div></div></div>` : '');
    this.sheet(`<h1>${weatherName(w)}</h1><p>${weatherText(w)} ${L('Gilt für alle Kämpfe dieser Runde.', 'Applies to every fight this round.')}</p><div class="list">${row(pick(1), L('Hilft', 'Helps'), 'ok')}${row(pick(-1), L('Schadet', 'Hurts'), 'foe')}</div><button class="go wide" data-a="close">${L('Zurück', 'Back')}</button>`);
  }
  private forgeSheet(l: Loc) {
    const m = this.m!, p = this.me, q = getPart(p, l); if (!q) return; audio.play('pick');
    this.sheet(`<h1>${L('Umschmieden', 'Reforge')}</h1><p>${L(`Aus ${PARTS[q.id].name} ${stars(q.star)} wird ein anderes Teil. Die Sterne bleiben, wertvollere Teile kosten Aufpreis.`, `Turn ${PARTS[q.id].name} ${stars(q.star)} into another part. It keeps its stars, more valuable parts cost extra.`)}</p>${forgeOffers(m, p, l).map((id) => { const e = weatherEffect(m.weather, PARTS[id]); const c = forgeCost(q, id), poor = p.nuts < c; return `<button ${poor ? 'disabled' : ''} class="freight fg ${poor ? 'dim' : ''}" style="--fc:${fc(id)}" data-a="forge-${id}"><img alt="" src="${this.stage.icon(id, q.star)}"><div><b>${PARTS[id].name} ${stars(q.star)}</b><span>${PARTS[id].blurb}${e ? ` ${weatherName(m.weather)}: ${e > 0 ? L('hilft', 'helps') : L('schadet', 'hurts')}.` : ''}</span></div><em>${c} ${nut}</em></button>`; }).join('')}<button class="sq wide" style="margin-top:8px" data-a="close"><b>${L('Doch nicht', 'Never mind')}</b></button>`);
  }
  private inspect(seat: number) {
    const m = this.m!, q = m.pilots[seat], spec = q.human ? q.spec : m.seen[seat], prof = PROFILE_BY_ID[q.profile], t = describeTactic(spec, m.weather);
    const next = !q.human && opponentOf(m, 0)?.seat === seat;
    const items = [spec.drive, ...LEVEL_MOUNTS[spec.level].map((x) => spec.mounts[x])]; const names = [MOUNT_NAMES.drive, ...LEVEL_MOUNTS[spec.level].map((x) => MOUNT_NAMES[x])];
    const rows = items.map((x, i) => (x ? `<div class="li" style="--fc:${fc(x.id)}"><img alt="" src="${this.stage.icon(x.id, x.star)}"><div><b>${PARTS[x.id].name} ${stars(x.star)}</b><br><small>${names[i]}. ${PARTS[x.id].blurb}</small></div></div>` : '')).join('');
    const tag = next ? `<em class="flag foe">${L('Nächster Gegner', 'Next opponent')}</em>` : q.human ? `<em class="flag">${L('Dein Bot', 'Your bot')}</em>` : '';
    this.sheet(`<div style="display:flex;gap:12px;align-items:center"><img alt="" width="126" height="126" src="${this.stage.portrait(spec, this.paintOf(seat))}"><div>${tag}<h1>${esc(nameOf(q))}</h1><p style="font-size:18px;margin-top:6px">${q.human ? CHASSIS[spec.chassis].perk : q$(prof.hello[(m.round + seat) % 3])}</p><p style="color:var(--dim)">${lifeWord(q.lives)}. ${t.label}. ${maxHull(spec)} ${L('Rumpf', 'hull')}.</p></div></div><div class="list">${rows || `<div class="li"><div>${L('Noch alles ab Werk.', 'Still all stock parts.')}</div></div>`}${spec.mods.map((x) => `<div class="li"><div><b>${MOD_BY_ID[x].name}</b><br><small>${MOD_BY_ID[x].text}</small></div></div>`).join('')}</div>${q.human ? '' : `<p style="color:var(--dim);font-size:15px;margin:0 0 8px">${L('Computergegner. Stand vom letzten Kampf, vielleicht baut er gerade um.', 'Computer opponent, as seen in its last fight. It may be rebuilding right now.')}</p>`}<button class="go wide" data-a="close">${L('Zurück', 'Back')}</button>`);
  }
  private showFreight() {
    const cols = ['var(--werft)', 'var(--umspannwerk)', 'var(--fischerei)'];
    audio.play('horn');
    this.sheet(`<h1>${L('Fracht!', 'Cargo!')}</h1><p>${L('Der Kran setzt drei Kisten ab. Eine darfst du behalten, sie bleibt für die ganze Partie.', 'The crane drops three crates. Keep one, it lasts the whole game.')}</p>${this.me.freight!.map((id, i) => `<button class="freight" style="--fc:${cols[i]}" data-a="take-${id}"><b>${MOD_BY_ID[id].name}</b><span>${MOD_BY_ID[id].text}</span></button>`).join('')}`, false);
  }

  // ---------- Kampf ----------
  private testRun() {
    const d = emptySpec('klotz'); d.level = 3; d.mods = ['ballast'];
    const b = new Battle(structuredClone(this.me.spec), d, TEST_ARENA, 42, [0, 0], { dummy: true, weather: this.m!.weather });
    b.bots[1].hp = b.bots[1].maxHp = 600; b.bots[1].y = -2.5; b.bots[1].parts = [];
    this.test = true; this.screen = 'fight'; this.battle = b; this.sel = null; $('sockets').innerHTML = '';
    $('ui').innerHTML = `<div class="top"><div class="round st" style="color:var(--kipp)">${L('Probelauf', 'Test run')}</div></div><div class="ctrl"><div class="tick">${describeTactic(this.me.spec, this.m!.weather).label}. ${cap(describeTactic(this.me.spec, this.m!.weather).detail)}.</div><button data-a="back">${L('Zurück', 'Back')}</button></div>`;
    this.measure(); this.stage.speed = 1; audio.play('radio');
    this.stage.startFight(b, 'dock', [this.paintOf(0), { main: 0x8d8f86, dark: 0x3b4244, number: '?', eye: 0x553322 }], this.hooks(), { dummy: true, limit: 9, intro: 0.5 });
  }
  /** Bauphase beenden: erst bauen die KI-Piloten, dann steht der Kampf fest. */
  private lockIn() {
    const m = this.m!; this.sel = null; this.hintDone.add(m.round);
    for (const p of m.pilots) if (!p.human && p.lives > 0) aiTurn(m, p);
    m.locked = true; this.save(); audio.play('horn'); this.fight();
  }
  private fight(replay = false) {
    const m = this.m!, pair = m.pairs.find((q) => q.a === 0 || (q.b === 0 && !q.copy))!, flip = pair.a !== 0;
    const foe = flip ? pair.a : pair.b;
    if (!replay) this.others = m.pairs.filter((q) => q !== pair).map((q) => { const b = createBattle(m, q); return { pair: q, result: b.run(), maxHp: [b.bots[0].maxHp, b.bots[1].maxHp] }; });
    const b = createBattle(m, pair, flip); this.battle = b; this.test = false; this.screen = 'fight'; this.flags = { firstBreak: '', netted: 0, dodged: 0, tide: false }; this.lastSec = 0; this.alarmed = false;
    $('sockets').innerHTML = ''; $('modal').innerHTML = ''; $('nums').innerHTML = ''; this.ticker = '';
    const q = m.pilots[foe], prof = PROFILE_BY_ID[q.profile];
    const side = (i: 0 | 1, name: string) => `<div class="side ${i ? 'r' : ''}"><h3><span>${esc(name)}</span><small id="hpn${i}"></small></h3><div class="hp"><u id="hu${i}"></u><i id="hi${i}"></i></div><div class="pips">${b.bots[i].parts.map((p, j) => `<div class="pip" id="pp${i}-${j}" style="--h:1"><img alt="" src="${this.stage.icon(p.def.id, p.star)}"></div>`).join('')}</div></div>`;
    $('ui').innerHTML = `<div class="hud">${side(0, L('Du', 'You'))}<div class="clock" id="clock">${b.tideStart}</div>${side(1, nameOf(q))}</div><div class="vs" id="vs" style="--c:${hex(this.paintOf(foe).main)}"><h1>${esc(nameOf(q))}</h1><p>${q$(prof.hello[(m.round + foe) % 3])}</p>${m.weather === 'klar' ? '' : `<p class="wxl"><b>${weatherName(m.weather)}</b> ${weatherText(m.weather)}</p>`}</div><div class="who me" id="who0">${L('Du', 'You')}</div><div class="who" id="who1">${esc(nameOf(q))}</div>
      <div class="ctrl" style="visibility:hidden"><div class="tick" id="tick"></div><button data-a="speed" class="${this.speed > 1 ? 'on' : ''}">${this.speed}×</button>${spk()}<button data-a="skip" aria-label="${L('Zum Ergebnis', 'Skip to result')}">»</button></div>`;
    this.toastT = 0; $('toast').className = '';
    this.measure(); audio.setMood('fight', 0, m.round - 1); audio.ambience(m.weather); audio.play('radio', { rate: voice(q.profile), delay: 0.25 }); this.stage.speed = this.speed;
    this.stage.startFight(b, m.arena, [this.paintOf(0), this.paintOf(foe)], this.hooks(), { intro: replay ? 0.6 : 2 });
  }
  private hooks() {
    return {
      onNumber: (x: number, y: number, t: string, cls: string) => { const n = $('nums'); if (n.childElementCount > 26) n.firstElementChild!.remove(); const e = document.createElement('div'); e.className = `num ${cls}`; e.textContent = t; e.style.left = `${Math.max(t.length > 7 ? 85 : 50, Math.min(this.W - (t.length > 7 ? 85 : 50), x))}px`; e.style.top = `${y}px`; e.addEventListener('animationend', () => e.remove()); n.append(e); },
      onHud: (b: Battle) => this.hud(b), onEvent: (e: Ev, b: Battle) => this.tickEvent(e, b), onEnd: (b: Battle) => (this.test ? this.showShop() : this.result(b)),
    };
  }
  private hud(b: Battle) {
    if (this.test) return;
    const f = this.stage.fight!; const vs = document.getElementById('vs');
    if (vs && f.intro <= 0.45) { vs.remove(); (document.querySelector('.ctrl') as HTMLElement | null)?.style.removeProperty('visibility'); }
    for (const i of [0, 1] as const) { const e = document.getElementById(`who${i}`); if (!e) continue; const t = this.stage.tag(i); e.style.transform = `translate(${t.x}px, ${t.y}px) translate(-50%, -100%)`; e.style.visibility = b.bots[i].dead ? 'hidden' : ''; }
    const now = performance.now(); if (now - this.hudAt < 60) return; this.hudAt = now;
    for (const i of [0, 1] as const) {
      const s = b.bots[i], k = Math.max(0, s.hp / s.maxHp); const hi = document.getElementById(`hi${i}`); if (!hi) return;
      hi.style.transform = $(`hu${i}`).style.transform = `scaleX(${k})`; $(`hpn${i}`).textContent = String(Math.max(0, Math.ceil(s.hp)));
      s.parts.forEach((p, j) => { const e = $(`pp${i}-${j}`); e.style.setProperty('--h', String(p.broken ? 0 : p.hp / p.maxHp)); e.classList.toggle('off', p.broken); e.classList.toggle('worn', p.worn); });
    }
    const left = b.tideStart - b.time, c = $('clock'); c.textContent = left > 0 ? String(Math.ceil(left)) : L('Flut', 'Tide'); c.classList.toggle('hot', left <= 3); { const n = Math.ceil(left); if (n !== this.lastSec) { this.lastSec = n; if (n > 0 && n <= 3 && !b.result) audio.play('count', { rate: n === 1 ? 1.33 : 1 }); } if (!this.alarmed && !b.result && b.bots[0].hp < b.bots[0].maxHp * 0.25) { this.alarmed = true; audio.play('alarm'); } } if (left <= 0) c.style.fontSize = '22px';
    if (this.tickT > 0 && this.ticker) { $('tick').textContent = this.ticker; }
  }
  private say(t: string) { this.ticker = t; this.tickT = 2.4; }
  private tickEvent(e: Ev, b: Battle) {
    if (this.test) return;
    const foeP = this.m!.pilots[opponentOf(this.m!, 0)?.seat ?? 1], foe = nameOf(foeP);
    if (e.t === 'break') { const n = PARTS[e.id].name; if (!this.flags.firstBreak && e.side === 0) this.flags.firstBreak = `${n} (${MOUNT_NAMES[e.mount]}) ${L('nach', 'after')} ${de(b.time, 0)} ${L('Sekunden', 'seconds')}`; this.say(e.side === 0 ? L(`Du verlierst: ${n}.`, `You lose: ${n}.`) : L(`${foe} verliert: ${n}.`, `${foe} loses: ${n}.`)); }
    else if (e.t === 'worn') { const n = PARTS[e.id].name; this.say(e.side === 0 ? L(`Dein Teil ist beschädigt: ${n}.`, `Your part is damaged: ${n}.`) : L(`Beschädigt bei ${foe}: ${n}.`, `${foe}’s part is damaged: ${n}.`)); }
    else if (e.t === 'status' && e.kind === 'net') { if (e.side === 1) this.flags.netted++; this.say(e.side === 1 ? L(`Netz hält ${foe} fest.`, `The net holds ${foe}.`) : L('Du hängst im Netz.', 'You are stuck in the net.')); }
    else if (e.t === 'status' && e.kind === 'dodge' && e.side === 0) this.flags.dodged++;
    else if (e.t === 'tide') { this.flags.tide = true; this.say(e.ring === 1 ? L('Flut! Das Dock bricht weg.', 'Tide! The dock is breaking away.') : L('Noch ein Ring bricht weg.', 'Another ring breaks away.')); }
    else if (e.t === 'reattach') this.say(e.side === 0 ? L('Teil läuft wieder.', 'Part works again.') : L(`${foe} flickt sich.`, `${foe} patches up.`));
    else if (e.t === 'boom' && e.kind === 'barrel') this.say(L('Fass hochgegangen!', 'Barrel went up!'));
    else if (e.t === 'dead') this.say(e.side === 0 ? L('Du bist Schrott.', 'You are scrap.') : L(`${foe} ist Schrott.`, `${foe} is scrap.`));
  }
  private skip() { const b = this.battle; if (!b || this.test) return; const f = this.stage.fight; if (!f || f.ended) return; b.run(); f.ended = true; this.stage.showWreck(); audio.setMood('off'); audio.play('dead'); audio.hush(); this.result(b); }

  private result(b: Battle) {
    const m = this.m!, r = b.result!, pair = m.pairs.find((q) => q.a === 0 || (q.b === 0 && !q.copy))!, foe = m.pilots[pair.a === 0 ? pair.b : pair.a], prof = PROFILE_BY_ID[foe.profile];
    // Vorschau der Wertung auf einer Kopie, gebucht wird erst mit „Weiter“.
    const c = structuredClone(m), rep = resolveRound(c, this.collect(b)), mine = rep.find((x) => x.pair.a === pair.a && x.pair.b === pair.b)!, loss = pair.a === 0 ? mine.lossA : mine.lossB, foeLoss = pair.a === 0 ? mine.lossB : mine.lossA;
    const win = r.winner === 0; audio.play(win ? 'win' : 'lose', { delay: 0.15 }); audio.play('radio', { rate: voice(foe.profile), delay: 2.3 }); audio.setMood('rest', 2.8); if (!win) buzz([60, 40, 60]);
    const me = b.bots[0], w = b.bots[r.winner === 1 ? 1 : 0], hp = Math.max(0, Math.round(w.hp));
    const fn = esc(nameOf(foe)), lead = r.winner < 0 ? L('Beide Schrott. Beide verlieren 1 Leben.', 'Both scrapped. Both lose 1 life.')
      : win ? L(`Dir bleiben ${hp} von ${w.maxHp} Rumpf. ${fn} verliert ${foeLoss ? `${foeLoss} Leben` : 'nichts, das war nur eine Kopie'}.`, `You have ${hp} of ${w.maxHp} hull left. ${fn} loses ${foeLoss ? lifeWord(foeLoss) : 'nothing, that was only a copy'}.`)
        : L(`${fn} hat noch ${hp} von ${w.maxHp} Rumpf. Du verlierst ${loss} Leben.`, `${fn} has ${hp} of ${w.maxHp} hull left. You lose ${lifeWord(loss)}.`);
    const parts = [...me.parts].sort((x, y) => y.dealt + y.blocked - x.dealt - x.blocked), max = Math.max(1, ...parts.map((x) => x.dealt + x.blocked));
    const rows = parts.map((x) => `<div class="row ${x.broken ? 'off' : ''}" style="--fc:${fc(x.def.id)}"><img alt="" src="${this.stage.icon(x.def.id, x.star)}"><span>${x.def.name}</span><div class="b"><i style="width:${((x.dealt + x.blocked) / max) * 100}%"></i></div><span>${Math.round(x.dealt + x.blocked)}</span></div>`).join('');
    const F = this.flags, fact = !win && F.firstBreak ? `${L('Zuerst verloren', 'First loss')}: ${F.firstBreak}.` : F.netted > 0 ? L(`Dein Netz hat ${F.netted}-mal gesessen.`, `Your net landed ${F.netted}×.`) : F.dodged > 1 ? L(`${F.dodged} Geschossen ausgewichen.`, `Dodged ${F.dodged} shots.`) : F.tide ? L('Entschieden hat es die Flut.', 'The tide decided it.') : L(`Vorbei nach ${de(r.time, 0)} Sekunden.`, `Over after ${de(r.time, 0)} seconds.`);
    const before = (s: number) => m.pilots[s].lives;
    const scores = c.pilots.map((q) => `<div class="score ${q.lives <= 0 ? 'out' : ''} ${q.human ? 'me' : ''}" style="--c:${hex(this.paintOf(q.seat).main)}"><img alt="" src="${this.stage.portrait(m.pilots[q.seat].spec, this.paintOf(q.seat))}"><b>${heart}${q.lives}</b> ${before(q.seat) > q.lives ? `<s>−${before(q.seat) - q.lives}</s>` : ''}<br>${esc(nameOf(q))}</div>`).join('');
    const quote = (win ? prof.lose : prof.win)[m.round % 2];
    this.sheet(`<h1 class="${win ? 'w' : 'l'}">${win ? L('Sieg', 'Victory') : r.winner < 0 ? L('Remis', 'Draw') : L('Schrott', 'Scrapped')}</h1><p>${lead}</p><p style="color:var(--dim);margin-top:-4px">${fn}: ${q$(quote)}</p><div class="rows">${rows}</div><p style="font-size:15.5px;margin:-4px 0 6px;color:var(--dim)">${L('Balken: Schaden gemacht und abgefangen.', 'Bars: damage dealt and absorbed.')} ${fact}</p><div class="scores">${scores}</div><div class="two"><button class="sq" data-a="again"><b>${L('Nochmal', 'Replay')}</b>${L('ansehen', 'the fight')}</button><button class="go nx" data-a="next">${c.phase === 'done' || c.pilots[0].lives <= 0 ? L('Abrechnung', 'Final score') : L('Nächste Runde', 'Next round')}</button></div>`, false);
    const sh = document.querySelector('.sheet')!; this.stage.view = { top: 0.11, bottom: Math.max(0.3, 1 - (sh as HTMLElement).offsetHeight / this.H) };
  }
  private collect(b: Battle) {
    const m = this.m!, pair = m.pairs.find((q) => q.a === 0 || (q.b === 0 && !q.copy))!, r = b.result!, flip = pair.a !== 0;
    const mine = flip ? { pair, result: { winner: (r.winner < 0 ? -1 : 1 - r.winner) as 0 | 1 | -1, hpFrac: [r.hpFrac[1], r.hpFrac[0]] as [number, number], time: r.time }, maxHp: [b.bots[1].maxHp, b.bots[0].maxHp] as [number, number] } : { pair, result: r, maxHp: [b.bots[0].maxHp, b.bots[1].maxHp] as [number, number] };
    return [mine, ...this.others];
  }
  private commit() {
    const m = this.m!; if (!m.locked || !this.battle?.result) return;
    m.locked = false; resolveRound(m, this.collect(this.battle)); $('modal').innerHTML = '';
    if (m.phase === 'done' || this.me.lives <= 0) {
      // Ausgeschieden: die anderen spielen den Rest ohne Bild zu Ende, damit die Plätze stimmen.
      while (m.phase !== 'done' && m.round < 40) {
        for (const p of m.pilots) if (p.lives > 0) aiTurn(m, p);
        resolveRound(m, m.pairs.map((pair) => { const b = createBattle(m, pair); return { pair, result: b.run(), maxHp: [b.bots[0].maxHp, b.bots[1].maxHp] as [number, number] }; }));
      }
      this.finale(); return;
    }
    this.save(); this.showShop();
  }
  private finale() {
    const m = this.m!, place = this.me.place || 1, M = this.meta; M.games++; if (place === 1) M.wins++; M.best = M.best ? Math.min(M.best, place) : place;
    const wins = this.me.record.filter((x) => x === 's').length; audio.setMood('shop', place === 1 ? 4.2 : 2.6); audio.ambience('klar'); audio.play(place === 1 ? 'champion' : 'lose');
    this.stage.endFight(); this.screen = 'title'; $('nums').innerHTML = ''; this.stage.showShop(this.me.spec, this.paintOf(0), 'all'); this.stage.showArc(null, null);
    const line = place === 1 ? L('Der Hafen gehört dir.', 'The harbor is yours.') : place === 2 ? L('Knapp. Einer war besser verschraubt.', 'Close. One was bolted together better.') : place === 3 ? L('Immerhin nicht als Erster versenkt.', 'At least you were not the first to sink.') : L('Als Erster versenkt. Den Schrott holt morgen jemand ab.', 'First to sink. Someone will pick up the scrap tomorrow.');
    $('ui').innerHTML = `<div class="title"><h1 style="${place === 1 ? '' : 'color:var(--foe)'}">${L('Platz', 'Place')} ${place}</h1><p>${line}</p></div>${spk()}<div class="deck"><div class="scores">${[...m.pilots].sort((a, b) => (a.place || 1) - (b.place || 1)).map((q) => `<div class="score" style="--c:${hex(this.paintOf(q.seat).main)}"><img alt="" src="${this.stage.portrait(q.spec, this.paintOf(q.seat))}"><b>${q.place || 1}.</b> ${esc(nameOf(q))}</div>`).join('')}</div><p style="font-size:18px;margin-bottom:10px">${m.pilots[0].record.length} ${L('Runden', 'rounds')}, ${wins} ${L('Siege', wins === 1 ? 'win' : 'wins')}.</p><div class="two"><button class="sq" data-a="title"><b>${L('Startseite', 'Start page')}</b>${L('Rumpf wählen', 'choose a hull')}</button><button class="go" data-a="start">${L('Nochmal', 'Again')}</button></div><div style="height:8px"></div></div>`;
    localStorage.removeItem(SAVE); try { localStorage.setItem(META, JSON.stringify(M)); } catch { /* egal */ } this.measure();
  }

  // ---------- Bild ----------
  private frame(dt: number) {
    this.stage.update(dt); if (this.screen === 'shop') this.placeSockets();
    if (this.tickT > 0) { this.tickT -= dt; if (this.tickT <= 0) { this.ticker = ''; const t = document.getElementById('tick'); if (t) t.textContent = ''; } }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').className = ''; }
  }
}

const speaker = (on: boolean) => `<svg viewBox="0 0 24 20" aria-hidden="true"><path class="f" d="M2 7h4l6-5v16l-6-5H2z"/>${on ? '<path d="M15.5 6.5q2.5 3.5 0 7M18.5 3.5q5 6.5 0 13"/>' : '<path d="M16 7l6 6M22 7l-6 6"/>'}</svg>`;
const spk = () => `<button class="spk" data-a="sound" aria-label="${L('Ton', 'Sound')}">${speaker(audio.set.on)}</button>`;
/** Jeder Pilot funkt in seiner Stimmlage. */
const voice = (id: string) => 0.72 + (Math.max(0, PROFILES.findIndex((p) => p.id === id)) / Math.max(1, PROFILES.length - 1)) * 0.75;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function statLine(d: PartDef, star: number): string {
  const x = STAR_MULT[star], y = POWER_MULT[star], out: string[] = [];
  const dps = d.dmg && d.cd ? (d.dmg * x * (d.kind === 'rocket' ? 4 : 1)) / d.cd : 0;
  if (d.kind === 'drive') { const s = d.drive!; out.push(`${L('Tempo', 'Speed')} ${de(s.speed * (1 + 0.08 * (star - 1)))}`, `${L('Wendung', 'Turning')} ${de(s.turn * (1 + 0.08 * (star - 1)))}`, `${L('Rückstoß', 'Knockback')} ${Math.round(s.push * 100)}${L(' ', '')}%`); return out.join(' · '); }
  if (dps && d.kind !== 'nitro' && d.kind !== 'mine') out.push(`${de(dps)} ${L('Schaden', 'damage')}/s`); else if (d.dmg) out.push(`${Math.round(d.dmg * x)} ${L('Schaden', 'damage')}`);
  if (d.range && d.range > 1.6) out.push(`${L('Reichweite', 'Range')} ${de(d.range)}`);
  if (d.kind === 'net') out.push(`${L('hält', 'holds')} ${de(d.power! * y)} s`); if (d.kind === 'shield') out.push(`${Math.round(d.power! * x)} ${L('Schild', 'shield')}`); if (d.kind === 'crane') out.push(`${de(d.power! * x)} ${L('Reparatur', 'repair')}/s`); if (d.kind === 'frost') out.push(`${L('bremst', 'slows')} ${de(d.power! * y)} s`);
  if (d.kind === 'trafo') out.push(`+${Math.round(d.power! * y * 100)}% ${L('Ladetempo', 'reload speed')}`);
  out.push(`${L('hält', 'lasts')} ${Math.round(d.hp * x)}`); return out.join(' · ');
}

/** In einem Satz: wohin ein Teil an diesem Platz wirkt. */
function coverText(d: PartDef, m: Mount, chassis: string): string {
  const roof = m === 'roof' || m === 'roof2', at: Record<string, string> = { front: L('vorn', 'the front'), rear: L('hinten', 'the rear'), left: L('links', 'the left'), right: L('rechts', 'the right') };
  const to: Record<string, string> = { front: L('vorn', 'forward'), rear: L('hinten', 'back'), left: L('links', 'left'), right: L('rechts', 'right') }, and = (x: string[]) => x.join(L(' und ', ' and '));
  const side = m === 'left' || m === 'right';
  switch (d.kind) {
    case 'plate': case 'spikes': return roof ? L('Schützt nur gegen Treffer von oben und Streifschüsse.', 'Only stops hits from above and grazing shots.') : L(`Schützt nur ${at[m]}, die anderen Seiten bleiben offen.`, `Protects only ${at[m]}, other sides stay open.`);
    case 'shield': case 'crane': case 'trafo': return L('Wirkt für den ganzen Bot, egal wo es sitzt.', 'Works for the whole bot, wherever it sits.');
    case 'rocket': return L('Zielt rundum, egal wo sie sitzt.', 'Aims all round, wherever it sits.');
    case 'mine': return L(`Legt Minen nach ${to[roof ? 'rear' : m]}.`, `Drops mines ${roof ? 'back' : to[m]}.`);
    case 'nitro': return roof ? L('Schiebt in jede Richtung.', 'Pushes in any direction.') : L(`Schiebt den Bot nach ${to[{ front: 'rear', rear: 'front', left: 'right', right: 'left' }[m as 'front']]}.`, `Pushes the bot ${to[{ front: 'rear', rear: 'front', left: 'right', right: 'left' }[m as 'front']]}.`);
    case 'saw': case 'hammer': case 'spring':
      if (roof) return d.kind === 'spring' ? L('Trifft rundum.', 'Hits all round.') : L('Trifft rundum, aber nur mit 60 % Schaden.', 'Hits all round, but at 60% damage.');
      return d.kind === 'saw' && side ? L(`Liegt flach und schneidet ${at[m]}, bis nach vorn und hinten.`, `Lies flat and cuts along ${at[m]}, up to the front and rear.`) : L(`Trifft nur ${at[m]}.`, `Only hits at ${at[m]}.`);
  }
  if (roof) return L('Zielt rundum.', 'Aims all round.');
  const more = SWIVEL.has(d.kind) ? reaches(d.id, m, chassis).filter((x) => x !== m).map((x) => to[x]) : [];
  return L(`Zielt nach ${to[m]}.`, `Aims ${to[m]}.`) + (more.length ? L(` Nach ${and(more)} lädt es langsamer.`, ` Reloads slower aiming ${and(more)}.`) : '');
}
