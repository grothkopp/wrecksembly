import { audio, buzz } from '../audio';
import type { Paint } from '../render/bot';
import { Stage } from '../render/stage';
import { aiTurn, PROFILES, PROFILE_BY_ID } from '../sim/ai';
import { TEST_ARENA } from '../sim/arenas';
import { Battle, TIDE_START, describeTactic, maxHull, type Ev } from '../sim/battle';
import {
  allLocs, autoTarget, buy, canMerge, createBattle, emptySpec, fits, getPart, move, newMatch, opponentOf, resolveRound, roll, sameLoc, sell, sellValue, takeFreight, upgrade, ROLL_COST,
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
const de = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');

const PAINTS: { main: number; dark: number }[] = [
  { main: 0xf4b728, dark: 0x4a3b12 }, { main: 0x3fae8f, dark: 0x174438 }, { main: 0xe9e2cf, dark: 0x5c5648 }, { main: 0xd65a86, dark: 0x5a1f36 }, { main: 0x3f7fd6, dark: 0x173763 }, { main: 0x3b4346, dark: 0x14191b },
];
const SAVE = 'wr-match-1', META = 'wr-meta-1';
interface Meta { chassis: string; paint: number; diff: Difficulty; games: number; wins: number; best: number }

const HINTS = [
  'Tippe eine Ware an. Der Bot probiert sie sofort aus.',
  'Zieh Teile direkt auf den Bot. Der Platz bestimmt, wie er fährt.',
  'Zwei gleiche Teile verschmelzen zu einem stärkeren.',
  'Mit Ausbau bekommt der Bot mehr Plätze.',
];

export class App {
  private m: Match | null = null;
  private meta: Meta = { chassis: 'keil', paint: 0, diff: 'normal', games: 0, wins: 0, best: 0 };
  private sel: Loc | null = null;
  private screen: 'title' | 'shop' | 'fight' = 'title';
  private drag: { loc: Loc; x: number; y: number; on: boolean; hot: string | null } | null = null;
  private stage: Stage; private hudAt = 0; private ticker = ''; private tickT = 0; private toastT = 0;
  private battle: Battle | null = null; private test = false; private speed = 1; private hintDone = new Set<number>();
  private others: { pair: Match['pairs'][number]; result: Battle['result'] & object; maxHp: [number, number] }[] = [];
  private flags = { firstBreak: '', netted: 0, dodged: 0, tide: false };
  private W = 0; private H = 0;

  constructor() {
    try { Object.assign(this.meta, JSON.parse(localStorage.getItem(META) ?? '{}')); } catch { /* neuer Stand */ }
    if (!CHASSIS[this.meta.chassis]) this.meta.chassis = 'keil';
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
    this.stage.view = { top: this.screen === 'title' ? 0.3 : 0.11, bottom: Math.max(0.35, top / this.H - 0.01) };
  }
  private save() { try { if (this.m) localStorage.setItem(SAVE, JSON.stringify(this.m)); else localStorage.removeItem(SAVE); localStorage.setItem(META, JSON.stringify(this.meta)); } catch { /* privates Fenster */ } }
  private load(): boolean { try { const m = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as Match | null; if (m?.v === 1 && m.phase === 'shop' && m.pilots[0].lives > 0) { this.m = m; return true; } } catch { /* unlesbar */ } return false; }
  private paintOf(seat: number): Paint {
    const p = this.m?.pilots[seat];
    if (!p || p.human) return { ...PAINTS[this.meta.paint], number: '07', eye: 0x58e6ff };
    const q = PROFILE_BY_ID[p.profile]; return { main: q.paint[0], dark: q.paint[1], number: q.number, eye: 0xffc04a };
  }

  private toast(t: string, good = false) { const e = $('toast'); e.textContent = t; e.className = 'on' + (good ? ' good' : ''); this.toastT = 2; }

  // ---------- Startseite ----------
  private showTitle() {
    this.screen = 'title'; this.stage.endFight(); audio.setMood('shop'); this.sel = null; $('sockets').innerHTML = ''; $('modal').innerHTML = '';
    const c = CHASSIS[this.meta.chassis], M = this.meta;
    $('ui').innerHTML = `<div class="title"><h1>Wreck<span>sembly</span></h1><p>Bau ihn. Lass ihn los. Bau ihn um.</p></div>
      <div class="deck"><div class="pick"><button data-a="ch-" aria-label="Vorheriger Rumpf">‹</button><div><h2>${c.name}</h2><p>${c.perk}</p></div><button data-a="ch+" aria-label="Nächster Rumpf">›</button></div>
      <div class="paints">${PAINTS.map((p, i) => `<button data-a="paint${i}" class="${i === M.paint ? 'on' : ''}" style="--c:${hex(p.main)}" aria-label="Lack ${i + 1}"></button>`).join('')}</div>
      <div class="seg">${(['leicht', 'normal', 'schwer'] as Difficulty[]).map((d) => `<button data-a="diff-${d}" class="${M.diff === d ? 'on' : ''}">${{ leicht: 'Leicht', normal: 'Normal', schwer: 'Schwer' }[d]}</button>`).join('')}</div>
      <button class="go wide" data-a="start">Abfahrt</button>
      <div class="foot"><span>${M.games ? `${M.games} Partien, ${M.wins} gewonnen` : 'Vier Bots, zehn Leben, einer bleibt.'}</span><button data-a="help">So geht’s</button><span>${__BUILD__}</span></div></div>`;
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
    audio.play('horn'); this.save(); this.showShop();
  }

  // ---------- Werkstatt ----------
  private showShop() {
    this.screen = 'shop'; this.stage.endFight(); this.test = false; audio.setMood('shop'); this.sel = null; $('nums').innerHTML = '';
    this.render(); this.measure();
    if (this.me.freight) this.showFreight(); else $('modal').innerHTML = '';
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
    this.stage.showArc(selPart?.id ?? null, pv.at?.k === 'mount' ? pv.at.m : null, selPart?.star);
    const cnt = familyCounts(pv.spec);
    const own = allLocs(p).map((l) => getPart(p, l)).filter(Boolean);
    const crew = m.pilots.map((q) => `<button class="mate ${q.lives <= 0 ? 'out' : ''} ${q.seat === opp.seat ? 'next' : ''} ${q.human ? 'me' : ''}" style="--c:${hex(this.paintOf(q.seat).main)}" data-a="who${q.seat}" aria-label="${esc(q.name)}, ${q.lives} Leben"><img alt="" src="${this.stage.portrait(q.human ? p.spec : m.seen[q.seat], this.paintOf(q.seat))}"><b>${q.lives}</b></button>`).join('');
    const card = (id: string | null, i: number) => {
      if (!id) return `<div class="card gone"></div>`;
      const d = PARTS[id], pair = own.some((o) => o!.id === id && o!.star === 1), kin = !pair && own.some((o) => o!.id === id);
      return `<button class="card ${this.sel?.k === 'shop' && this.sel.i === i ? 'sel' : ''} ${pair ? 'can' : ''} ${p.nuts < d.cost ? 'poor' : ''}" style="--fc:${fc(id)}" data-loc="shop:${i}" aria-label="${d.name}, ${d.cost} Muttern"><img alt="" src="${this.stage.icon(id, 1)}"><b class="${d.name.length > 9 ? 'long' : ''}">${d.name}</b>${pair ? '<em>★★</em>' : kin ? '<em>★</em>' : ''}<span>${d.cost} ${nut}</span></button>`;
    };
    const bench = p.bench.map((q, i) => { const l: Loc = { k: 'bench', i }; const mg = selPart && this.sel && !sameLoc(l, this.sel) && canMerge(selPart, q); return `<button class="slot ${sameLoc(this.sel, l) ? 'sel' : ''} ${mg ? 'mrg' : ''}" data-loc="bench:${i}" aria-label="Bank ${i + 1}${q ? ', ' + PARTS[q.id].name : ', leer'}">${q ? `<img alt="" src="${this.stage.icon(q.id, q.star)}"><span class="stars">${stars(q.star)}</span>` : ''}</button>`; }).join('');
    const up = p.spec.level < MAX_LEVEL ? `<button class="upg ${p.nuts >= p.upCost ? 'yes' : ''}" data-a="up"><b>Ausbau</b><small>+ ${MOUNT_NAMES[LEVEL_MOUNTS[p.spec.level + 1].at(-1)!]}</small><span>${p.upCost} ${nut}</span></button>` : `<div class="upg"><b>Voll</b><small>ausgebaut</small></div>`;
    $('ui').innerHTML = `<div class="top"><div class="round st">R${m.round}</div><div class="crew">${crew}</div><button class="icon-btn" data-a="menu" aria-label="Menü"><svg viewBox="0 0 20 20"><path d="M2 5h16M2 10h16M2 15h16"/></svg></button></div>
      <div class="fams">${FAMILY_IDS.filter((f) => cnt[f] > 0).map((f) => `<button class="fam ${cnt[f] >= 2 ? 'on' : ''}" style="--fc:var(--${f})" data-a="fam-${f}">${FAMILIES[f].name}<i>${[0, 1, 2, 3].map((i) => `<u class="${i < cnt[f] ? 'f' : ''}"></u>`).join('')}</i></button>`).join('')}${p.spec.mods.map((id) => `<button class="fam" style="--fc:var(--ink)" data-a="mod-${id}">${MOD_BY_ID[id].name}</button>`).join('')}</div>
      <button class="foe-tag" data-a="who${opp.seat}"><small>Gleich gegen</small><b>${esc(foe.name)}</b><small>${opp.copy ? 'als Kopie, ' : ''}${describeTactic(m.seen[opp.seat]).label}</small></button>
      <div class="deck"><div class="purse">${p.nuts} ${nut}</div><div class="plate">${this.plate(pv)}</div>
      <div class="bench">${bench}${up}</div>
      <div class="lower"><div class="shop">${p.shop.map(card).join('')}</div>
      <div class="bar"><button class="sq ${!p.freeRoll && p.nuts < ROLL_COST ? 'dim' : ''}" data-a="roll"><b>Neue Ware</b>${p.freeRoll ? 'gratis' : `${ROLL_COST} ${nut}`}</button><button class="sq ${p.frozen ? 'on' : ''}" data-a="lock"><b>${p.frozen ? 'Liegt fest' : 'Festhalten'}</b>${p.frozen ? 'bleibt da' : 'für später'}</button><button class="go" data-a="go">Kampf</button></div>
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
        const line = shop && pv.trial && d.kind !== 'drive' ? `<p class="tip">Probe ${MOUNT_NAMES[(pv.at as { m: Mount }).m] ?? ''}: ${describeTactic(pv.spec).label}</p>` : `<p class="tip">${d.tip}</p>`;
        return `<div class="t"><h2>${d.name}<span class="s">${stars(q.star)}</span></h2><p>${statLine(d, q.star)}</p><p>${d.blurb}</p>${line}</div>${shop ? `<button class="act" data-a="buy" ${p.nuts < d.cost ? 'disabled' : ''}>${mg ? 'Ver&shy;schmelzen' : 'Kaufen'}</button>` : `<button class="act sell" data-a="sell">+${sellValue(q)} ${nut}</button>`}`;
      }
      if (this.sel.k === 'mount' || this.sel.k === 'drive') return `<div class="t"><h2>${MOUNT_NAMES[this.sel.k === 'drive' ? 'drive' : this.sel.m]}</h2><p>${this.sel.k === 'drive' ? 'Stahlräder ab Werk. Zieh ein anderes Fahrwerk hierher.' : this.sel.m === 'roof' ? 'Basiskanone ab Werk. Dachwaffen drehen sich rundum.' : 'Frei. Zieh ein Teil hierher.'}</p></div>`;
    }
    const t = describeTactic(p.spec), r = this.m!.round;
    const hint = r <= 4 && !this.hintDone.has(r) && this.meta.games === 0 ? HINTS[r - 1] : `${cap(t.detail)}. ${maxHull(p.spec)} Rumpf.`;
    return `<div class="t"><h2>${t.label}</h2><p>${hint}</p></div><button class="act sell" data-a="test">Probe&shy;lauf</button>`;
  }

  private renderSockets(spec: BotSpec) {
    const p = this.me, sel = this.sel ? getPart(p, this.sel) : null, dragging = this.drag?.on ? getPart(p, this.drag.loc) : null, act = dragging ?? sel;
    const from = this.drag?.on ? this.drag.loc : this.sel;
    const locs: Loc[] = [{ k: 'drive' }, ...LEVEL_MOUNTS[p.spec.level].map((m): Loc => ({ k: 'mount', m }))];
    $('sockets').innerHTML = locs.map((l) => {
      const q = getPart(p, l), name = MOUNT_NAMES[l.k === 'drive' ? 'drive' : (l as { m: Mount }).m];
      const ok = act && !sameLoc(l, from) && fits(act.id, l, spec), mg = ok && canMerge(act, q);
      return `<button class="sock ${q ? 'full' : ''} ${sameLoc(l, this.sel) ? 'sel' : ''} ${mg ? 'mrg' : ok ? 'can' : ''}" data-loc="${locKey(l)}" aria-label="${name}${q ? ', ' + PARTS[q.id].name : ', frei'}"><i>${mg ? '★' : q ? stars(q.star) : l.k === 'drive' || (l as { m: Mount }).m === 'roof' ? (ok ? '+' : '·') : '+'}</i><small>${name}</small></button>`;
    }).join('');
    this.placeSockets();
  }
  private placeSockets() {
    for (const e of $('sockets').children) { const l = parseLoc((e as HTMLElement).dataset.loc!); const s = this.stage.socket(l.k === 'drive' ? 'drive' : (l as { m: Mount }).m); if (!s) continue; const st = (e as HTMLElement).style; st.left = `${Math.max(24, Math.min(this.W - 24, s.x))}px`; st.top = `${s.y}px`; e.classList.toggle('behind', s.behind); }
  }

  private after(o: Outcome, sound: string, pulse?: Loc) {
    if (!o.ok) { audio.play('no'); this.toast(o.why); return false; }
    const at = o.at ?? pulse; this.hintDone.add(this.m!.round);
    if (o.merged) { audio.play('merge'); buzz([15, 25, 40]); this.toast(`${PARTS[o.merged.id].name} ${stars(o.merged.star)}`, true); } else audio.play(sound);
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
        if (d.loc.k !== 'shop') { $('app').classList.add('dragging-own'); document.querySelector('.sellzone span')!.innerHTML = `Verkaufen +${sellValue(q)} ${nut}`; }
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
    if (a.startsWith('who')) { audio.play('radio'); this.inspect(Number(a.slice(3))); return; }
    if (a.startsWith('fam-')) { this.famInfo(); return; }
    if (a.startsWith('mod-')) { const q = MOD_BY_ID[a.slice(4)]; this.toast(`${q.name}: ${q.text}`, true); return; }
    if (a.startsWith('take-')) { takeFreight(this.m!, p!, a.slice(5)); audio.play('level'); buzz(30); $('modal').innerHTML = ''; this.save(); this.render('all'); return; }
    switch (a) {
      case 'start': this.start(); break;
      case 'buy': if (this.sel?.k === 'shop') this.after(buy(this.m!, p!, this.sel.i), 'buy'); break;
      case 'sell': if (this.sel) this.after(sell(p!, this.sel), 'sell'); break;
      case 'roll': this.after(roll(this.m!, p!), 'roll'); break;
      case 'lock': p!.frozen = !p!.frozen; audio.play('tick'); this.save(); this.render(); break;
      case 'up': { const o = upgrade(p!); if (this.after(o, 'level')) { this.render('all'); buzz(40); } break; }
      case 'test': this.testRun(); break;
      case 'go': this.lockIn(); break;
      case 'speed': this.speed = this.speed >= 3 ? 1 : this.speed + 1; localStorage.setItem('wr-speed', String(this.speed)); this.stage.speed = this.speed; { const b = document.querySelector('[data-a=speed]')!; b.textContent = `${this.speed}×`; b.classList.toggle('on', this.speed > 1); } audio.play('tick'); break;
      case 'skip': this.skip(); break;
      case 'back': this.showShop(); break;
      case 'again': this.fight(true); break;
      case 'next': this.commit(); break;
      case 'close': $('modal').innerHTML = ''; audio.play('tick'); break;
      case 'menu': this.menu(); break;
      case 'help': this.help(); break;
      case 'mute': audio.unlock(); audio.toggle(); this.menu(); break;
      case 'quit': this.m = null; this.save(); this.showTitle(); break;
      case 'title': this.showTitle(); break;
    }
  }

  // ---------- Tafeln ----------
  private sheet(html: string, shade = true) { $('modal').innerHTML = `${shade ? '<div class="shade" data-a="close"></div>' : ''}<div class="sheet">${html}</div>`; }
  private menu() { this.sheet(`<h1 style="margin-bottom:12px">Pause</h1><div class="seg"><button data-a="mute">Ton ${audio.muted ? 'ist aus' : 'ist an'}</button><button data-a="help">So geht’s</button></div><div class="two"><button class="sq" data-a="quit"><b>Aufgeben</b>zur Startseite</button><button class="go" data-a="close">Weiter</button></div>`); }
  private help() {
    this.sheet(`<h1>So geht’s</h1><div class="list">
      <div class="li" style="--fc:var(--kipp)"><div><b>Der Platz ist der Plan</b><br>Eine Säge vorn sucht Kontakt. Nagler links lassen den Bot Breitseiten fahren. Ein Laser am Heck schießt im Wegfahren.</div></div>
      <div class="li" style="--fc:var(--kipp)"><div><b>Zwei werden eins</b><br>Zwei gleiche Teile mit gleich vielen Sternen verschmelzen. Bis ★★★★.</div></div>
      <div class="li" style="--fc:var(--kipp)"><div><b>Teile reißen ab</b><br>Jeder Treffer trifft eine Seite. Was dort sitzt, fängt ihn ab und geht irgendwann verloren. Nach dem Kampf ist alles wieder dran.</div></div>
      <div class="li" style="--fc:var(--kipp)"><div><b>Baureihen</b><br>Zwei oder vier Teile einer Farbe geben einen Bonus. Tippe links oben auf die Farbe.</div></div>
      <div class="li" style="--fc:var(--kipp)"><div><b>Die Flut</b><br>Nach ${TIDE_START} Sekunden bricht das Dock von außen weg. Im Wasser rostet man schnell.</div></div></div><button class="go wide" data-a="close">Alles klar</button>`);
  }
  private famInfo() {
    const c = familyCounts(this.me.spec);
    this.sheet(`<h1>Baureihen</h1><div class="list">${FAMILY_IDS.map((f) => `<div class="li" style="--fc:var(--${f})"><div><b>${FAMILIES[f].name} ${c[f]}</b><br>${c[f] >= 2 && c[f] < 4 ? '<span style="color:var(--kipp)">' : '<span>'}2 Teile: ${FAMILIES[f].two}</span><br>${c[f] >= 4 ? '<span style="color:var(--kipp)">' : '<span>'}4 Teile: ${FAMILIES[f].four}</span></div></div>`).join('')}</div><button class="go wide" data-a="close">Zurück</button>`);
  }
  private inspect(seat: number) {
    const m = this.m!, q = m.pilots[seat], spec = q.human ? q.spec : m.seen[seat], prof = PROFILE_BY_ID[q.profile], t = describeTactic(spec);
    const items = [spec.drive, ...LEVEL_MOUNTS[spec.level].map((x) => spec.mounts[x])]; const names = ['Fahrwerk', ...LEVEL_MOUNTS[spec.level].map((x) => MOUNT_NAMES[x])];
    const rows = items.map((x, i) => (x ? `<div class="li" style="--fc:${fc(x.id)}"><img alt="" src="${this.stage.icon(x.id, x.star)}"><div><b>${PARTS[x.id].name} ${stars(x.star)}</b><br><small>${names[i]}. ${PARTS[x.id].blurb}</small></div></div>` : '')).join('');
    this.sheet(`<div style="display:flex;gap:12px;align-items:center"><img alt="" width="126" height="126" src="${this.stage.portrait(spec, this.paintOf(seat))}"><div><h1>${esc(q.name)}</h1><p style="font-size:18px;margin-top:6px">${q.human ? CHASSIS[spec.chassis].perk : `„${prof.hello[(m.round + seat) % 3]}“`}</p><p style="color:var(--dim)">${q.lives} Leben. ${t.label}. ${maxHull(spec)} Rumpf.</p></div></div><div class="list">${rows || '<div class="li"><div>Noch alles ab Werk.</div></div>'}${spec.mods.map((x) => `<div class="li"><div><b>${MOD_BY_ID[x].name}</b><br><small>${MOD_BY_ID[x].text}</small></div></div>`).join('')}</div>${q.human ? '' : `<p style="color:var(--dim);font-size:15px;margin:0 0 8px">Computergegner. Stand vom letzten Kampf, vielleicht baut er gerade um.</p>`}<button class="go wide" data-a="close">Zurück</button>`);
  }
  private showFreight() {
    const cols = ['var(--werft)', 'var(--umspannwerk)', 'var(--fischerei)'];
    audio.play('horn');
    this.sheet(`<h1>Fracht!</h1><p>Der Kran setzt drei Kisten ab. Eine darfst du behalten, sie bleibt für die ganze Partie.</p>${this.me.freight!.map((id, i) => `<button class="freight" style="--fc:${cols[i]}" data-a="take-${id}"><b>${MOD_BY_ID[id].name}</b><span>${MOD_BY_ID[id].text}</span></button>`).join('')}`, false);
  }

  // ---------- Kampf ----------
  private testRun() {
    const d = emptySpec('klotz'); d.level = 3; d.mods = ['ballast'];
    const b = new Battle(structuredClone(this.me.spec), d, TEST_ARENA, 42, [0, 0], { dummy: true });
    b.bots[1].hp = b.bots[1].maxHp = 600; b.bots[1].y = -2.5; b.bots[1].parts = [];
    this.test = true; this.screen = 'fight'; this.battle = b; this.sel = null; $('sockets').innerHTML = '';
    $('ui').innerHTML = `<div class="top"><div class="round st" style="color:var(--kipp)">Probelauf</div></div><div class="ctrl"><div class="tick">${describeTactic(this.me.spec).label}. ${cap(describeTactic(this.me.spec).detail)}.</div><button data-a="back">Zurück</button></div>`;
    this.measure(); this.stage.speed = 1;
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
    const b = createBattle(m, pair, flip); this.battle = b; this.test = false; this.screen = 'fight'; this.flags = { firstBreak: '', netted: 0, dodged: 0, tide: false };
    $('sockets').innerHTML = ''; $('modal').innerHTML = ''; $('nums').innerHTML = ''; this.ticker = '';
    const q = m.pilots[foe], prof = PROFILE_BY_ID[q.profile];
    const side = (i: 0 | 1, name: string) => `<div class="side ${i ? 'r' : ''}"><h3><span>${esc(name)}</span><small id="hpn${i}"></small></h3><div class="hp"><u id="hu${i}"></u><i id="hi${i}"></i></div><div class="pips">${b.bots[i].parts.map((p, j) => `<div class="pip" id="pp${i}-${j}" style="--h:1"><img alt="" src="${this.stage.icon(p.def.id, p.star)}"></div>`).join('')}</div></div>`;
    $('ui').innerHTML = `<div class="hud">${side(0, 'Du')}<div class="clock" id="clock">${TIDE_START}</div>${side(1, q.name)}</div><div class="vs" id="vs" style="--c:${hex(this.paintOf(foe).main)}"><h1>${esc(q.name)}</h1><p>„${prof.hello[(m.round + foe) % 3]}“</p></div>
      <div class="ctrl" style="visibility:hidden"><div class="tick" id="tick"></div><button data-a="speed" class="${this.speed > 1 ? 'on' : ''}">${this.speed}×</button><button data-a="skip" aria-label="Zum Ergebnis">»</button></div>`;
    this.measure(); audio.setMood('fight'); audio.play('radio'); this.stage.speed = this.speed;
    this.stage.startFight(b, m.arena, [this.paintOf(0), this.paintOf(foe)], this.hooks(), { intro: replay ? 0.6 : 2 });
  }
  private hooks() {
    return {
      onNumber: (x: number, y: number, t: string, cls: string) => { const n = $('nums'); if (n.childElementCount > 26) n.firstElementChild!.remove(); const e = document.createElement('div'); e.className = `num ${cls}`; e.textContent = t; e.style.left = `${Math.max(50, Math.min(this.W - 50, x))}px`; e.style.top = `${y}px`; e.addEventListener('animationend', () => e.remove()); n.append(e); },
      onHud: (b: Battle) => this.hud(b), onEvent: (e: Ev, b: Battle) => this.tickEvent(e, b), onEnd: (b: Battle) => (this.test ? this.showShop() : this.result(b)),
    };
  }
  private hud(b: Battle) {
    if (this.test) return;
    const f = this.stage.fight!; const vs = document.getElementById('vs');
    if (vs && f.intro <= 0.45) { vs.remove(); (document.querySelector('.ctrl') as HTMLElement | null)?.style.removeProperty('visibility'); }
    const now = performance.now(); if (now - this.hudAt < 60) return; this.hudAt = now;
    for (const i of [0, 1] as const) {
      const s = b.bots[i], k = Math.max(0, s.hp / s.maxHp); const hi = document.getElementById(`hi${i}`); if (!hi) return;
      hi.style.transform = $(`hu${i}`).style.transform = `scaleX(${k})`; $(`hpn${i}`).textContent = String(Math.max(0, Math.ceil(s.hp)));
      s.parts.forEach((p, j) => { const e = $(`pp${i}-${j}`); e.style.setProperty('--h', String(p.broken ? 0 : p.hp / p.maxHp)); e.classList.toggle('off', p.broken); });
    }
    const left = TIDE_START - b.time, c = $('clock'); c.textContent = left > 0 ? String(Math.ceil(left)) : 'Flut'; c.classList.toggle('hot', left <= 3); if (left <= 0) c.style.fontSize = '22px';
    if (this.tickT > 0 && this.ticker) { $('tick').textContent = this.ticker; }
  }
  private say(t: string) { this.ticker = t; this.tickT = 2.4; }
  private tickEvent(e: Ev, b: Battle) {
    if (this.test) return;
    const foe = this.m!.pilots[opponentOf(this.m!, 0)?.seat ?? 1].name, who = (s: 0 | 1) => (s === 0 ? 'Du' : foe);
    if (e.t === 'break') { const n = PARTS[e.id].name; if (!this.flags.firstBreak && e.side === 0) this.flags.firstBreak = `${n} (${MOUNT_NAMES[e.mount]}) nach ${de(b.time, 0)} Sekunden`; this.say(e.side === 0 ? `Du verlierst: ${n}.` : `${foe} verliert: ${n}.`); }
    else if (e.t === 'status' && e.kind === 'net') { if (e.side === 1) this.flags.netted++; this.say(e.side === 1 ? `Netz hält ${foe} fest.` : 'Du hängst im Netz.'); }
    else if (e.t === 'status' && e.kind === 'dodge' && e.side === 0) this.flags.dodged++;
    else if (e.t === 'tide') { this.flags.tide = true; this.say(e.ring === 1 ? 'Flut! Das Dock bricht weg.' : 'Noch ein Ring bricht weg.'); }
    else if (e.t === 'reattach') this.say(e.side === 0 ? 'Teil sitzt wieder.' : `${foe} flickt sich.`);
    else if (e.t === 'boom' && e.kind === 'barrel') this.say('Fass hochgegangen!');
    else if (e.t === 'dead') this.say(`${who(e.side)} ${e.side === 0 ? 'bist' : 'ist'} Schrott.`);
  }
  private skip() { const b = this.battle; if (!b || this.test) return; const f = this.stage.fight; if (!f || f.ended) return; b.run(); f.ended = true; this.stage.showWreck(); audio.play('dead'); audio.sawLevel(0); this.result(b); }

  private result(b: Battle) {
    const m = this.m!, r = b.result!, pair = m.pairs.find((q) => q.a === 0 || (q.b === 0 && !q.copy))!, foe = m.pilots[pair.a === 0 ? pair.b : pair.a], prof = PROFILE_BY_ID[foe.profile];
    // Vorschau der Wertung auf einer Kopie, gebucht wird erst mit „Weiter“.
    const c = structuredClone(m), rep = resolveRound(c, this.collect(b)), mine = rep.find((x) => x.pair.a === pair.a && x.pair.b === pair.b)!, loss = pair.a === 0 ? mine.lossA : mine.lossB, foeLoss = pair.a === 0 ? mine.lossB : mine.lossA;
    const win = r.winner === 0; audio.play(win ? 'win' : 'lose'); audio.setMood('off'); if (!win) buzz([60, 40, 60]);
    const me = b.bots[0], w = b.bots[r.winner === 1 ? 1 : 0], hp = Math.max(0, Math.round(w.hp));
    const lead = r.winner < 0 ? 'Beide Schrott. Beide verlieren 1 Leben.' : win ? `Dir bleiben ${hp} von ${w.maxHp} Rumpf. ${esc(foe.name)} verliert ${foeLoss ? `${foeLoss} Leben` : 'nichts, das war nur eine Kopie'}.` : `${esc(foe.name)} hat noch ${hp} von ${w.maxHp} Rumpf. Du verlierst ${loss} Leben.`;
    const parts = [...me.parts].sort((x, y) => y.dealt + y.blocked - x.dealt - x.blocked), max = Math.max(1, ...parts.map((x) => x.dealt + x.blocked));
    const rows = parts.map((x) => `<div class="row ${x.broken ? 'off' : ''}" style="--fc:${fc(x.def.id)}"><img alt="" src="${this.stage.icon(x.def.id, x.star)}"><span>${x.def.name}</span><div class="b"><i style="width:${((x.dealt + x.blocked) / max) * 100}%"></i></div><span>${Math.round(x.dealt + x.blocked)}</span></div>`).join('');
    const F = this.flags, fact = !win && F.firstBreak ? `Zuerst verloren: ${F.firstBreak}.` : F.netted > 0 ? `Dein Netz hat ${F.netted}-mal gesessen.` : F.dodged > 1 ? `${F.dodged} Geschossen ausgewichen.` : F.tide ? 'Entschieden hat es die Flut.' : `Vorbei nach ${de(r.time, 0)} Sekunden.`;
    const before = (s: number) => m.pilots[s].lives;
    const scores = c.pilots.map((q) => `<div class="score ${q.lives <= 0 ? 'out' : ''}" style="--c:${hex(this.paintOf(q.seat).main)}"><img alt="" src="${this.stage.portrait(m.pilots[q.seat].spec, this.paintOf(q.seat))}"><b>${q.lives}</b> ${before(q.seat) > q.lives ? `<s>−${before(q.seat) - q.lives}</s>` : ''}<br>${esc(q.name)}</div>`).join('');
    const quote = (win ? prof.lose : prof.win)[m.round % 2];
    this.sheet(`<h1 class="${win ? 'w' : 'l'}">${win ? 'Sieg' : r.winner < 0 ? 'Remis' : 'Schrott'}</h1><p>${lead}</p><p style="color:var(--dim);margin-top:-4px">${foe.name}: „${quote}“</p><div class="rows">${rows}</div><p style="font-size:15.5px;margin:-4px 0 6px;color:var(--dim)">Balken: Schaden gemacht und abgefangen. ${fact}</p><div class="scores">${scores}</div><div class="two"><button class="sq" data-a="again"><b>Nochmal</b>ansehen</button><button class="go" data-a="next">${c.phase === 'done' || c.pilots[0].lives <= 0 ? 'Abrechnung' : 'Umbauen'}</button></div>`, false);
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
    const wins = this.me.record.filter((x) => x === 's').length; audio.setMood('shop'); audio.play(place === 1 ? 'win' : 'lose');
    this.stage.endFight(); this.screen = 'title'; $('nums').innerHTML = ''; this.stage.showShop(this.me.spec, this.paintOf(0), 'all'); this.stage.showArc(null, null);
    const line = place === 1 ? 'Der Hafen gehört dir.' : place === 2 ? 'Knapp. Einer war besser verschraubt.' : place === 3 ? 'Immerhin nicht als Erster versenkt.' : 'Als Erster versenkt. Den Schrott holt morgen jemand ab.';
    $('ui').innerHTML = `<div class="title"><h1 style="${place === 1 ? '' : 'color:var(--foe)'}">Platz ${place}</h1><p>${line}</p></div><div class="deck"><div class="scores">${[...m.pilots].sort((a, b) => (a.place || 1) - (b.place || 1)).map((q) => `<div class="score" style="--c:${hex(this.paintOf(q.seat).main)}"><img alt="" src="${this.stage.portrait(q.spec, this.paintOf(q.seat))}"><b>${q.place || 1}.</b> ${esc(q.name)}</div>`).join('')}</div><p style="font-size:18px;margin-bottom:10px">${m.pilots[0].record.length} Runden, ${wins} Siege.</p><div class="two"><button class="sq" data-a="title"><b>Startseite</b>Rumpf wählen</button><button class="go" data-a="start">Nochmal</button></div><div style="height:8px"></div></div>`;
    localStorage.removeItem(SAVE); try { localStorage.setItem(META, JSON.stringify(M)); } catch { /* egal */ } this.measure();
  }

  // ---------- Bild ----------
  private frame(dt: number) {
    this.stage.update(dt); if (this.screen === 'shop') this.placeSockets();
    if (this.tickT > 0) { this.tickT -= dt; if (this.tickT <= 0) { this.ticker = ''; const t = document.getElementById('tick'); if (t) t.textContent = ''; } }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').className = ''; }
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function statLine(d: PartDef, star: number): string {
  const x = STAR_MULT[star], y = POWER_MULT[star], out: string[] = [];
  const dps = d.dmg && d.cd ? (d.dmg * x * (d.kind === 'rocket' ? 4 : 1)) / d.cd : 0;
  if (d.kind === 'drive') { const s = d.drive!; out.push(`Tempo ${de(s.speed * (1 + 0.08 * (star - 1)))}`, `Wendung ${de(s.turn * (1 + 0.08 * (star - 1)))}`, `Rückstoß ${Math.round(s.push * 100)} %`); return out.join(' · '); }
  if (dps && d.kind !== 'nitro' && d.kind !== 'mine') out.push(`${de(dps)} Schaden/s`); else if (d.dmg) out.push(`${Math.round(d.dmg * x)} Schaden`);
  if (d.range && d.range > 1.6) out.push(`Reichweite ${de(d.range)}`);
  if (d.kind === 'net') out.push(`hält ${de(d.power! * y)} s`); if (d.kind === 'shield') out.push(`${Math.round(d.power! * x)} Schild`); if (d.kind === 'crane') out.push(`${de(d.power! * x)} Reparatur/s`); if (d.kind === 'frost') out.push(`bremst ${de(d.power! * y)} s`);
  if (d.kind === 'trafo') out.push(`+${Math.round(d.power! * y * 100)} % Ladetempo`);
  out.push(`hält ${Math.round(d.hp * x)}`); return out.join(' · ');
}
