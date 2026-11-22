/**
 * Point d'entrée de l'interface : construit le DOM, fait tourner la boucle,
 * traduit les gestes du joueur en commandes pour la simulation.
 */
import { ANIMALS, CREATURES, EVOLUTIONS, HUMANS, NODES, ORGANS, ORGAN_ORDER, STAGE_NAMES, TENTACLE } from '../content/content';
import { TPS, Terrain, tkey } from '../sim/types';
import type { CmdResult, Command, GameState, GrowthPlan, Pt } from '../sim/types';
import { applyCommand, createGame, tick } from '../sim/sim';
import { deserialize, serialize } from '../sim/save';
import { isBrainTile, planGrowth } from '../sim/tentacles';
import { canPlaceOrgan } from '../sim/organs';
import { Camera } from '../render/camera';
import { Minimap } from '../render/minimap';
import { Renderer } from '../render/renderer';
import type { Overlay } from '../render/renderer';
import { compass, fmt, fmtTime, h } from './dom';
import { Hud, nodeLabel } from './hud';
import type { TipLine, Tool } from './hud';

const SAVE_KEY = 'voracine.sauvegarde.v1';
const AUTOSAVE_MS = 60000;
const MAX_TICKS_PER_FRAME = 12;

interface TestHook { readonly state: GameState; setSpeed(n: number): void; newGame(seed?: number): void }
declare global { interface Window { __voracine?: TestHook } }

export function mount(root: HTMLElement): void {
  root.textContent = '';
  const wrap = h('div', 'vx-root', undefined, root);
  const canvas = h('canvas', 'vx-canvas', undefined, wrap);
  canvas.tabIndex = -1;

  const cam = new Camera();
  const renderer = new Renderer(canvas);
  const minimap = new Minimap(168);
  minimap.canvas.className = 'vx-minimap-canvas';

  let game!: GameState;
  let speed = 1;
  let lastSpeed = 1;
  let tool: Tool = { kind: 'tentacule' };
  let memSave: string | null = null;
  let lastAutosave = performance.now();
  let defeatShown = false;
  let fatal = false;
  let version = 0; // augmente à chaque commande : invalide les aperçus

  const overlay: Overlay = {
    hover: null, plan: null, planFrom: null, organ: null, organCheck: null,
    removeKeys: null, removeOrgan: 0, rangeOrgan: 0,
    prevX: new Map(), prevY: new Map(), alpha: 1, waveLabel: '',
  };

  // ------------------------------------------------------------ sauvegarde
  function writeSave(): boolean {
    if (!game || game.gameOver || fatal) return false;
    let text: string;
    try { text = serialize(game); } catch { return false; }
    memSave = text;
    lastAutosave = performance.now();
    try { window.localStorage.setItem(SAVE_KEY, text); return true; } catch { return false; }
  }
  function readSave(): string | null {
    try { const t = window.localStorage.getItem(SAVE_KEY); if (t) return t; } catch { /* stockage indisponible */ }
    return memSave;
  }
  function setGame(state: GameState): void {
    game = state;
    fatal = false;
    defeatShown = false;
    acc = 0;
    version++;
    overlay.prevX.clear(); overlay.prevY.clear();
    overlay.plan = null; overlay.planFrom = null; overlay.removeKeys = null; overlay.removeOrgan = 0;
    previewKey = '';
    renderer.reset(state.seed);
    cam.x = state.brain.x + 0.5; cam.y = state.brain.y + 0.5;
    hud.resetGame();
    lastAutosave = performance.now();
    if (speed === 0) speed = lastSpeed || 1;
  }
  function newGame(seed?: number): void {
    const s = seed === undefined ? ((Math.random() * 0x7fffffff) | 0) + 1 : seed | 0;
    setGame(createGame(s));
    writeSave();
  }
  function loadText(text: string): string | null {
    let st: GameState;
    try { st = deserialize(text); } catch (e) { return 'Texte de sauvegarde illisible : ' + (e instanceof Error ? e.message : 'format inconnu') + '.'; }
    if (!st || !st.brain || !st.segments) return 'Texte de sauvegarde illisible.';
    setGame(st);
    return null;
  }

  // ------------------------------------------------------------ commandes
  function command(cmd: Command, quiet = false): CmdResult {
    let r: CmdResult;
    try { r = applyCommand(game, cmd); } catch (e) { r = { ok: false, reason: e instanceof Error ? e.message : 'Erreur.' }; }
    version++;
    if (!r.ok && !quiet) hud.toast(r.reason || 'Action impossible.', 'bad', undefined, 'cmd:' + (r.reason || ''));
    return r;
  }
  function setSpeed(n: number): void {
    speed = n;
    if (n > 0) lastSpeed = n;
  }
  function selectTool(t: Tool): void {
    if (t.kind === 'organe' && game.evo.stage < ORGANS[t.organ].stage) {
      hud.toast('Stade ' + ORGANS[t.organ].stage + ' requis (' + STAGE_NAMES[ORGANS[t.organ].stage] + ').', 'bad', undefined, 'outil');
      return;
    }
    tool = t;
    press = null;
    previewKey = '';
    canvas.dataset.tool = t.kind;
  }
  function goto(x: number, y: number): void { cam.x = x + 0.5; cam.y = y + 0.5; if (cam.zoom < 14) cam.zoom = 18; }

  const hud = new Hud(wrap, {
    setSpeed, selectTool, goto,
    buy: (id) => { const r = command({ type: 'evoluer', id }, true); hud.refreshEvolution(game); return r; },
    newGame: () => newGame(),
    saveNow: () => writeSave(),
    loadLast: () => { const t = readSave(); return !!t && loadText(t) === null; },
    hasSave: () => !!readSave(),
    exportText: () => serialize(game),
    importText: (t) => { const err = loadText(t); if (!err) writeSave(); return err; },
  }, minimap.canvas);
  canvas.dataset.tool = tool.kind;

  // ------------------------------------------------------------ démarrage
  let acc = 0;
  let previewKey = '';
  try {
    const saved = readSave();
    let ok = false;
    if (saved) {
      try { const st = deserialize(saved); if (st && !st.gameOver) { setGame(st); ok = true; } } catch { ok = false; }
    }
    if (!ok) newGame();
  } catch (e) {
    fatal = true;
    hud.setError("La simulation n'a pas pu démarrer : " + (e instanceof Error ? e.message : String(e)));
    return;
  }

  window.__voracine = {
    get state() { return game; },
    setSpeed,
    newGame: (seed?: number) => newGame(seed),
  };

  // ------------------------------------------------------------ taille
  function resize(): void {
    const w = wrap.clientWidth || 1, hh = wrap.clientHeight || 1;
    cam.w = w; cam.h = hh;
    renderer.resize(w, hh, Math.min(2, window.devicePixelRatio || 1));
  }
  resize();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(wrap);
  window.addEventListener('resize', resize);

  // ------------------------------------------------------------ pointeur
  interface Ptr { x: number; y: number; type: string }
  const pointers = new Map<number, Ptr>();
  let mouse: { x: number; y: number } | null = null;
  let panId = -1;
  let pinch: { d: number } | null = null;
  /** geste d'outil en cours (bouton principal enfoncé) */
  let press: { id: number; from: Pt | null; lastTile: number } | null = null;

  const local = (e: PointerEvent | WheelEvent): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const tileAt = (sx: number, sy: number): Pt => ({ x: Math.floor(cam.wx(sx)), y: Math.floor(cam.wy(sy)) });
  const isOrigin = (x: number, y: number): boolean => {
    if (isBrainTile(game, x, y)) return true;
    const s = game.segments.get(tkey(x, y));
    return !!s && s.connected;
  };

  /** Les points reliés (segments ou tuiles du cerveau) les plus proches de la cible. */
  function nearestOrigins(to: Pt, count: number): Pt[] {
    const best: { x: number; y: number; d: number }[] = [];
    const push = (x: number, y: number): void => {
      const d = (x - to.x) * (x - to.x) + (y - to.y) * (y - to.y);
      if (best.length === count && d >= best[count - 1].d) return;
      let i = best.length;
      while (i > 0 && best[i - 1].d > d) i--;
      best.splice(i, 0, { x, y, d });
      if (best.length > count) best.pop();
    };
    const b = game.brain;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) push(b.x + dx, b.y + dy);
    for (const s of game.segments.values()) if (s.connected) push(s.x, s.y);
    return best;
  }

  function bestPlan(to: Pt): { plan: GrowthPlan; from: Pt } | null {
    let first: { plan: GrowthPlan; from: Pt } | null = null;
    let best: { plan: GrowthPlan; from: Pt } | null = null;
    for (const from of nearestOrigins(to, 3)) {
      let plan: GrowthPlan;
      try { plan = planGrowth(game, from, to); } catch { continue; }
      if (!first) first = { plan, from };
      if (plan.ok && (!best || plan.cost < best.plan.cost)) best = { plan, from };
      if (plan.ok && best && best.from === from && first.from === from) break; // le plus proche convient
    }
    return best || first;
  }

  function useTool(t: Pt, first: boolean): void {
    if (tool.kind === 'organe') {
      if (first) command({ type: 'organe', organ: tool.organ, x: t.x, y: t.y });
      else {
        let ok = false;
        try { ok = canPlaceOrgan(game, tool.organ, t.x, t.y).ok; } catch { ok = false; }
        if (ok) command({ type: 'organe', organ: tool.organ, x: t.x, y: t.y }, true);
      }
    } else if (tool.kind === 'retirer' && first) {
      if (game.organAt.has(tkey(t.x, t.y)) || game.segments.has(tkey(t.x, t.y))) command({ type: 'retirer', x: t.x, y: t.y });
    }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    const p = local(e);
    pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* rien */ }
    mouse = p;
    if (e.pointerType === 'touch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
      press = null; panId = -1;
      return;
    }
    if (game.gameOver) return;
    const panButton = e.button === 1 || e.button === 2;
    if (panButton || tool.kind === 'aucun') { panId = e.pointerId; e.preventDefault(); return; }
    if (e.button !== 0) return;
    const t = tileAt(p.x, p.y);
    press = { id: e.pointerId, from: tool.kind === 'tentacule' && isOrigin(t.x, t.y) ? t : null, lastTile: tkey(t.x, t.y) };
    useTool(t, true);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    const prev = pointers.get(e.pointerId);
    mouse = p;
    if (prev) {
      if (pinch && pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
        const d = Math.hypot(p.x - other.x, p.y - other.y);
        const mx = (p.x + other.x) / 2, my = (p.y + other.y) / 2;
        if (pinch.d > 0) cam.zoomAt(mx, my, d / pinch.d);
        cam.x -= (p.x - prev.x) / 2 / cam.zoom; cam.y -= (p.y - prev.y) / 2 / cam.zoom;
        pinch.d = d;
      } else if (panId === e.pointerId) {
        cam.x -= (p.x - prev.x) / cam.zoom; cam.y -= (p.y - prev.y) / cam.zoom;
      } else if (press && press.id === e.pointerId) {
        const t = tileAt(p.x, p.y), k = tkey(t.x, t.y);
        if (k !== press.lastTile) { press.lastTile = k; useTool(t, false); }
      }
      prev.x = p.x; prev.y = p.y;
    }
  });
  const release = (e: PointerEvent, cancel: boolean): void => {
    const p = local(e);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (panId === e.pointerId) panId = -1;
    if (press && press.id === e.pointerId) {
      const pr = press;
      press = null;
      if (!cancel && tool.kind === 'tentacule' && !game.gameOver) {
        const t = tileAt(p.x, p.y);
        if (pr.from) {
          if (pr.from.x !== t.x || pr.from.y !== t.y) command({ type: 'pousser', from: pr.from, to: t });
        } else if (!isOrigin(t.x, t.y)) {
          const bp = bestPlan(t);
          if (bp) command({ type: 'pousser', from: bp.from, to: t });
        }
        previewKey = '';
      }
    }
    if (e.pointerType === 'touch') mouse = null;
  };
  canvas.addEventListener('pointerup', (e) => release(e, false));
  canvas.addEventListener('pointercancel', (e) => release(e, true));
  canvas.addEventListener('pointerleave', (e) => { if (!pointers.has(e.pointerId)) mouse = null; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e);
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    cam.zoomAt(p.x, p.y, Math.exp(-Math.max(-300, Math.min(300, dy)) * 0.0016));
  }, { passive: false });

  // mini-carte
  const mmMove = (e: PointerEvent): void => {
    const r = minimap.canvas.getBoundingClientRect();
    const w = minimap.toWorld(game, ((e.clientX - r.left) / r.width) * minimap.size, ((e.clientY - r.top) / r.height) * minimap.size);
    cam.x = w.x; cam.y = w.y;
  };
  minimap.canvas.addEventListener('pointerdown', (e) => { try { minimap.canvas.setPointerCapture(e.pointerId); } catch { /* rien */ } mmMove(e); });
  minimap.canvas.addEventListener('pointermove', (e) => { if (e.buttons & 1 || e.pointerType === 'touch') mmMove(e); });

  // ------------------------------------------------------------ clavier
  const keys = new Set<string>();
  const TOOLS: Tool[] = [{ kind: 'tentacule' }, ...ORGAN_ORDER.map((o) => ({ kind: 'organe', organ: o }) as Tool), { kind: 'retirer' }];
  window.addEventListener('keydown', (e) => {
    const tg = e.target as HTMLElement | null;
    if (tg && (tg.tagName === 'TEXTAREA' || tg.tagName === 'INPUT')) { if (e.key === 'Escape') tg.blur(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'Escape') {
      if (!hud.close()) selectTool({ kind: 'aucun' });
      return;
    }
    if (k === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (!game.gameOver) setSpeed(speed === 0 ? lastSpeed || 1 : 0);
      return;
    }
    if (hud.open === 'defaite') return;
    if (k === 'e') { hud.toggle('evolution'); return; }
    if (k === 'm') { hud.toggle('menu'); return; }
    if (k === 'c' || k === 'Home') { cam.x = game.brain.x + 0.5; cam.y = game.brain.y + 0.5; e.preventDefault(); return; }
    const m = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (m) {
      const t = TOOLS[Number(m[2]) - 1];
      if (t) selectTool(t);
      return;
    }
    if (k.startsWith('Arrow')) e.preventDefault();
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); });
  window.addEventListener('blur', () => keys.clear());
  // un bouton cliqué ne doit pas garder le clavier (Espace = pause)
  wrap.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b) b.blur();
  });

  // ------------------------------------------------------------ événements de la simulation
  function processEvents(): void {
    if (!game.events.length) return;
    const evs = game.events.splice(0, game.events.length);
    for (const ev of evs) {
      switch (ev.type) {
        case 'assautDebut':
          hud.banner('Assaut ' + ev.number + ' : les humains arrivent par ' + compass(game.waves.dir));
          writeSave();
          break;
        case 'assautFin':
          hud.toast('Assaut ' + ev.number + ' repoussé. Profite du répit pour repousser et t’étendre.', 'good');
          break;
        case 'stade':
          hud.banner('Nouveau stade : ' + (STAGE_NAMES[ev.stage] || ev.stage));
          hud.toast('Le cerveau-mère atteint le stade ' + (STAGE_NAMES[ev.stage] || ev.stage) + '.', 'good');
          break;
        case 'evolution': {
          const def = EVOLUTIONS.find((d) => d.id === ev.id);
          if (def && !def.toStage) hud.toast('Évolution acquise : ' + def.name + '.', 'good');
          break;
        }
        case 'cerveauTouche':
          hud.toast('Le cerveau-mère est attaqué !', 'bad', { x: game.brain.x, y: game.brain.y }, 'cerveau');
          break;
        case 'coupe':
          hud.toast('Tentacule coupé', 'bad', { x: ev.x, y: ev.y }, 'coupe');
          break;
        case 'epuise':
          if (NODES[ev.kind] && NODES[ev.kind].item !== 'biomasse') hud.toast(nodeLabel(ev.kind) + ' épuisé', 'info', { x: ev.x, y: ev.y }, 'epuise' + ev.kind);
          break;
        case 'ichor':
          hud.toast("Veine d'ichor atteinte : la matière que ta race traque.", 'good', { x: ev.x, y: ev.y }, 'ichor');
          break;
        case 'avantPosteDetruit':
          hud.toast('Avant-poste humain détruit. Butin absorbé.', 'good', { x: ev.x, y: ev.y });
          break;
        case 'defaite':
          break;
      }
    }
  }

  // ------------------------------------------------------------ aperçus et infobulle
  function subtree(rootKey: number): number[] {
    const kids = new Map<number, number[]>();
    for (const [k, s] of game.segments) {
      if (s.parent === -1) continue;
      const l = kids.get(s.parent);
      if (l) l.push(k); else kids.set(s.parent, [k]);
    }
    const out: number[] = [rootKey];
    for (let i = 0; i < out.length; i++) { const l = kids.get(out[i]); if (l) for (const k of l) out.push(k); }
    return out;
  }

  function updatePreview(hover: Pt | null): void {
    overlay.hover = hover;
    overlay.organ = tool.kind === 'organe' ? tool.organ : null;
    const key = !hover ? '' : tool.kind + (tool.kind === 'organe' ? tool.organ : '') + ':' + hover.x + ',' + hover.y + ':' +
      (press && press.from ? press.from.x + ',' + press.from.y : '') + ':' + version + ':' + Math.floor(game.tick / 10) + ':' + game.segments.size;
    if (key === previewKey) return;
    previewKey = key;
    overlay.plan = null; overlay.planFrom = null; overlay.organCheck = null;
    overlay.removeKeys = null; overlay.removeOrgan = 0;
    if (!hover || game.gameOver) return;
    if (tool.kind === 'tentacule') {
      if (press && press.from) {
        if (press.from.x !== hover.x || press.from.y !== hover.y) {
          try { overlay.plan = planGrowth(game, press.from, hover); overlay.planFrom = press.from; } catch { overlay.plan = null; }
        }
      } else if (!isOrigin(hover.x, hover.y)) {
        const bp = bestPlan(hover);
        if (bp) { overlay.plan = bp.plan; overlay.planFrom = bp.from; }
      }
    } else if (tool.kind === 'organe') {
      try { overlay.organCheck = canPlaceOrgan(game, tool.organ, hover.x, hover.y); } catch { overlay.organCheck = { ok: false }; }
    } else if (tool.kind === 'retirer') {
      const k = tkey(hover.x, hover.y);
      const oid = game.organAt.get(k);
      if (oid) overlay.removeOrgan = oid;
      else if (game.segments.has(k)) overlay.removeKeys = subtree(k);
    }
  }

  function buildTip(hover: Pt, wx: number, wy: number): TipLine[] {
    const lines: TipLine[] = [];
    const head = (t: string): void => { lines.push({ t, cls: 'vx-tip-h' }); };
    const dim = (t: string): void => { lines.push({ t, cls: 'vx-tip-dim' }); };
    const hp = (a: number, b: number): string => 'Vie : ' + fmt(Math.ceil(a)) + ' / ' + fmt(b);
    // unités sous le curseur
    let bestD = 0.75 * 0.75, found = false;
    let unit: TipLine[] = [];
    for (const u of game.humans.values()) {
      const d = (u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy);
      if (d < bestD) { bestD = d; found = true; unit = [{ t: HUMANS[u.type].name + ' (humain)', cls: 'vx-tip-h' }, { t: hp(u.hp, u.maxHp), cls: 'vx-tip-dim' }]; }
    }
    for (const u of game.creatures.values()) {
      const d = (u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy);
      if (d < bestD) { bestD = d; found = true; unit = [{ t: CREATURES[u.type].name, cls: 'vx-tip-h' }, { t: hp(u.hp, u.maxHp), cls: 'vx-tip-dim' }]; }
    }
    for (const u of game.animals.values()) {
      const d = (u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy);
      if (d < bestD) { bestD = d; found = true; unit = [{ t: ANIMALS[u.type].name, cls: 'vx-tip-h' }, { t: 'Vaut ' + ANIMALS[u.type].biomasse + ' de biomasse', cls: 'vx-tip-dim' }]; }
    }
    if (!found) for (const o of game.outposts.values()) {
      const ox = Number.isInteger(o.x) ? o.x + 0.5 : o.x, oy = Number.isInteger(o.y) ? o.y + 0.5 : o.y;
      if (Math.abs(ox - wx) < 1.4 && Math.abs(oy - wy) < 1.4) {
        found = true;
        unit = [{ t: 'Avant-poste humain, niveau ' + o.level, cls: 'vx-tip-h' }, { t: hp(o.hp, o.maxHp), cls: 'vx-tip-dim' }];
      }
    }
    lines.push(...unit);
    const k = tkey(hover.x, hover.y);
    const oid = game.organAt.get(k);
    const organ = oid ? game.organs.get(oid) : undefined;
    overlay.rangeOrgan = organ ? organ.id : 0;
    const seg = game.segments.get(k);
    if (organ) {
      head(ORGANS[organ.type].name);
      dim(hp(organ.hp, organ.maxHp));
      if (organ.building > 0) dim('En croissance, ' + fmtTime(organ.building / TPS));
      else if (!organ.connected) lines.push({ t: 'Coupé du réseau : inactif', cls: 'vx-tip-bad' });
    }
    if (seg) {
      head('Tentacule, grosseur ' + seg.level);
      dim('Paquets passés : ' + fmt(seg.flowed));
      if (seg.level < 3) dim('Grossit à ' + fmt(TENTACLE.thicken[seg.level + 1]) + ' paquets');
      if (seg.hp < seg.maxHp) dim(hp(seg.hp, seg.maxHp));
      if (!seg.connected) lines.push({ t: 'Coupé du cerveau : il dépérit', cls: 'vx-tip-bad' });
      else if (seg.rooted) lines.push({ t: 'Enraciné : il absorbe', cls: 'vx-tip-ok' });
    } else if (isBrainTile(game, hover.x, hover.y) && !found) {
      head('Cerveau-mère');
      dim(hp(game.brain.hp, game.brain.maxHp));
    }
    const node = renderer.chunks.nodeAt(game, hover.x, hover.y);
    if (node && node.amount > 0 && NODES[node.kind]) {
      head(NODES[node.kind].name);
      dim('Reste : ' + fmt(node.amount));
    } else if (!lines.length) {
      const t = renderer.chunks.terrainAt(game, hover.x, hover.y);
      if (t === Terrain.Eau) dim(game.evo.crossWater ? 'Eau' : 'Eau : infranchissable pour l’instant');
      else if (t === Terrain.Roche) dim(game.evo.crossRock ? 'Roche' : 'Roche : infranchissable pour l’instant');
    }
    // ligne de l'outil
    if (tool.kind === 'tentacule' && overlay.plan) {
      const p = overlay.plan;
      if (p.ok) lines.push({ t: 'Pousser ' + p.path.length + (p.path.length > 1 ? ' tuiles' : ' tuile') + ' : ' + fmt(Math.ceil(p.cost)) + ' de biomasse', cls: 'vx-tip-ok' });
      else lines.push({ t: p.reason || 'Tracé impossible', cls: 'vx-tip-bad' });
    } else if (tool.kind === 'organe') {
      const c = overlay.organCheck;
      if (c && c.ok) lines.push({ t: 'Poser : ' + ORGANS[tool.organ].name, cls: 'vx-tip-ok' });
      else lines.push({ t: (c && c.reason) || 'Pose impossible ici', cls: 'vx-tip-bad' });
    } else if (tool.kind === 'retirer') {
      if (overlay.removeOrgan) lines.push({ t: "Retirer l'organe", cls: 'vx-tip-bad' });
      else if (overlay.removeKeys) lines.push({ t: 'Retirer ' + overlay.removeKeys.length + (overlay.removeKeys.length > 1 ? ' segments' : ' segment'), cls: 'vx-tip-bad' });
    }
    return lines;
  }

  // ------------------------------------------------------------ boucle
  let last = performance.now();
  let frameNo = 0;

  function snapshot(): void {
    const px = overlay.prevX, py = overlay.prevY;
    px.clear(); py.clear();
    for (const u of game.humans.values()) { px.set(u.id, u.x); py.set(u.id, u.y); }
    for (const u of game.creatures.values()) { px.set(u.id, u.x); py.set(u.id, u.y); }
    for (const u of game.animals.values()) { px.set(u.id, u.x); py.set(u.id, u.y); }
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(250, Math.max(0, now - last));
    last = now;
    frameNo++;
    if (fatal) return;

    // caméra au clavier
    const typing = hud.open === 'menu';
    if (!typing && keys.size) {
      const v = (620 / cam.zoom) * (dt / 1000) * (keys.has('Shift') ? 2 : 1);
      if (keys.has('z') || keys.has('w') || keys.has('ArrowUp')) cam.y -= v;
      if (keys.has('s') || keys.has('ArrowDown')) cam.y += v;
      if (keys.has('q') || keys.has('a') || keys.has('ArrowLeft')) cam.x -= v;
      if (keys.has('d') || keys.has('ArrowRight')) cam.x += v;
    }

    // simulation à pas fixe
    const running = speed > 0 && !game.gameOver && hud.open !== 'menu';
    if (running) {
      acc += (dt / 1000) * TPS * speed;
      let n = Math.floor(acc);
      if (n > MAX_TICKS_PER_FRAME) { n = MAX_TICKS_PER_FRAME; acc = n; }
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        snapshot();
        try { tick(game); } catch (e) {
          fatal = true;
          hud.setError('Erreur dans la simulation : ' + (e instanceof Error ? e.message : String(e)));
          console.error(e);
          return;
        }
        acc -= 1;
        if (performance.now() - t0 > 28) { if (acc > 1) acc = 1; break; }
      }
      overlay.alpha = Math.max(0, Math.min(1, acc));
    } else overlay.alpha = 1;
    try { processEvents(); } catch (e) { console.error(e); }

    if (game.gameOver && !defeatShown) {
      defeatShown = true;
      press = null;
      hud.showDefeat(game);
    }
    if (!game.gameOver && now - lastAutosave > AUTOSAVE_MS) writeSave();

    // survol
    const hover = mouse && hud.open === 'aucun' ? tileAt(mouse.x, mouse.y) : null;
    updatePreview(hover);
    if (hover && mouse && !game.gameOver && panId === -1) {
      const lines = buildTip(hover, cam.wx(mouse.x), cam.wy(mouse.y));
      hud.tip(lines, mouse.x, mouse.y);
    } else { overlay.rangeOrgan = 0; hud.tip(null); }

    const w = game.waves;
    overlay.waveLabel = w.phase === 'assaut' ? 'Assaut ' + w.number + ' en cours' : 'Assaut ' + w.number + ' dans ' + fmtTime(w.timer / TPS);

    try {
      renderer.draw(game, cam, overlay, now / 1000);
      if (frameNo % 12 === 1) minimap.draw(game, cam);
      if (frameNo % 6 === 1) hud.update(game, speed, tool);
    } catch (e) {
      console.error(e);
      hud.setError("Erreur d'affichage : " + (e instanceof Error ? e.message : String(e)));
    }
  }
  requestAnimationFrame(frame);

  // sauvegarde quand la page se cache
  document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(); });
}
