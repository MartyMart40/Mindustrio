/**
 * SITES et PALIERS : des lieux à conquérir sur la carte (reliques, couvains, cocon de colosse,
 * antenne humaine), visibles dès le début, et des paliers qui paient les exploits en chemin.
 *
 * Le placement est pur (graine + planète) et ne charge aucun morceau de l'état. Le reste
 * vit dans GameState (sites, boons, paliers, calmBonus) et se sérialise tel quel.
 */
import { BOONS, BOON_ORDER, MILIEU, OUTPOST, PALIERS, PALIERS_V, SITES, SITE_RULES } from '../content/content';
import type { PalierStat } from '../content/content';
import { spawnCreature } from './combat';
import { arbreCapture } from './arbre';
import { rescaleHp } from './evolution';
import { hash2, rand } from './rng';
import { planetScale } from './scale';
import { gain } from './stock';
import type { GameState, Mods, Site, SiteKind } from './types';
import { CHUNK, TPS, tkey } from './types';
import { generateChunk, planetTargets, terrainGrid } from './world';
import { Terrain } from './types';

export interface PlannedSite { kind: SiteKind; x: number; y: number; boon?: string }

/** Ordre des types : le premier site est toujours une relique ; ensuite 3 reliques, 2 couvains, 1 cocon, 1 antenne, puis des ajouts. */
const KIND_ORDER: SiteKind[] = ['relique', 'couvain', 'relique', 'cocon', 'antenne', 'couvain', 'relique', 'couvain', 'relique', 'antenne'];

const SLICES = 12;
const SLICE = (Math.PI * 2) / SLICES;
/** Part de cercle (0..11) d'une tuile, vue du cerveau. */
export function siteSlice(x: number, y: number): number {
  let a = Math.atan2(y, x);
  if (a < 0) a += Math.PI * 2;
  return Math.min(SLICES - 1, Math.floor(a / SLICE));
}

export const siteCount = (planet: number): number => Math.min(SITE_RULES.max, SITE_RULES.base + Math.max(0, Math.floor(planet) - 1));

/** Nombre de fossiles génétiques d'une planète (voir SITE_RULES.fossile). */
export const fossilCount = (planet: number): number => {
  const r = SITE_RULES.fossile;
  return Math.min(r.max, r.base + Math.floor((Math.max(1, Math.floor(planet)) - 1) / r.parPlanetes));
};

let sitesMemo: { seed: number; planet: number; list: PlannedSite[]; fossils: PlannedSite[] } | null = null;

/** Emplacements des fossiles génétiques d'une planète (pur, mémorisé avec les sites). */
export function planetFossils(seed: number, planet: number): PlannedSite[] {
  planetSites(seed, planet);
  return sitesMemo !== null ? sitesMemo.fossils : [];
}

/** Emplacements des sites d'une planète. PUR et mémorisé : aucun morceau de l'état n'est chargé. */
export function planetSites(seed: number, planet: number): PlannedSite[] {
  const p = Math.max(1, Math.floor(planet));
  if (sitesMemo !== null && sitesMemo.seed === seed && sitesMemo.planet === p) return sitesMemo.list;
  const s = (seed ^ Math.imul(p, 0x2545f491)) | 0;
  const n = siteCount(p);
  const grid = terrainGrid(seed, p);
  const targets = planetTargets(seed, p);
  const chunks = new Map<string, ReturnType<typeof generateChunk>>();
  const free = (x: number, y: number): boolean => {
    if (Math.abs(x) > grid.r - 2 || Math.abs(y) > grid.r - 2) return false;
    const i = (y + grid.r) * grid.size + x + grid.r;
    if (grid.reach[i] !== 1) return false;
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    const k = cx + ',' + cy;
    let c = chunks.get(k);
    if (c === undefined) { c = generateChunk(seed, cx, cy, p); chunks.set(k, c); }
    const li = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
    return c.terrain[li] === Terrain.Sol && c.nodeKind[li] === 0;
  };
  // parts du cercle dans un ordre mélangé (une seule par site)
  const order = Array.from({ length: SLICES }, (_, i) => i);
  for (let i = SLICES - 1; i > 0; i--) {
    const j = Math.floor(hash2(s, i, 201) * (i + 1));
    const t = order[i]; order[i] = order[j]; order[j] = t;
  }
  const used = new Set<number>();
  const list: PlannedSite[] = [];
  for (let i = 0; i < n; i++) {
    const kind = KIND_ORDER[i];
    const lo = SITE_RULES.distMin, hi = i === 0 ? SITE_RULES.firstMax : SITE_RULES.distMax;
    let found: { x: number; y: number } | null = null;
    // la part prévue d'abord, puis les parts libres suivantes si le terrain n'offre rien
    const slices = [order[i], ...order.filter((q) => q !== order[i])];
    search:
    for (const sl of slices) {
      if (used.has(sl)) continue;
      for (let a = 0; a < 60; a++) {
        const ang = (sl + 0.1 + 0.8 * hash2(s, i * 64 + a, 202)) * SLICE;
        const d = lo + (a < 40 ? hash2(s, i * 64 + a, 203) : hash2(s, i * 64 + a, 204)) * (hi - lo);
        const x = Math.round(Math.cos(ang) * d), y = Math.round(Math.sin(ang) * d);
        const dd = Math.hypot(x, y);
        if (dd < lo || dd > hi || siteSlice(x, y) !== sl || !free(x, y)) continue;
        let ok = true;
        for (const t of targets) if (Math.hypot(t.x - x, t.y - y) < SITE_RULES.targetClear) { ok = false; break; }
        if (!ok) continue;
        found = { x, y };
        used.add(sl);
        break search;
      }
    }
    if (found !== null) list.push({ kind, x: found.x, y: found.y });
  }
  // bienfaits : un par relique, sans doublon sur la planète
  const boons = BOON_ORDER.slice();
  for (let i = boons.length - 1; i > 0; i--) {
    const j = Math.floor(hash2(s, i, 205) * (i + 1));
    const t = boons[i]; boons[i] = boons[j]; boons[j] = t;
  }
  let b = 0;
  for (const site of list) if (site.kind === 'relique') site.boon = boons[b++ % boons.length];
  // fossiles génétiques : APRÈS les sites (autres sels de hachage), donc les sites déjà posés ne bougent pas
  const fossils: PlannedSite[] = [];
  const fr = SITE_RULES.fossile;
  const nf = fossilCount(p);
  for (let i = 0; i < nf; i++) {
    for (let a = 0; a < 120; a++) {
      const ang = hash2(s, i * 128 + a, 210) * Math.PI * 2;
      const d = fr.distMin + hash2(s, i * 128 + a, 211) * (fr.distMax - fr.distMin);
      const x = Math.round(Math.cos(ang) * d), y = Math.round(Math.sin(ang) * d);
      const dd = Math.hypot(x, y);
      if (dd < fr.distMin || dd > fr.distMax || !free(x, y)) continue;
      let ok = true;
      for (const t of targets) if (Math.hypot(t.x - x, t.y - y) < SITE_RULES.targetClear) { ok = false; break; }
      for (const o of list) if (Math.hypot(o.x - x, o.y - y) < fr.entre) { ok = false; break; }
      for (const o of fossils) if (Math.hypot(o.x - x, o.y - y) < fr.entre) { ok = false; break; }
      if (!ok) continue;
      fossils.push({ kind: 'fossile', x, y });
      break;
    }
  }
  sitesMemo = { seed, planet: p, list, fossils };
  return list;
}

/**
 * Sème les sites de la planète dans l'état (début de partie, ou sauvegarde d'avant les sites).
 * Sans effet si l'état en a déjà ; ne double jamais une antenne déjà posée.
 */
export function seedSites(state: GameState): void {
  if (state.sites !== undefined && state.sites.length > 0) return;
  const planned = planetSites(state.seed, state.planet);
  const sites: Site[] = [];
  planned.forEach((p, i) => {
    const site: Site = { id: i + 1, kind: p.kind, x: p.x, y: p.y, progress: 0, done: false };
    if (p.boon !== undefined) site.boon = p.boon;
    sites.push(site);
    if (p.kind === 'antenne') {
      for (const o of state.outposts.values()) if (o.special === 'antenne' && o.x === p.x && o.y === p.y) return;
      const hp = Math.round(SITE_RULES.antenne.hp * planetScale(state).enemy);
      const id = state.nextId++;
      state.outposts.set(id, { id, x: p.x, y: p.y, hp, maxHp: hp, cooldown: 0, spawnTimer: OUTPOST.patrolTicks, level: SITE_RULES.antenne.level, special: 'antenne' });
    }
  });
  state.sites = sites;
  seedFossils(state);
}

/**
 * Ajoute les fossiles génétiques de la planète s'il n'y en a aucun dans l'état (début de partie, ou sauvegarde d'avant
 * les fossiles). Idempotent : une sauvegarde qui en porte déjà (même captués) n'en reçoit pas de nouveaux.
 */
export function seedFossils(state: GameState): void {
  const sites = state.sites ?? (state.sites = []);
  if (sites.some((q) => q.kind === 'fossile')) return;
  let id = 0;
  for (const q of sites) if (q.id > id) id = q.id;
  for (const f of planetFossils(state.seed, state.planet)) sites.push({ id: ++id, kind: 'fossile', x: f.x, y: f.y, progress: 0, done: false });
}

/** L'antenne a été détruite (appelé par combat.ts) : butin, répit plus long, site accompli. */
export function outpostFell(state: GameState, p: { x: number; y: number }): void {
  gain(state, SITE_RULES.antenne.loot);
  state.calmBonus = SITE_RULES.antenne.calm;
  for (const site of state.sites ?? []) {
    if (site.kind === 'antenne' && site.x === p.x && site.y === p.y) site.done = true;
  }
  state.events.push({ type: 'siteCapture', kind: 'antenne', x: p.x, y: p.y });
}

// ---------------------------------------------------------------- capture
function linked(state: GameState, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const g = state.segments.get(tkey(x + dx, y + dy));
      if (g !== undefined && g.connected) return true;
    }
  }
  return false;
}

function capture(state: GameState, site: Site): void {
  site.done = true;
  site.progress = SITES[site.kind].captureTicks;
  const ev: { type: 'siteCapture'; kind: SiteKind; x: number; y: number; boon?: string } = { type: 'siteCapture', kind: site.kind, x: site.x, y: site.y };
  if (site.kind === 'relique' && site.boon !== undefined) {
    const def = BOONS[site.boon];
    if (def !== undefined) {
      const evo = state.evo;
      if (def.mods) for (const k in def.mods) evo.mods[k as keyof Mods] += def.mods[k as keyof Mods] as number;
      if (def.mods?.organHp) rescaleHp(state);
      if (def.gain) gain(state, def.gain);
      if (!(state.boons ?? []).includes(site.boon)) (state.boons ??= []).push(site.boon);
    }
    ev.boon = site.boon;
  } else if (site.kind === 'couvain') {
    const r = SITE_RULES.couvain;
    for (let i = 0; i < r.rampants; i++) hatch(state, site, 'rampant');
    for (let i = 0; i < r.broyeurs; i++) hatch(state, site, 'broyeur');
    site.timer = r.every;
  } else if (site.kind === 'cocon') {
    spawnCreature(state, 'colosse', site.x + 0.5, site.y + 0.5);
  } else if (site.kind === 'fossile') {
    gain(state, { adn: SITE_RULES.fossile.adn });
  }
  state.events.push(ev);
}

function hatch(state: GameState, site: Site, type: 'rampant' | 'broyeur'): void {
  const c = spawnCreature(state, type, site.x + 0.5 + (rand(state) * 2 - 1) * 1.5, site.y + 0.5 + (rand(state) * 2 - 1) * 1.5);
  c.home = -site.id;
}

function tickSite(state: GameState, site: Site): void {
  if (site.kind === 'antenne') return;
  const def = SITES[site.kind];
  const touch = linked(state, site.x, site.y);
  if (site.done) {
    if (site.kind !== 'couvain' || !touch) return;
    // éclosions suivantes, tant que le réseau touche le couvain
    site.timer = (site.timer ?? SITE_RULES.couvain.every) - TPS;
    if (site.timer > 0) return;
    site.timer = SITE_RULES.couvain.every;
    let alive = 0;
    for (const c of state.creatures.values()) if (c.home === -site.id) alive++;
    for (let n = Math.min(SITE_RULES.couvain.refill, SITE_RULES.couvain.cap - alive); n > 0; n--) hatch(state, site, 'rampant');
    return;
  }
  if (!touch) { site.progress = Math.max(0, site.progress - SITE_RULES.decay); return; }
  if (def.cost?.biomasse !== undefined) {
    // le cocon se nourrit au fil de la capture ; sans réserve, il attend
    if (state.stock.biomasse < SITE_RULES.coconFloor) return;
    state.stock.biomasse -= (def.cost.biomasse * TPS) / def.captureTicks;
  }
  site.progress += TPS * arbreCapture(state); // Arbre-monde : capture accélérée
  if (site.progress >= def.captureTicks) capture(state, site);
}

// ---------------------------------------------------------------- paliers
/** Valeur courante de la statistique lue par un palier. */
export function palierValue(state: GameState, stat: PalierStat): number {
  switch (stat) {
    case 'humansKilled': return state.stats.humansKilled;
    case 'animalsEaten': return state.stats.animalsEaten;
    case 'segmentsGrown': return state.stats.segmentsGrown;
    case 'outpostsDestroyed': return state.stats.outpostsDestroyed;
    case 'sitesCaptured': { let n = 0; for (const s of state.sites ?? []) if (s.done && s.kind !== 'fossile') n++; return n; }
    case 'wavesSurvived': return Math.max(0, state.waves.number - 1);
    case 'stage': return state.evo.stage;
    case 'bastions': return state.reprisal ?? 0;
    case 'absorbed.minerai_fer': return state.stats.absorbed.minerai_fer;
    case 'produced.chitine': return state.stats.produced.chitine;
    case 'produced.neurogel': return state.stats.produced.neurogel;
    case 'absorbed.methane': return state.stats.absorbed.methane;
    case 'absorbed.ichor': return state.stats.absorbed.ichor;
    case 'evolutions': return state.evo.done.length;
    case 'adaptations': return state.adapt?.taken.length ?? 0;
    case 'pulsions': return state.pulsions?.done ?? 0;
  }
}

/** État de chaque palier, dans l'ordre de PALIERS, pour l'interface. */
export function paliersStatus(state: GameState): { id: string; have: number; want: number; done: boolean }[] {
  const got = state.paliers ?? [];
  return PALIERS.map((p) => ({ id: p.id, have: palierValue(state, p.stat), want: p.want, done: got.includes(p.id) }));
}

// ---------------------------------------------------------------- tic
/** Une fois par seconde : captures, éclosions de couvains, paliers. Ne fait rien les 29 autres tics. */
export function tickSites(state: GameState): void {
  if (state.tick % TPS !== 0) return;
  if (state.sites !== undefined) for (const site of state.sites) tickSite(state, site);
  const got = state.paliers ?? (state.paliers = []);
  for (const p of PALIERS) {
    if (p.v === 2 && !MILIEU.paliers2) continue;
    if (got.includes(p.id) || palierValue(state, p.stat) < p.want) continue;
    got.push(p.id);
    gain(state, p.reward);
    state.events.push({ type: 'palier', id: p.id });
  }
}

/**
 * Migration d'une sauvegarde d'avant les paliers, les reliques ou le répit d'antenne.
 *  - paliers : ceux dont le seuil est DÉJÀ atteint sont marqués acquis SANS verser de récompense (le
 *    joueur ne reçoit pas d'un coup un cadeau pour des exploits passés ; seuls les nouveaux paliers paient) ;
 *  - reliques : les bienfaits des sites déjà capturés sont rétablis dans `boons` (leurs effets sont déjà
 *    dans evo.mods, rien n'est appliqué une seconde fois) ;
 *  - antenne détruite : le répit prolongé est rétabli.
 * `had` dit quels champs la sauvegarde portait déjà. Sans effet sur un champ présent.
 */
export function migrateOldSave(state: GameState, had: { paliers: boolean; boons: boolean; calmBonus: boolean }): void {
  if (!had.paliers) {
    const got = state.paliers ?? (state.paliers = []);
    for (const p of PALIERS) if (!got.includes(p.id) && palierValue(state, p.stat) >= p.want) got.push(p.id);
  }
  if (!had.boons) {
    for (const site of state.sites ?? []) {
      if (site.kind === 'relique' && site.done && site.boon !== undefined && !(state.boons ?? []).includes(site.boon)) (state.boons ??= []).push(site.boon);
    }
  }
  if (!had.calmBonus && (state.sites ?? []).some((s) => s.kind === 'antenne' && s.done)) state.calmBonus = SITE_RULES.antenne.calm;
}

/** Sauvegarde d'avant une génération de paliers : les nouveaux déjà atteints sont acquis SANS versement. */
export function migratePaliersV(state: GameState, from: number): void {
  const got = state.paliers ?? (state.paliers = []);
  for (const p of PALIERS) {
    if ((p.v ?? 1) > from && !got.includes(p.id) && palierValue(state, p.stat) >= p.want) got.push(p.id);
  }
  state.paliersV = PALIERS_V;
}
