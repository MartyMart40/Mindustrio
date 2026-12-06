/**
 * CONVOI DE RAVITAILLEMENT : événement humain occasionnel, en répit seulement.
 *
 * Toutes les 6 à 9 minutes à partir du stade 2, un convoi (camions blindés et escorte) est annoncé 20 s à
 * l'avance : il traverse la carte entre deux sites (bastion ou forteresse) ou d'un bord de la carte vers un
 * site, sur un tracé visible (state.convoi.cur.route). Il ne cherche pas le combat : l'escorte riposte
 * seulement. Arrivé, il renforce modérément le site visé. Chaque camion détruit verse son butin ; un convoi
 * entièrement détruit verse un bonus (haut fait Pillard).
 *
 * Tout est déterministe : le hasard vient de rng.ts (jamais appelé hors d'une annonce ou d'un départ), le
 * butin de neurogel d'un hash. L'état (minuterie, convoi, tracé) est sauvegardé dans state.convoi, et les
 * membres sont des humains ordinaires marqués `conv` : une sauvegarde en plein convoi se recharge à l'identique.
 * La marche de chaque membre est dans combat.ts (convoyTick), qui appelle ici l'arrivée et la mort.
 */
import { CONVOI } from '../content/content';
import { spawnHuman } from './combat';
import { solid } from './path';
import { garrisonMax } from './scale';
import { gain } from './stock';
import { hash2, rand } from './rng';
import type { Cost, GameState, Human, Outpost, Pt } from './types';
import { Terrain, TPS } from './types';
import * as world from './world';
import type { TerrainGrid } from './world';

/** Sites debout d'où peut partir ou où peut arriver un convoi (bastions et forteresse), triés par id. */
function sites(state: GameState): Outpost[] {
  const out: Outpost[] = [];
  for (const o of state.outposts.values()) if (o.hp > 0 && (o.kind === 'bastion' || o.kind === 'forteresse')) out.push(o);
  return out.sort((a, b) => a.id - b.id);
}

/** Grille de terrain de la planète, ou null (monde factice des tests). */
function gridOf(state: GameState): TerrainGrid | null {
  try {
    return typeof world.terrainGrid === 'function' ? world.terrainGrid(state.seed, state.planet) : null;
  } catch {
    return null;
  }
}

const N8 = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1];
/** file du parcours, réutilisée d'un calcul à l'autre. */
let queue = new Int32Array(0);

/** Écart tiré entre deux convois (tics). */
function gap(state: GameState): number {
  return Math.round(CONVOI.gapMin + rand(state) * (CONVOI.gapMax - CONVOI.gapMin));
}

/** Nom court du côté de la carte où passe le milieu du tracé, vu du cerveau (« nord », « sud-est »... ou « centre »). */
export function sideOf(state: GameState, route: readonly Pt[]): string {
  const m = route[Math.floor(route.length / 2)];
  const dx = m.x - state.brain.x, dy = m.y - state.brain.y;
  if (Math.hypot(dx, dy) < 30) return 'centre';
  const i = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  return ['est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest', 'nord', 'nord-est'][i];
}

/**
 * Parcours en largeur depuis une tuile de destination : tableau des parents (-1 : la destination, -2 : hors d'atteinte).
 * Il ne dépend que du terrain et de la destination (les parois du joueur sont ignorées) : la dernière demi-douzaine
 * de destinations est mémorisée, un convoi sans route convenable ne refait plus le parcours à chaque tentative.
 */
const PAR_MEMO_MAX = 8;
let parMemo: { terrain: unknown; entries: Map<number, Int32Array> } | null = null;
function parentsFrom(terrain: ArrayLike<number>, size: number, r: number, di: number): Int32Array {
  if (parMemo === null || parMemo.terrain !== terrain) parMemo = { terrain, entries: new Map() };
  const hit = parMemo.entries.get(di);
  if (hit !== undefined) return hit;
  const n = size * size;
  const idx = (x: number, y: number): number => (y + r) * size + x + r;
  const par = new Int32Array(n).fill(-2);
  if (queue.length !== n) queue = new Int32Array(n);
  const q = queue;
  let head = 0, tail = 0;
  q[tail++] = di; par[di] = -1;
  while (head < tail) {
    const i = q[head++];
    const x = (i % size) - r, y = Math.floor(i / size) - r;
    for (let k = 0; k < 16; k += 2) {
      const dx = N8[k], dy = N8[k + 1];
      const nx = x + dx, ny = y + dy;
      if (nx < -r || nx > r || ny < -r || ny > r) continue;
      const j = idx(nx, ny);
      if (par[j] !== -2 || terrain[j] !== Terrain.Sol) continue;
      if (dx !== 0 && dy !== 0 && (terrain[idx(x + dx, y)] !== Terrain.Sol || terrain[idx(x, y + dy)] !== Terrain.Sol)) continue;
      par[j] = i;
      q[tail++] = j;
    }
  }
  if (parMemo.entries.size >= PAR_MEMO_MAX) parMemo.entries.clear();
  parMemo.entries.set(di, par);
  return par;
}

interface Plan { route: Pt[]; tiles: number; from: number }

/**
 * Trace la route du convoi vers le site `dest` : parcours en largeur (8 voisins, sans couper les coins) sur le
 * terrain de Sol, depuis la destination ; le départ est un autre site (`from`) ou, si `edge` est un angle, la tuile
 * atteignable du bord de la carte la plus proche de cet angle. Les parois du joueur sont ignorées. null si rien de
 * convenable (pas de grille, départ isolé, trajet trop court).
 */
function plan(state: GameState, dest: Outpost, from: Outpost | null, edge: number): Plan | null {
  const g = gridOf(state);
  if (g === null) return null;
  const { r, size, terrain } = g;
  const n = size * size;
  const idx = (x: number, y: number): number => (y + r) * size + x + r;
  const di = idx(dest.x, dest.y);
  if (di < 0 || di >= n || terrain[di] !== Terrain.Sol) return null;
  const par = parentsFrom(terrain, size, r, di);
  let start = -1;
  if (from !== null) {
    const si = idx(from.x, from.y);
    if (si >= 0 && si < n && par[si] !== -2) start = si;
  } else {
    // bord de la carte : le point atteignable du pourtour, à 6 tuiles du bord, le plus proche de l'angle tiré
    const e = r - 6;
    let best = Infinity;
    for (let t = -e; t <= e; t++) {
      for (let s = 0; s < 4; s++) {
        const x = s < 2 ? (s === 0 ? -e : e) : t, y = s < 2 ? t : (s === 2 ? -e : e);
        const i = idx(x, y);
        if (par[i] === -2) continue;
        let d = Math.abs(Math.atan2(y, x) - edge);
        if (d > Math.PI) d = 2 * Math.PI - d;
        if (d < best) { best = d; start = i; }
      }
    }
  }
  if (start < 0) return null;
  const route: Pt[] = [];
  let tiles = 0, i = start;
  while (i !== -1 && tiles < 2000) {
    if (tiles % 3 === 0) route.push({ x: (i % size) - r + 0.5, y: Math.floor(i / size) - r + 0.5 });
    i = par[i];
    tiles++;
  }
  if (tiles >= 2000 || tiles < 40) return null;
  route.push({ x: dest.x + 0.5, y: dest.y + 0.5 });
  return { route, tiles, from: from !== null ? from.id : 0 };
}

/** Tics de route estimés. */
export function routeTicks(route: readonly Pt[]): number {
  let d = 0;
  for (let i = 1; i < route.length; i++) d += Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
  return Math.round((d / CONVOI.speed) * TPS);
}

/** Annonce un convoi si une route convient et si le répit est assez long pour qu'il l'ait finie avant l'assaut. */
function announce(state: GameState): boolean {
  const c = state.convoi;
  if (c === undefined) return false;
  const list = sites(state);
  if (list.length === 0) return false;
  const bastions = list.filter((o) => o.kind === 'bastion');
  for (let tries = 0; tries < 2; tries++) {
    const pool = bastions.length > 0 ? bastions : list;
    const dest = pool[Math.floor(rand(state) * pool.length)];
    const others = list.filter((o) => o.id !== dest.id);
    const edgeMode = others.length === 0 || rand(state) < 0.5;
    const from = edgeMode ? null : others[Math.floor(rand(state) * others.length)];
    const angle = (rand(state) * 2 - 1) * Math.PI;
    const p = plan(state, dest, from, angle);
    if (p === null) continue;
    const travel = routeTicks(p.route);
    if (CONVOI.announce + travel + CONVOI.margin > state.waves.timer) continue;
    const trucks = CONVOI.trucks.min + Math.floor(rand(state) * (CONVOI.trucks.max - CONVOI.trucks.min + 1));
    const escort = CONVOI.escort.min + Math.floor(rand(state) * (CONVOI.escort.max - CONVOI.escort.min + 1));
    c.count++;
    c.cur = {
      id: c.count, phase: 'annonce', departAt: state.tick + CONVOI.announce, route: p.route, to: dest.id, from: p.from,
      trucks, escort, side: sideOf(state, p.route), killed: 0, arrived: 0, loot: {},
    };
    state.events.push({ type: 'convoiAnnonce', x: p.route[0].x, y: p.route[0].y, side: c.cur.side, trucks });
    return true;
  }
  return false;
}

/** Fait partir le convoi annoncé : camions puis escorte au départ de la route. */
function depart(state: GameState): void {
  const cur = (state.convoi as NonNullable<typeof state.convoi>).cur;
  if (cur === undefined) return;
  const start = cur.route[0];
  const life = Math.round(routeTicks(cur.route) * CONVOI.lifeMult) + 30 * TPS;
  const n = cur.trucks + cur.escort;
  for (let i = 0; i < n; i++) {
    const h = spawnHuman(state, i < cur.trucks ? 'camion' : 'soldat', start.x, start.y);
    // le départ est exact : le tracé a été calculé sur le terrain, pas sur le champ de chemin du cerveau
    // (un léger écart pour ne pas empiler les membres, mais toujours sur du Sol)
    h.x = start.x; h.y = start.y;
    for (let k = 0; k < 6; k++) {
      const x = start.x + (rand(state) - 0.5) * 2.4, y = start.y + (rand(state) - 0.5) * 2.4;
      if (solid(state, x, y)) { h.x = x; h.y = y; break; }
    }
    h.conv = cur.id;
    h.wp = 1;
    h.ttl = life;
  }
  cur.phase = 'route';
  state.events.push({ type: 'convoiDepart', x: start.x, y: start.y });
}

/** Termine le convoi : bilan, bonus s'il est entièrement détruit, prochaine minuterie. */
function finish(state: GameState): void {
  const c = state.convoi as NonNullable<typeof state.convoi>;
  const cur = c.cur;
  if (cur === undefined) return;
  const destroyed = cur.killed >= cur.trucks;
  const bonus: Cost = {};
  if (destroyed) {
    gain(state, CONVOI.bonus);
    for (const k in CONVOI.bonus) (bonus as Record<string, number>)[k] = (CONVOI.bonus as Record<string, number>)[k];
    c.pillages++;
  }
  state.events.push({ type: 'convoiFin', detruit: destroyed, camions: cur.arrived, tues: cur.killed, butin: cur.loot, bonus });
  c.cur = undefined;
  c.next = state.tick + gap(state);
}

/** Appelé à chaque tic, après les assauts. */
export function tickConvoi(state: GameState): void {
  if (state.evo.stage < CONVOI.fromStage) return;
  let c = state.convoi;
  if (c === undefined) c = state.convoi = { next: -1, count: 0, pillages: 0 }; // ancienne sauvegarde
  if (c.next < 0) c.next = state.tick + gap(state); // la minuterie se tire une fois, au stade 2
  const cur = c.cur;
  if (cur === undefined) {
    if (state.tick < c.next || state.tick % TPS !== 0) return;
    const w = state.waves;
    // jamais pendant un assaut, ni avec un incident surprise en préparation, ni dans une foule
    if (w.phase !== 'calme' || (w.incident !== undefined && !w.incident.done) || state.humans.size > CONVOI.maxHumans || state.meteores?.cur !== undefined) return;
    if (!announce(state)) c.next = state.tick + 20 * TPS; // pas de route ou pas assez de répit : on réessaie bientôt
    return;
  }
  if (cur.phase === 'annonce') {
    if (state.waves.phase === 'assaut') { c.cur = undefined; c.next = state.tick + gap(state); return; } // (ne devrait pas arriver : l'annonce garde une marge)
    if (state.tick >= cur.departAt) depart(state);
    return;
  }
  // en route : il se termine quand plus aucun membre n'est en vie (arrivés, détruits ou repliés)
  if (state.tick % TPS !== 0) return;
  for (const h of state.humans.values()) if (h.conv === cur.id && h.hp > 0) return;
  finish(state);
}

/** Position du camion en route le plus proche de (x,y) à moins de `range` tuiles, ou null. Sert au ralliement des créatures. */
export function nearestTruck(state: GameState, x: number, y: number, range: number): Human | null {
  const cur = state.convoi?.cur;
  if (cur === undefined || cur.phase !== 'route') return null;
  let best: Human | null = null, bd = range * range;
  for (const h of state.humans.values()) {
    if (h.conv !== cur.id || h.type !== 'camion' || h.hp <= 0) continue;
    const d = (h.x - x) * (h.x - x) + (h.y - y) * (h.y - y);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}

/** Un membre a atteint la destination : il disparaît ; un camion renforce le site visé (modérément, et pas sans fin). */
export function convoyArrived(state: GameState, h: Human): void {
  state.humans.delete(h.id);
  const cur = state.convoi?.cur;
  if (cur === undefined || h.type !== 'camion') return;
  cur.arrived++;
  const site = state.outposts.get(cur.to);
  const R = CONVOI.renfort;
  let boosted = false;
  if (site !== undefined && site.hp > 0 && (site.renfort ?? 0) < R.max) {
    site.renfort = (site.renfort ?? 0) + 1;
    const add = Math.round(site.maxHp * R.maxHp);
    site.maxHp += add;
    site.hp = Math.min(site.maxHp, site.hp + add + Math.round(site.maxHp * R.heal));
    if (site.kind === 'bastion' || site.kind === 'forteresse') {
      const max = garrisonMax(state, site.kind);
      site.reserve = Math.min(max, (site.reserve ?? max) + R.reserve);
    }
    boosted = true;
  }
  state.events.push({ type: 'convoiArrive', x: h.x, y: h.y, camions: cur.arrived, renfort: boosted });
}

/** Un membre vient de mourir (appelé par le nettoyage du combat, avant sa disparition). Un camion verse son butin. */
export function convoyDied(state: GameState, h: Human): void {
  const cur = state.convoi?.cur;
  if (cur === undefined || h.conv !== cur.id || h.type !== 'camion') return;
  cur.killed++;
  const loot: Cost = { ...CONVOI.loot };
  if (hash2(state.seed ^ (cur.id * 977), h.id, 7) < CONVOI.neurogel.chance) loot.neurogel = CONVOI.neurogel.n;
  gain(state, loot);
  for (const k in loot) (cur.loot as Record<string, number>)[k] = ((cur.loot as Record<string, number>)[k] ?? 0) + (loot as Record<string, number>)[k];
  state.events.push({ type: 'convoiCamion', x: h.x, y: h.y, loot });
}
