/**
 * CHEMINS des humains à pied : un champ de distance vers le cerveau.
 *
 * Soldats, incinérateurs, marcheurs et titans ne traversent ni la roche ni l'eau : ils
 * descendent le gradient d'un champ calculé par parcours en largeur depuis le cerveau, sur
 * la grille de terrain de la planète (world.terrainGrid : pure, elle couvre aussi les
 * morceaux non chargés). Les parois osseuses sont des obstacles ; s'il n'existe aucun
 * chemin sans en traverser une, elles deviennent franchissables à un coût énorme : les
 * humains vont alors droit sur la paroi qui ferme le passage, et l'attaquent.
 *
 * Le champ est un cache de module (hors sauvegarde), reconstruit à la demande : au premier
 * besoin, puis à la première requête qui suit un changement de paroi, de taille du cerveau
 * ou de planète. Il ne dépend ainsi que de l'état : une partie rechargée voit le même champ.
 */
import { ORGANS, WAVES } from '../content/content';
import type { GameState, Pt } from './types';
import { Terrain, TPS, tkey } from './types';
import * as world from './world';
import type { TerrainGrid } from './world';

/** coût d'une paroi dans le champ : plus que le plus long des détours. */
const WALL_COST = 6000;
/** distance « infinie » : tuile hors d'atteinte. */
export const FAR = 65535;

interface Field {
  /** ce qui identifie le monde du champ : graine, planète et rayon du cerveau. */
  seed: number; planet: number; br: number;
  /** null : monde factice (tests) ou hors grille, tout est franchissable. */
  grid: TerrainGrid | null;
  /** distance de marche au cerveau par tuile de la grille (FAR si hors d'atteinte). */
  dist: Uint16Array;
  /** 1 si une paroi occupe la tuile. */
  wall: Uint8Array;
  version: number;
  builtAt: number;
  dirty: boolean;
  /** tracé annoncé, mémorisé avec la clé qui l'a produit. */
  routeKey: string; route: Pt[]; routeVersion: number;
}
const fields = new WeakMap<GameState, Field>();
/** file du parcours, réutilisée d'un calcul à l'autre. */
let queue = new Int32Array(0);
let versions = 1;

function gridOf(state: GameState): TerrainGrid | null {
  // (les tests des autres systèmes remplacent world.ts par un faux monde sans grille)
  try {
    return typeof world.terrainGrid === 'function' ? world.terrainGrid(state.seed, state.planet) : null;
  } catch {
    return null;
  }
}

/** Parcours depuis le cerveau, avec les parois à coût WALL_COST (file à seaux). */
function build(state: GameState, grid: TerrainGrid, old: Field | undefined): Field {
  const prevRoute = old !== undefined ? old.route : [], prevVersion = old !== undefined ? old.routeVersion : 0;
  const { r, size, terrain } = grid;
  const n = size * size;
  const dist = old !== undefined && old.dist.length === n ? old.dist : new Uint16Array(n);
  const wall = old !== undefined && old.wall.length === n ? old.wall : new Uint8Array(n);
  dist.fill(FAR);
  wall.fill(0);
  for (const o of state.organs.values()) {
    if (!ORGANS[o.type].blocks) continue;
    if (Math.abs(o.x) <= r && Math.abs(o.y) <= r) wall[(o.y + r) * size + o.x + r] = 1;
  }
  // sources : l'anneau de tuiles qui touche le cerveau
  const b = state.brain, br = (b.r ?? 1) + 1;
  if (queue.length !== n) queue = new Int32Array(n);
  const q = queue;
  let head = 0, tail = 0;
  let later: number[] = []; // parois rencontrées, en attente avec leur coût
  for (let dy = -br; dy <= br; dy++) {
    for (let dx = -br; dx <= br; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== br) continue;
      const x = b.x + dx, y = b.y + dy;
      if (Math.abs(x) > r || Math.abs(y) > r) continue;
      const i = (y + r) * size + x + r;
      if (terrain[i] !== Terrain.Sol) continue;
      if (wall[i] === 1) { dist[i] = WALL_COST; later.push(i); continue; }
      dist[i] = 1;
      q[tail++] = i;
    }
  }
  const limit = FAR - WALL_COST - 2;
  for (;;) {
    // parcours en largeur ordinaire (la file est circulaire : une tuile peut y repasser après une paroi)
    while (head !== tail) {
      const i = q[head]; head = head + 1 === n ? 0 : head + 1;
      const nd = dist[i] + 1;
      if (nd >= limit) continue;
      const x = i % size;
      for (let k = 0; k < 4; k++) {
        let j: number;
        if (k === 0) { if (x === 0) continue; j = i - 1; }
        else if (k === 1) { if (x === size - 1) continue; j = i + 1; }
        else if (k === 2) { if (i < size) continue; j = i - size; }
        else { if (i >= n - size) continue; j = i + size; }
        if (terrain[j] !== Terrain.Sol) continue;
        if (wall[j] === 1) {
          const wd = nd - 1 + WALL_COST;
          if (wd < dist[j]) { dist[j] = wd; later.push(j); }
        } else if (nd < dist[j]) {
          dist[j] = nd;
          q[tail] = j; tail = tail + 1 === n ? 0 : tail + 1;
        }
      }
    }
    // plus rien d'atteignable sans paroi : on repart de la paroi la moins chère
    if (later.length === 0) break;
    let best = FAR;
    for (const i of later) if (dist[i] < best) best = dist[i];
    if (best >= limit) break;
    const rest: number[] = [];
    for (const i of later) {
      if (dist[i] === best) { q[tail] = i; tail = tail + 1 === n ? 0 : tail + 1; }
      else if (dist[i] > best) rest.push(i);
    }
    later = rest;
  }
  return {
    seed: state.seed, planet: state.planet, br: state.brain.r ?? 1, grid, dist, wall,
    version: versions++, builtAt: state.tick, dirty: false,
    routeKey: '', route: prevRoute, routeVersion: prevVersion,
  };
}

/** Champ à jour (reconstruit au besoin, pas plus d'une fois toutes les REBUILD_TICKS). */
function fieldOf(state: GameState): Field {
  let f = fields.get(state);
  // un autre monde (essaimage, partie rechargée en place) ou un cerveau d'une autre taille : tout de suite
  const stale = f === undefined || f.seed !== state.seed || f.planet !== state.planet || f.br !== (state.brain.r ?? 1);
  // (dès qu'une paroi a changé : le champ ne dépend que de l'état, jamais du moment où l'interface l'interroge)
  if (stale || (f as Field).dirty) {
    const grid = gridOf(state);
    f = grid !== null
      ? build(state, grid, stale ? undefined : f)
      : { seed: state.seed, planet: state.planet, br: state.brain.r ?? 1, grid: null, dist: new Uint16Array(0), wall: new Uint8Array(0), version: versions++, builtAt: state.tick, dirty: false, routeKey: '', route: [], routeVersion: 0 };
    fields.set(state, f);
  }
  return f as Field;
}

/** À appeler quand une paroi est posée ou détruite, ou quand le cerveau grandit : le champ sera refait. */
export function invalidatePath(state: GameState): void {
  const f = fields.get(state);
  if (f !== undefined) f.dirty = true;
}

/** Oublie le champ de cette partie (essaimage : l'état est réinitialisé en place). */
export function forgetPath(state: GameState): void {
  fields.delete(state);
}

/** Reconstruit le champ tout de suite (tests, mesures). */
export function rebuildPath(state: GameState): void {
  fields.delete(state);
  fieldOf(state);
}

/** Vrai si un humain à pied peut se tenir sur la tuile : du Sol, sans paroi. Hors de la grille : oui. */
export function walkable(state: GameState, x: number, y: number): boolean {
  const f = fieldOf(state);
  const g = f.grid;
  x = Math.floor(x); y = Math.floor(y);
  if (g !== null && Math.abs(x) <= g.r && Math.abs(y) <= g.r && g.terrain[(y + g.r) * g.size + x + g.r] !== Terrain.Sol) return false;
  const oid = state.organAt.get(tkey(x, y));
  if (oid === undefined) return true;
  const o = state.organs.get(oid);
  return !(o !== undefined && ORGANS[o.type].blocks);
}

/** Vrai si le terrain de la tuile porte un humain à pied (sans regarder les parois). */
export function solid(state: GameState, x: number, y: number): boolean {
  const g = fieldOf(state).grid;
  x = Math.floor(x); y = Math.floor(y);
  return g === null || Math.abs(x) > g.r || Math.abs(y) > g.r || g.terrain[(y + g.r) * g.size + x + g.r] === Terrain.Sol;
}

/** Distance de marche de la tuile au cerveau (tuiles), FAR si elle est hors d'atteinte ou hors de la grille. */
export function walkDistance(state: GameState, x: number, y: number): number {
  const f = fieldOf(state);
  const g = f.grid;
  x = Math.floor(x); y = Math.floor(y);
  if (g === null || Math.abs(x) > g.r || Math.abs(y) > g.r) return FAR;
  const d = f.dist[(y + g.r) * g.size + x + g.r];
  // (le coût des parois à percer n'est pas de la distance)
  return d === FAR ? FAR : d % WALL_COST;
}

/** Vrai si, depuis la tuile, le cerveau est joignable à pied sans abattre de paroi. */
export function pathOpen(state: GameState, x: number, y: number): boolean {
  const f = fieldOf(state);
  const g = f.grid;
  x = Math.floor(x); y = Math.floor(y);
  if (g === null || Math.abs(x) > g.r || Math.abs(y) > g.r) return false;
  return f.dist[(y + g.r) * g.size + x + g.r] < WALL_COST;
}

// résultat de nextStep, écrit ici pour éviter des allocations
export let stepX = 0, stepY = 0;
const N8 = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1];

/**
 * Prochaine tuile à viser pour un humain à pied en (x,y) qui marche vers le cerveau : le
 * voisin le plus proche du cerveau selon le champ (stepX, stepY = son centre). Renvoie faux
 * s'il n'y a pas de champ ici (hors grille, monde factice, tuile hors d'atteinte) : l'humain
 * va alors tout droit.
 */
export function nextStep(state: GameState, x: number, y: number): boolean {
  const f = fieldOf(state);
  const g = f.grid;
  if (g === null) return false;
  const tx = Math.floor(x), ty = Math.floor(y);
  const r = g.r, size = g.size;
  if (Math.abs(tx) >= r || Math.abs(ty) >= r) return false;
  const i = (ty + r) * size + tx + r;
  const dist = f.dist;
  // (sur une tuile hors d'atteinte, par exemple poussé dans l'eau, on rejoint la tuile atteignable voisine)
  let best = dist[i];
  const wall = f.wall;
  let bi = -1;
  for (let k = 0; k < 16; k += 2) {
    const dx = N8[k], dy = N8[k + 1];
    const j = i + dy * size + dx;
    const dj = dist[j];
    if (dj >= best) continue;
    // pas de coin coupé : en diagonale, les deux tuiles de côté doivent être praticables
    if (k >= 8 && (dist[i + dx] === FAR || dist[i + dy * size] === FAR || wall[i + dx] === 1 || wall[i + dy * size] === 1)) continue;
    best = dj; bi = j;
  }
  if (bi < 0) return false;
  stepX = (bi % size) - r + 0.5;
  stepY = Math.floor(bi / size) - r + 0.5;
  return true;
}

/**
 * Tuile praticable et reliée au cerveau la plus proche de (x,y), pour faire apparaître un
 * humain à pied (stepX, stepY = son centre). Renvoie faux si (x,y) convient déjà ou s'il
 * n'y a pas de champ ici.
 */
export function nearestFooting(state: GameState, x: number, y: number): boolean {
  const f = fieldOf(state);
  const g = f.grid;
  if (g === null) return false;
  const tx = Math.floor(x), ty = Math.floor(y);
  const r = g.r, size = g.size;
  if (Math.abs(tx) > r || Math.abs(ty) > r) return false;
  if (f.dist[(ty + r) * size + tx + r] !== FAR) return false;
  for (let ring = 1; ring <= 40; ring++) {
    let bd = Infinity, found = false;
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const nx = tx + dx, ny = ty + dy;
        if (Math.abs(nx) > r || Math.abs(ny) > r) continue;
        const dj = f.dist[(ny + r) * size + nx + r];
        if (dj === FAR || dj >= WALL_COST) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; stepX = nx + 0.5; stepY = ny + 0.5; found = true; }
      }
    }
    if (found) return true;
  }
  return false;
}

/** Point de départ de l'assaut annoncé : le bastion source, sinon un point dans la direction annoncée. */
function assaultStart(state: GameState): Pt | null {
  const w = state.waves;
  const src = w.src ? state.outposts.get(w.src) : undefined;
  if (src) return { x: src.x, y: src.y };
  if (w.src) return null;
  const g = fieldOf(state).grid;
  let reach = (state.brain.r ?? 1) + 1;
  const ux = Math.cos(w.dir), uy = Math.sin(w.dir);
  for (const s of state.segments.values()) {
    if (!s.connected) continue;
    const p = (s.x - state.brain.x) * ux + (s.y - state.brain.y) * uy;
    if (p > reach) reach = p;
  }
  const d = Math.min(reach + WAVES.spawnMargin, g !== null ? g.r - 4 : 1e9);
  return { x: Math.round(state.brain.x + ux * d), y: Math.round(state.brain.y + uy * d) };
}

/**
 * Tracé que suivra un fantassin de l'assaut annoncé, de sa source (ou de la direction
 * annoncée) jusqu'au cerveau : une polyligne échantillonnée environ toutes les 3 tuiles.
 * Vide s'il n'y a pas de source ou pas de chemin.
 */
export function assaultRoute(state: GameState): Pt[] {
  const f = fieldOf(state);
  const start = assaultStart(state);
  const key = start === null ? 'x' : `${f.version}:${start.x},${start.y}`;
  if (f.routeKey === key) return f.route;
  const route: Pt[] = [];
  if (start !== null && f.grid !== null) {
    let x = start.x + 0.5, y = start.y + 0.5;
    if (nearestFooting(state, x, y)) { x = stepX; y = stepY; }
    route.push({ x, y });
    let n = 0;
    while (nextStep(state, x, y) && n < 4000) {
      x = stepX; y = stepY;
      if (++n % 3 === 0) route.push({ x, y });
    }
    if (n === 0) route.length = 0;
    else {
      if (n % 3 !== 0) route.push({ x, y });
      route.push({ x: state.brain.x + 0.5, y: state.brain.y + 0.5 });
    }
  }
  f.routeKey = key;
  // champ refait mais tracé identique (paroi posée ailleurs, par exemple) : même version, même tableau
  if (sameRoute(route, f.route)) return f.route;
  f.route = route;
  f.routeVersion = versions++;
  return route;
}

function sameRoute(a: Pt[], b: Pt[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i].x !== b[i].x || a[i].y !== b[i].y) return false;
  return true;
}

/** Change quand le tracé de assaultRoute change : l'interface ne le redessine que dans ce cas. */
export function routeVersion(state: GameState): number {
  assaultRoute(state);
  return fieldOf(state).routeVersion;
}

/**
 * Durée de marche estimée (secondes) de la source de l'assaut annoncé jusqu'au cerveau, pour
 * une unité de cette vitesse (tuiles par seconde) ; `flying` : en ligne droite. 0 si inconnu.
 */
export function marchSeconds(state: GameState, speed: number, flying: boolean): number {
  const start = assaultStart(state);
  if (start === null || speed <= 0) return 0;
  const straight = Math.hypot(start.x - state.brain.x, start.y - state.brain.y);
  if (flying) return straight / speed;
  let d = walkDistance(state, start.x, start.y);
  if (d === FAR) {
    if (nearestFooting(state, start.x + 0.5, start.y + 0.5)) d = walkDistance(state, stepX, stepY);
  }
  return (d === FAR ? straight : d) / speed;
}
