/**
 * MONDE : génération des morceaux, terrain, nœuds de ressources, faune, avant-postes.
 *
 * La génération est une fonction pure de (graine, coordonnées) : le terrain vient de
 * bruits de valeur lissés, les amas d'une grille grossière de cellules hachées, et les
 * garanties de départ (bosquets, fer, or...) d'une courte liste calculée par graine.
 * Rien ne dépend de l'ordre dans lequel les morceaux sont générés.
 */
import { ANIMALS, BIOMES, CONQUEST, CRISTAL, NODE_MIN_DIST, OUTPOST, TOXIQUE, VOLCAN, biomeOf } from '../content/content';
import type { Biome } from '../content/content';
import { biomeRules, planetRichness, rawTargets, traitOf } from './scale';
import type { PlanetTarget } from './scale';
import { hash2, rand } from './rng';
import { deliver } from './stock';
import { tapisVersion } from './tapisVersion';
import type { Animal, AnimalId, Chunk, GameState } from './types';
import { CHUNK, NodeKind, TPS, Terrain, ckey, tkey } from './types';

// ------------------------------------------------------------ réglages
/** Rayon autour de l'origine toujours en Sol et sans nœud. */
const SAFE_R2 = 8 * 8;
/** Côté d'une cellule de la grille grossière des amas (CHUNK = 2 cellules). */
const CELL = 16;
/** Un amas ne s'étend jamais à plus de SPREAD tuiles de son centre (par axe). */
const SPREAD = 3;
const MAX_AMOUNT = 60000;
const TWO_PI = Math.PI * 2;

const REPOP_TICKS = 25 * TPS;
/** intervalle de repousse de la forêt hors tapis. */
const REGROW_TICKS = 4 * TPS;
/** multiplicateur d'essais de repousse dans un morceau dont la forêt est épuisée. */
const REGROW_DEPLETED = 6;
const REPOP_PER_CHUNK = 1.5;
const REPOP_TAPIS_DIST = 14;

// ------------------------------------------------------------ hachage
function mix(seed: number, n: number): number {
  let h = (seed + Math.imul(n, 0x9e3779b9)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}
/** Hachage entier 32 bits de coordonnées (pour amorcer un générateur local). */
const ihash = (seed: number, x: number, y: number): number => (hash2(seed, x, y) * 4294967296) | 0;

/** Générateur local (mulberry32) : même suite que rng.ts mais sans état de partie. */
function localRng(s: number): () => number {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bruit de valeur lissé (interpolation bilinéaire adoucie d'un treillis haché). */
function vnoise(seed: number, x: number, y: number, scale: number): number {
  const fx = x / scale, fy = y / scale;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  let u = fx - ix, v = fy - iy;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = hash2(seed, ix, iy), b = hash2(seed, ix + 1, iy);
  const c = hash2(seed, ix, iy + 1), d = hash2(seed, ix + 1, iy + 1);
  const top = a + (b - a) * u;
  return top + (c + (d - c) * u - top) * v;
}

/** Terrain « naturel » d'une tuile, avant qu'un nœud ne force éventuellement du Sol. */
/**
 * Biome et richesse de la planète en cours de génération. Posés au début de generateChunk
 * (qui reste une fonction pure de ses arguments) pour ne pas les passer à chaque fonction.
 */
let BIO: Biome = BIOMES[0];
let RICH = 1;

function baseTerrain(seed: number, x: number, y: number): Terrain {
  const d2 = x * x + y * y;
  if (d2 <= SAFE_R2) return Terrain.Sol;
  // près du point de chute, le relief s'adoucit pour ne pas enfermer le joueur
  const guard = d2 < 576 ? ((24 - Math.sqrt(d2)) / 24) * 0.25 : 0;
  const rock = 0.65 * vnoise(mix(seed, 1), x, y, 11) + 0.35 * vnoise(mix(seed, 2), x, y, 5);
  if (rock > 0.69 + guard + BIO.rock) return Terrain.Roche;
  if (BIO.regles?.lave === true && d2 >= 400 && laveChamp(seed, x, y) > 0.7 + guard) return Terrain.Lave; // volcan seulement
  const water = 0.8 * vnoise(mix(seed, 3), x, y, 18) + 0.2 * vnoise(mix(seed, 4), x, y, 7);
  if (water > 0.73 + guard + BIO.water) return Terrain.Eau;
  return Terrain.Sol;
}

/**
 * Coulées de lave du volcan : un bruit étiré le long d'une direction propre à la graine (des rubans sinueux plutôt que des
 * lacs ronds), tordu par un second bruit. Au-dessus de 0,7 : de la lave. PUR, ne sert que sur un biome à lave.
 */
function laveChamp(seed: number, x: number, y: number): number {
  const a = hash2(seed, 17, 29) * TWO_PI;
  const c = Math.cos(a), s = Math.sin(a);
  const u = x * c + y * s, v = -x * s + y * c;
  const tord = 4 * vnoise(mix(seed, 83), x, y, 12);
  return 0.72 * vnoise(mix(seed, 81), (u + tord) * 0.45, v * 1.5, 11) + 0.28 * vnoise(mix(seed, 82), u * 0.8, v * 1.2, 4);
}

/**
 * Champ d'obsidienne du volcan : vrai sur une tuile (de sol) couverte de verre noir, où poussent des gisements de fer et d'or
 * (voir generateChunk). PUR (graine + planète), faux partout hors volcan et près du point de chute.
 */
export function obsidienneAt(seed: number, planet: number, x: number, y: number): boolean {
  if (biomeOf(planet).regles?.lave !== true) return false;
  if (x * x + y * y < 576) return false;
  return 0.7 * vnoise(mix(seed, 91), x, y, 9) + 0.3 * vnoise(mix(seed, 92), x, y, 4) > 0.64;
}

/** Une fumerolle (geyser de vapeur) : tuile, période (tics) et décalage de sa phase (voir etatFumerolle dans volcan.ts). */
export interface Fumerolle { x: number; y: number; periode: number; decalage: number }
const SANS_FUMEROLLE: Fumerolle[] = [];
const fumerollesMemo = new Map<string, Fumerolle[]>();

/**
 * Fumerolles d'un morceau : une cellule de VOLCAN.fumerolle.cellule tuiles en porte une avec la probabilité proba, sur du sol
 * naturel (ni lave ni roche), jamais près du point de chute. PUR (graine + planète + morceau), mémorisé.
 */
export function fumerollesDuMorceau(seed: number, planet: number, cx: number, cy: number): readonly Fumerolle[] {
  if (biomeOf(planet).regles?.lave !== true) return SANS_FUMEROLLE;
  const key = seed + ':' + planet + ':' + cx + ',' + cy;
  const memo = fumerollesMemo.get(key);
  if (memo !== undefined) return memo;
  const F = VOLCAN.fumerolle, C = F.cellule, n = CHUNK / C;
  const out: Fumerolle[] = [];
  const saved = BIO;
  BIO = biomeOf(planet);
  for (let gy = cy * n; gy < cy * n + n; gy++) {
    for (let gx = cx * n; gx < cx * n + n; gx++) {
      if (hash2(mix(seed, 95), gx, gy) >= F.proba) continue;
      const x = gx * C + 3 + Math.floor(hash2(mix(seed, 96), gx, gy) * (C - 6));
      const y = gy * C + 3 + Math.floor(hash2(mix(seed, 97), gx, gy) * (C - 6));
      if (x * x + y * y < F.distMin * F.distMin) continue;
      if (baseTerrain(seed, x, y) !== Terrain.Sol) continue;
      const periode = F.periode[0] + Math.floor(hash2(mix(seed, 98), gx, gy) * (F.periode[1] - F.periode[0]));
      out.push({ x, y, periode, decalage: Math.floor(hash2(mix(seed, 99), gx, gy) * periode) });
    }
  }
  BIO = saved;
  if (fumerollesMemo.size > 600) fumerollesMemo.clear();
  fumerollesMemo.set(key, out);
  return out;
}

/**
 * Plaque de glace de la banquise : vrai sur une tuile (de sol) couverte de glace. PUR (graine + planète),
 * faux partout hors banquise et près du point de chute. Les humains y glissent (voir combat.ts), le rendu la peint.
 */
export function glaceAt(seed: number, planet: number, x: number, y: number): boolean {
  if (biomeOf(planet).regles?.glace !== true) return false;
  if (x * x + y * y < 576) return false;
  return 0.7 * vnoise(mix(seed, 71), x, y, 10) + 0.3 * vnoise(mix(seed, 72), x, y, 4) > 0.585;
}

/**
 * Vase du marais toxique : vrai sur une tuile (de sol) couverte de vase, où les humains à pied et les créatures au sol
 * s'enlisent (voir combat.ts). PUR (graine + planète), faux partout hors marais toxique et près du point de chute.
 */
export function vaseAt(seed: number, planet: number, x: number, y: number): boolean {
  if (biomeOf(planet).regles?.vase !== true) return false;
  if (x * x + y * y < 576) return false;
  return 0.7 * vnoise(mix(seed, 111), x, y, 9) + 0.3 * vnoise(mix(seed, 112), x, y, 4) > 0.575;
}

/**
 * Épaisseur du brouillard bas en (x, y), de 0 (clair) à 1 (le plus épais) : un champ lisse et fixe propre à la graine,
 * plus dense sur la vase. PUR, 0 hors marais toxique. Le rendu peint les mêmes nappes.
 */
export function brumeAt(seed: number, planet: number, x: number, y: number): number {
  if (biomeOf(planet).regles?.brouillard !== true) return 0;
  const E = TOXIQUE.brume.echelle;
  const n = 0.65 * vnoise(mix(seed, 121), x, y, E) + 0.35 * vnoise(mix(seed, 122), x, y, E / 2.5);
  const k = (n - 0.42) / 0.3;
  return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
}

/** Une bulle de gaz : tuile, période (tics) et décalage de sa phase (voir etatBulle dans toxique.ts). */
export interface BulleGaz { x: number; y: number; periode: number; decalage: number }
const SANS_BULLE: BulleGaz[] = [];
const bullesMemo = new Map<string, BulleGaz[]>();

/**
 * Bulles de gaz d'un morceau : une cellule de TOXIQUE.gaz.cellule tuiles en porte une avec la probabilité proba, sur de la vase
 * de sol naturel (ni eau ni roche), jamais près du point de chute. PUR (graine + planète + morceau), mémorisé.
 */
export function bullesDuMorceau(seed: number, planet: number, cx: number, cy: number): readonly BulleGaz[] {
  if (biomeOf(planet).regles?.vase !== true) return SANS_BULLE;
  const key = seed + ':' + planet + ':' + cx + ',' + cy;
  const memo = bullesMemo.get(key);
  if (memo !== undefined) return memo;
  const G = TOXIQUE.gaz, C = G.cellule, n = CHUNK / C;
  const out: BulleGaz[] = [];
  const saved = BIO;
  BIO = biomeOf(planet);
  for (let gy = cy * n; gy < cy * n + n; gy++) {
    for (let gx = cx * n; gx < cx * n + n; gx++) {
      if (hash2(mix(seed, 125), gx, gy) >= G.proba) continue;
      const x = gx * C + 3 + Math.floor(hash2(mix(seed, 126), gx, gy) * (C - 6));
      const y = gy * C + 3 + Math.floor(hash2(mix(seed, 127), gx, gy) * (C - 6));
      if (x * x + y * y < G.distMin * G.distMin) continue;
      if (baseTerrain(seed, x, y) !== Terrain.Sol || !vaseAt(seed, planet, x, y)) continue;
      const periode = G.periode[0] + Math.floor(hash2(mix(seed, 128), gx, gy) * (G.periode[1] - G.periode[0]));
      out.push({ x, y, periode, decalage: Math.floor(hash2(mix(seed, 129), gx, gy) * periode) });
    }
  }
  BIO = saved;
  if (bullesMemo.size > 600) bullesMemo.clear();
  bullesMemo.set(key, out);
  return out;
}

/** Une grappe de cristaux : tuile, période (tics), décalage de sa phase (voir etatGrappe dans cristal.ts) et graine de sa forme. */
export interface Grappe { x: number; y: number; periode: number; decalage: number; graine: number }
const SANS_GRAPPE: Grappe[] = [];
const grappesMemo = new Map<string, Grappe[]>();

/**
 * Grappes de cristaux d'un morceau : une cellule de CRISTAL.grappe.cellule tuiles en porte une avec la probabilité proba, sur du
 * sol naturel (ni eau ni roche), jamais près du point de chute. PUR (graine + planète + morceau), mémorisé.
 */
export function grappesDuMorceau(seed: number, planet: number, cx: number, cy: number): readonly Grappe[] {
  if (biomeOf(planet).regles?.resonance !== true) return SANS_GRAPPE;
  const key = seed + ':' + planet + ':' + cx + ',' + cy;
  const memo = grappesMemo.get(key);
  if (memo !== undefined) return memo;
  const G = CRISTAL.grappe, C = G.cellule;
  const out: Grappe[] = [];
  const saved = BIO;
  BIO = biomeOf(planet);
  const gx0 = Math.floor((cx * CHUNK) / C), gx1 = Math.floor((cx * CHUNK + CHUNK - 1) / C);
  const gy0 = Math.floor((cy * CHUNK) / C), gy1 = Math.floor((cy * CHUNK + CHUNK - 1) / C);
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      if (hash2(mix(seed, 135), gx, gy) >= G.proba) continue;
      let x = gx * C + 3 + Math.floor(hash2(mix(seed, 136), gx, gy) * (C - 6));
      let y = gy * C + 3 + Math.floor(hash2(mix(seed, 137), gx, gy) * (C - 6));
      if (Math.floor(x / CHUNK) !== cx || Math.floor(y / CHUNK) !== cy) continue; // la grappe appartient au morceau qui la contient
      // à l'écart des bords du morceau (de grands cristaux qui montent ne sont pas coupés par la texture voisine)
      x = Math.max(cx * CHUNK + 2, Math.min(cx * CHUNK + CHUNK - 3, x));
      y = Math.max(cy * CHUNK + 3, Math.min(cy * CHUNK + CHUNK - 3, y));
      if (x * x + y * y < G.distMin * G.distMin) continue;
      if (baseTerrain(seed, x, y) !== Terrain.Sol) continue;
      const periode = G.periode[0] + Math.floor(hash2(mix(seed, 138), gx, gy) * (G.periode[1] - G.periode[0]));
      out.push({ x, y, periode, decalage: Math.floor(hash2(mix(seed, 139), gx, gy) * periode), graine: Math.floor(hash2(mix(seed, 140), gx, gy) * 65536) });
    }
  }
  BIO = saved;
  if (grappesMemo.size > 600) grappesMemo.clear();
  grappesMemo.set(key, out);
  return out;
}

// ------------------------------------------------------------ grille de terrain et sites de conquête
/** Rayon (tuiles) de la grille de terrain autour de l'origine : elle couvre tous les sites de conquête. */
export const GRID_RADIUS = 256;
const GRID_SIZE = GRID_RADIUS * 2 + 1;

export interface TerrainGrid {
  /** rayon et côté de la grille ; index = (y + r) * size + (x + r). */
  r: number; size: number;
  /** terrain de base de chaque tuile (valeurs Terrain), sites de conquête dégagés. */
  terrain: Uint8Array;
  /** 1 si la tuile est du Sol relié à pied à la zone de départ. */
  reach: Uint8Array;
}
let gridMemo: { seed: number; planet: number; grid: TerrainGrid; targets: PlanetTarget[] } | null = null;

function buildGrid(seed: number, planet: number): { grid: TerrainGrid; targets: PlanetTarget[] } {
  if (gridMemo !== null && gridMemo.seed === seed && gridMemo.planet === planet) return gridMemo;
  const savedBio = BIO, savedRich = RICH;
  BIO = biomeOf(planet);
  const r = GRID_RADIUS, size = GRID_SIZE;
  const terrain = new Uint8Array(size * size);
  for (let y = -r; y <= r; y++) {
    const row = (y + r) * size + r;
    for (let x = -r; x <= r; x++) terrain[row + x] = baseTerrain(seed, x, y);
  }
  BIO = savedBio; RICH = savedRich;
  const reach = new Uint8Array(size * size);
  const queue = new Int32Array(size * size);
  const flood = (): void => {
    reach.fill(0);
    let head = 0, tail = 0;
    const start = r * size + r;
    reach[start] = 1; queue[tail++] = start;
    while (head < tail) {
      const i = queue[head++];
      const x = i % size;
      if (x > 0 && reach[i - 1] === 0 && terrain[i - 1] === Terrain.Sol) { reach[i - 1] = 1; queue[tail++] = i - 1; }
      if (x < size - 1 && reach[i + 1] === 0 && terrain[i + 1] === Terrain.Sol) { reach[i + 1] = 1; queue[tail++] = i + 1; }
      if (i >= size && reach[i - size] === 0 && terrain[i - size] === Terrain.Sol) { reach[i - size] = 1; queue[tail++] = i - size; }
      if (i < size * (size - 1) && reach[i + size] === 0 && terrain[i + size] === Terrain.Sol) { reach[i + size] = 1; queue[tail++] = i + size; }
    }
  };
  flood();
  // chaque site doit être atteignable à pied : sinon on le déplace sur la tuile reliée la plus proche
  const clear = CONQUEST.clear;
  const targets = rawTargets(seed, planet).map((t) => {
    let { x, y } = t;
    const lim = r - clear - 1;
    x = Math.max(-lim, Math.min(lim, x)); y = Math.max(-lim, Math.min(lim, y));
    if (reach[(y + r) * size + x + r] === 0) {
      search:
      for (let ring = 1; ring < 80; ring++) {
        for (let dy = -ring; dy <= ring; dy++) {
          for (let dx = -ring; dx <= ring; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
            const nx = x + dx, ny = y + dy;
            if (Math.abs(nx) > lim || Math.abs(ny) > lim) continue;
            if (reach[(ny + r) * size + nx + r] === 1) { x = nx; y = ny; break search; }
          }
        }
      }
    }
    return { ...t, x, y };
  });
  // les sites sont dégagés (voir generateChunk) : la grille suit, puis on refait le tour
  for (const site of targets) {
    for (let dy = -clear; dy <= clear; dy++) {
      for (let dx = -clear; dx <= clear; dx++) {
        if (dx * dx + dy * dy > clear * clear + 1) continue;
        terrain[(site.y + dy + r) * size + site.x + dx + r] = Terrain.Sol;
      }
    }
  }
  flood();
  gridMemo = { seed, planet, grid: { r, size, terrain, reach }, targets };
  return gridMemo;
}

/**
 * Terrain de base de la planète autour de l'origine, et ce qui y est relié à pied à la zone
 * de départ. PUR (graine + planète), mémorisé pour la dernière planète demandée ; ne charge
 * aucun morceau. Sert aux chemins des humains (path.ts).
 */
export function terrainGrid(seed: number, planet = 1): TerrainGrid {
  return buildGrid(seed, planet).grid;
}

/**
 * Cibles de conquête d'une planète : ses bastions (index 0..n-1) puis sa forteresse. PUR,
 * connu sans charger aucun morceau. Chaque site est atteignable à pied depuis la zone de
 * départ : un emplacement voulu qui tombe dans l'eau, la roche ou une poche fermée est
 * déplacé sur la tuile reliée la plus proche.
 */
export function planetTargets(seed: number, planet: number): PlanetTarget[] {
  return buildGrid(seed, Math.max(1, Math.floor(planet))).targets;
}

// ------------------------------------------------------------ quantités
const cap = (n: number): number => Math.min(MAX_AMOUNT, Math.floor(n));
function amountFor(kind: NodeKind, h: number, d: number): number {
  switch (kind) {
    // (la richesse des planètes suivantes est minérale : des arbres plus gros ne feraient qu'entasser la biomasse)
    case NodeKind.Arbre: return Math.floor((15 + Math.floor(h * 26)) * BIO.treeRich);
    case NodeKind.GisementFer: return cap((150 + h * 200) * (1 + d / 200) * BIO.oreRich * RICH);
    case NodeKind.GisementOr: return cap((80 + h * 120) * (1 + d / 250) * BIO.oreRich * RICH);
    case NodeKind.EventMethane: return cap((800 + h * 800) * (1 + d / 300) * BIO.oreRich * RICH);
    // (sim-08 : pluie de cendres, deux fois plus d'ichor ; les autres biomes gardent leur génération)
    case NodeKind.VeineIchor: return Math.floor(Math.min(40, 15 + Math.floor(h * Math.min(26, 10 + d / 20))) * BIO.oreRich * RICH * (BIO.regles?.ichor ?? 1));
    default: return 0;
  }
}

// ------------------------------------------------------------ amas
const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];

/**
 * Fait grossir un amas de n tuiles contiguës autour de (cx,cy), sans sortir du carré
 * de rayon SPREAD ni de la couronne [minD, maxD] autour de l'origine.
 * Renvoie les tuiles à plat : x0,y0,x1,y1...
 */
function growCluster(h: number, cx: number, cy: number, n: number, minD: number, maxD: number): number[] {
  const r = localRng(h);
  const out = [cx, cy];
  const minD2 = minD * minD, maxD2 = maxD * maxD;
  let tries = n * 40;
  while (out.length < n * 2 && tries-- > 0) {
    const i = Math.floor(r() * (out.length >> 1)) * 2;
    const dir = Math.floor(r() * 4);
    const x = out[i] + DX[dir], y = out[i + 1] + DY[dir];
    if (Math.abs(x - cx) > SPREAD || Math.abs(y - cy) > SPREAD) continue;
    const d2 = x * x + y * y;
    if (d2 < minD2 || d2 > maxD2) continue;
    let dup = false;
    for (let j = 0; j < out.length; j += 2) if (out[j] === x && out[j + 1] === y) { dup = true; break; }
    if (!dup) out.push(x, y);
  }
  return out;
}

interface ClusterRule {
  kind: NodeKind; salt: number;
  /** probabilité qu'une cellule porte un amas, selon la distance. */
  prob: (d: number) => number;
  minSize: number; maxSize: number;
}
const RULES: ClusterRule[] = [
  { kind: NodeKind.GisementFer, salt: 20, prob: d => Math.min(0.32, 0.12 + d / 1500), minSize: 6, maxSize: 20 },
  { kind: NodeKind.GisementOr, salt: 30, prob: d => Math.min(0.22, 0.06 + d / 2500), minSize: 6, maxSize: 14 },
  { kind: NodeKind.EventMethane, salt: 40, prob: d => Math.min(0.16, 0.05 + d / 4000), minSize: 1, maxSize: 1 },
  { kind: NodeKind.VeineIchor, salt: 50, prob: d => Math.min(0.06, 0.015 + d / 20000), minSize: 1, maxSize: 1 },
];

/** Tuiles (x,y à plat) de l'amas de la cellule (gx,gy) pour cette règle, ou null. */
function cellCluster(seed: number, rule: ClusterRule, gx: number, gy: number): number[] | null {
  const s = mix(seed, rule.salt);
  // centre gardé à l'intérieur de la cellule : deux amas voisins ne se touchent jamais
  const x = gx * CELL + 4 + Math.floor(hash2(mix(s, 1), gx, gy) * 8);
  const y = gy * CELL + 4 + Math.floor(hash2(mix(s, 2), gx, gy) * 8);
  const d = Math.sqrt(x * x + y * y);
  const minD = NODE_MIN_DIST[rule.kind] * BIO.oreDist;
  if (d < minD + 1) return null;
  if (hash2(s, gx, gy) >= rule.prob(d) * BIO.oreFreq) return null;
  if (rule.maxSize === 1) return [x, y];
  const n = rule.minSize + Math.floor(hash2(mix(s, 3), gx, gy) * (rule.maxSize - rule.minSize + 1));
  return growCluster(ihash(mix(s, 4), gx, gy), x, y, n, minD, Infinity);
}

// ------------------------------------------------------------ garanties de départ
interface Guaranteed {
  seed: number;
  planet: number;
  /** nœuds garantis, à plat : x, y, kind. */
  nodes: number[];
  /** centres des bosquets garantis près de l'origine : x, y. */
  groves: number[];
  /** tuile où apparaît la harde de chevreuils garantie. */
  deerX: number; deerY: number;
}
let guaranteedMemo: Guaranteed | null = null;
const GROVE_R2 = 2.3 * 2.3;

/** Garanties d'une graine. Pur ; mémorisé pour la dernière graine demandée. */
function guaranteed(seed: number, planet = 1): Guaranteed {
  if (guaranteedMemo && guaranteedMemo.seed === seed && guaranteedMemo.planet === planet) return guaranteedMemo;
  const s = mix(seed, 60);
  const h = (i: number): number => hash2(s, i, 7);
  const nodes: number[] = [];
  const addCluster = (kind: NodeKind, angle: number, dist: number, n: number, lo: number, hi: number, salt: number): void => {
    const x = Math.round(Math.cos(angle) * dist), y = Math.round(Math.sin(angle) * dist);
    const t = n === 1 ? [x, y] : growCluster(ihash(s, salt, 99), x, y, n, lo, hi);
    for (let i = 0; i < t.length; i += 2) nodes.push(t[i], t[i + 1], kind);
  };
  // deux amas de fer, écartés d'au moins 120 degrés, entre 14 et 32 tuiles
  const a1 = h(1) * TWO_PI;
  const a2 = a1 + TWO_PI / 3 + h(2) * TWO_PI / 3;
  addCluster(NodeKind.GisementFer, a1, 19 + h(3) * 7.5, 9 + Math.floor(h(4) * 8), 14, 32, 1);
  addCluster(NodeKind.GisementFer, a2, 19 + h(5) * 7.5, 9 + Math.floor(h(6) * 8), 14, 32, 2);
  // un amas d'or entre 45 et 75, puis du méthane et une veine d'ichor atteignables
  addCluster(NodeKind.GisementOr, h(7) * TWO_PI, 52 + h(8) * 16, 8 + Math.floor(h(9) * 6), 45, 75, 3);
  addCluster(NodeKind.EventMethane, h(10) * TWO_PI, 78 + h(11) * 16, 1, 0, 0, 4);
  addCluster(NodeKind.VeineIchor, h(12) * TWO_PI, 106 + h(13) * 28, 1, 0, 0, 5);
  // planètes 2 et plus : deux évents de méthane de plus, bien plus près du cerveau (la planète 1 reste inchangée)
  if (planet >= 2) {
    addCluster(NodeKind.EventMethane, h(17) * TWO_PI, 38 + h(18) * 10, 1, 0, 0, 6);
    addCluster(NodeKind.EventMethane, h(19) * TWO_PI, 46 + h(20) * 10, 1, 0, 0, 7);
  }

  // deux bosquets opposés, juste au bord de la zone dégagée
  const g = h(14) * TWO_PI;
  const g2 = g + Math.PI * (0.75 + h(15) * 0.5);
  const groves = [
    Math.round(Math.cos(g) * 10.6), Math.round(Math.sin(g) * 10.6),
    Math.round(Math.cos(g2) * 10.6), Math.round(Math.sin(g2) * 10.6),
  ];

  // harde garantie : première tuile de Sol trouvée sur des anneaux proches
  const d0 = h(16) * TWO_PI;
  let deerX = Math.round(Math.cos(d0) * 13), deerY = Math.round(Math.sin(d0) * 13);
  search:
  for (const ring of [13, 15, 11]) {
    for (let k = 0; k < 8; k++) {
      const a = d0 + k * Math.PI / 4;
      const x = Math.round(Math.cos(a) * ring), y = Math.round(Math.sin(a) * ring);
      if (baseTerrain(seed, x, y) === Terrain.Sol) { deerX = x; deerY = y; break search; }
    }
  }
  guaranteedMemo = { seed, planet, nodes, groves, deerX, deerY };
  return guaranteedMemo;
}

// ------------------------------------------------------------ génération
/**
 * Génère les données PURES d'un morceau (terrain + nœuds) à partir de la graine.
 * Aucun état, aucun effet de bord : le rendu s'en sert aussi pour dessiner les
 * morceaux que la simulation n'a pas encore chargés.
 */
export function generateChunk(seed: number, cx: number, cy: number, planet = 1): Chunk {
  BIO = biomeOf(planet);
  RICH = planetRichness(planet);
  const terrain = new Uint8Array(CHUNK * CHUNK);
  const nodeKind = new Uint8Array(CHUNK * CHUNK);
  const nodeAmount = new Uint16Array(CHUNK * CHUNK);
  const x0 = cx * CHUNK, y0 = cy * CHUNK;
  const G = guaranteed(seed, planet);

  // pose un nœud (en forçant du Sol dessous) si la tuile est dans ce morceau
  const put = (x: number, y: number, kind: NodeKind, salt: number): void => {
    const lx = x - x0, ly = y - y0;
    if (lx < 0 || ly < 0 || lx >= CHUNK || ly >= CHUNK) return;
    const d2 = x * x + y * y;
    if (d2 <= SAFE_R2) return;
    const i = ly * CHUNK + lx;
    terrain[i] = Terrain.Sol;
    nodeKind[i] = kind;
    nodeAmount[i] = amountFor(kind, hash2(salt, x, y), Math.sqrt(d2));
  };

  // 1. terrain et arbres
  const sF = mix(seed, 10), sF2 = mix(seed, 11), sT = mix(seed, 12), sA = mix(seed, 13);
  const nearOrigin = x0 <= 16 && x0 + CHUNK >= -16 && y0 <= 16 && y0 + CHUNK >= -16;
  for (let ly = 0; ly < CHUNK; ly++) {
    const y = y0 + ly;
    for (let lx = 0; lx < CHUNK; lx++) {
      const x = x0 + lx;
      const d2 = x * x + y * y;
      if (d2 <= SAFE_R2) continue;
      const i = ly * CHUNK + lx;
      if (nearOrigin && d2 < 196) {
        const gr = G.groves;
        const ax = x - gr[0], ay = y - gr[1], bx = x - gr[2], by = y - gr[3];
        if (ax * ax + ay * ay <= GROVE_R2 || bx * bx + by * by <= GROVE_R2) {
          nodeKind[i] = NodeKind.Arbre;
          nodeAmount[i] = amountFor(NodeKind.Arbre, hash2(sA, x, y), 0);
          continue;
        }
      }
      const t = baseTerrain(seed, x, y);
      if (t !== Terrain.Sol) { terrain[i] = t; continue; }
      const f = 0.7 * vnoise(sF, x, y, 13) + 0.3 * vnoise(sF2, x, y, 5);
      const density = Math.min(0.95, (f > 0.62 ? 0.6 : f > 0.57 ? 0.15 : 0.005) * BIO.forest);
      if (hash2(sT, x, y) < density) {
        nodeKind[i] = NodeKind.Arbre;
        nodeAmount[i] = amountFor(NodeKind.Arbre, hash2(sA, x, y), 0);
      }
    }
  }

  // 2. amas de la grille grossière (les plus rares écrasent les plus communs)
  const gx0 = Math.floor(x0 / CELL), gy0 = Math.floor(y0 / CELL), cells = CHUNK / CELL;
  for (const rule of RULES) {
    const minD = NODE_MIN_DIST[rule.kind] * BIO.oreDist;
    // morceau entièrement trop près de l'origine pour ce nœud : rien à chercher
    const fx = Math.max(Math.abs(x0), Math.abs(x0 + CHUNK - 1)), fy = Math.max(Math.abs(y0), Math.abs(y0 + CHUNK - 1));
    if (fx * fx + fy * fy < minD * minD) continue;
    const sAmt = mix(seed, rule.salt + 5);
    for (let gy = gy0; gy < gy0 + cells; gy++) {
      for (let gx = gx0; gx < gx0 + cells; gx++) {
        const t = cellCluster(seed, rule, gx, gy);
        if (t) for (let i = 0; i < t.length; i += 2) put(t[i], t[i + 1], rule.kind, sAmt);
      }
    }
  }

  // 2b. volcan : des gisements de fer et d'or poussent dans les champs d'obsidienne
  const volcan = BIO.regles?.lave === true;
  if (volcan) {
    const sO = mix(seed, 101), sOA = mix(seed, 102);
    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const i = ly * CHUNK + lx;
        if (terrain[i] !== Terrain.Sol || nodeKind[i] !== NodeKind.Aucun) continue;
        const x = x0 + lx, y = y0 + ly;
        const d2 = x * x + y * y;
        if (d2 <= SAFE_R2 || hash2(sO, x, y) >= VOLCAN.obsidienne.densite || !obsidienneAt(seed, planet, x, y)) continue;
        const kind = hash2(sO, y, x) < 0.7 ? NodeKind.GisementFer : NodeKind.GisementOr;
        nodeKind[i] = kind;
        nodeAmount[i] = amountFor(kind, hash2(sOA, x, y), Math.sqrt(d2));
      }
    }
  }

  // 3. garanties de départ, par-dessus tout le reste
  const sG = mix(seed, 61);
  const gn = G.nodes;
  for (let i = 0; i < gn.length; i += 3) put(gn[i], gn[i + 1], gn[i + 2], sG);

  // 4. sites de conquête (bastions, forteresse) : du Sol dégagé tout autour
  const clear = CONQUEST.clear;
  const sites = planetTargets(seed, planet);
  BIO = biomeOf(planet); RICH = planetRichness(planet);
  for (const site of sites) {
    if (site.x + clear < x0 || site.x - clear >= x0 + CHUNK || site.y + clear < y0 || site.y - clear >= y0 + CHUNK) continue;
    for (let dy = -clear; dy <= clear; dy++) {
      for (let dx = -clear; dx <= clear; dx++) {
        const lx = site.x + dx - x0, ly = site.y + dy - y0;
        if (lx < 0 || ly < 0 || lx >= CHUNK || ly >= CHUNK || dx * dx + dy * dy > clear * clear + 1) continue;
        const i = ly * CHUNK + lx;
        terrain[i] = Terrain.Sol; nodeKind[i] = NodeKind.Aucun; nodeAmount[i] = 0;
      }
    }
  }

  // 5. volcan : le sol d'une fumerolle est nu (ni arbre ni gisement)
  if (volcan) {
    for (const f of fumerollesDuMorceau(seed, planet, cx, cy)) {
      const i = (f.y - y0) * CHUNK + (f.x - x0);
      terrain[i] = Terrain.Sol; nodeKind[i] = NodeKind.Aucun; nodeAmount[i] = 0;
    }
    BIO = biomeOf(planet); RICH = planetRichness(planet);
  }

  // 5b. marais toxique : le sol d'une bulle de gaz est nu (ni arbre ni gisement)
  if (BIO.regles?.vase === true) {
    for (const b of bullesDuMorceau(seed, planet, cx, cy)) {
      const i = (b.y - y0) * CHUNK + (b.x - x0);
      terrain[i] = Terrain.Sol; nodeKind[i] = NodeKind.Aucun; nodeAmount[i] = 0;
    }
    BIO = biomeOf(planet); RICH = planetRichness(planet);
  }

  // 5c. caverne de cristal : le sol d'une grappe est nu (ni arbre ni gisement)
  if (BIO.regles?.resonance === true) {
    for (const gr of grappesDuMorceau(seed, planet, cx, cy)) {
      const i = (gr.y - y0) * CHUNK + (gr.x - x0);
      terrain[i] = Terrain.Sol; nodeKind[i] = NodeKind.Aucun; nodeAmount[i] = 0;
    }
    BIO = biomeOf(planet); RICH = planetRichness(planet);
  }

  return { cx, cy, terrain, nodeKind, nodeAmount };
}

// ------------------------------------------------------------ accès aux morceaux
// Cache du dernier morceau consulté : terrainAt/nodeAt sont appelés très souvent et
// presque toujours sur le même morceau. Clé = identité de la Map de l'état.
let cacheMap: Map<string, Chunk> | null = null;
let cacheCx = 0, cacheCy = 0;
let cacheChunk: Chunk | null = null;

/** Morceau déjà chargé, ou undefined (ne charge jamais). */
function peekChunk(state: GameState, cx: number, cy: number): Chunk | undefined {
  if (cacheMap === state.chunks && cacheCx === cx && cacheCy === cy) return cacheChunk as Chunk;
  const c = state.chunks.get(ckey(cx, cy));
  if (c) { cacheMap = state.chunks; cacheCx = cx; cacheCy = cy; cacheChunk = c; }
  return c;
}

/** Renvoie le morceau de l'état, en le chargeant au besoin (voir ensureArea). */
export function getChunk(state: GameState, cx: number, cy: number): Chunk {
  if (cacheMap === state.chunks && cacheCx === cx && cacheCy === cy) return cacheChunk as Chunk;
  const key = ckey(cx, cy);
  let c = state.chunks.get(key);
  if (!c) {
    c = generateChunk(state.seed, cx, cy, state.planet);
    state.chunks.set(key, c);
    populateChunk(state, c);
  }
  cacheMap = state.chunks; cacheCx = cx; cacheCy = cy; cacheChunk = c;
  return c;
}

/**
 * Charge dans l'état tous les morceaux qui touchent le carré de rayon `radius`
 * autour de (x,y). Au premier chargement d'un morceau, y fait apparaître sa
 * faune et son avant-poste éventuel (déterministes selon graine + cx,cy).
 */
export function ensureArea(state: GameState, x: number, y: number, radius: number): void {
  const cx0 = Math.floor((x - radius) / CHUNK), cx1 = Math.floor((x + radius) / CHUNK);
  const cy0 = Math.floor((y - radius) / CHUNK), cy1 = Math.floor((y + radius) / CHUNK);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) getChunk(state, cx, cy);
}

// Morceaux vierges lus sans être chargés : un petit cache de module (hors état), pour que
// consulter le terrain (aperçu d'un tracé, A*, interface) ne change jamais la partie.
const PRISTINE_MAX = 96;
const pristine = new Map<string, Chunk>();
let pristineOf = '';

/** Morceau tel que la simulation le voit, SANS le charger : chargé, sinon vierge (pur). */
function readChunk(state: GameState, cx: number, cy: number): Chunk {
  if (cacheMap === state.chunks && cacheCx === cx && cacheCy === cy) return cacheChunk as Chunk;
  const c = peekChunk(state, cx, cy);
  if (c !== undefined) return c;
  const world = state.seed + ':' + state.planet;
  if (world !== pristineOf) { pristine.clear(); pristineOf = world; }
  const key = ckey(cx, cy);
  let p = pristine.get(key);
  if (p === undefined) {
    p = generateChunk(state.seed, cx, cy, state.planet);
    if (pristine.size >= PRISTINE_MAX) pristine.delete(pristine.keys().next().value as string);
    pristine.set(key, p);
  }
  return p;
}

/** Terrain de la tuile. Lecture pure : ne charge aucun morceau. */
export function terrainAt(state: GameState, x: number, y: number): Terrain {
  x = Math.floor(x); y = Math.floor(y);
  return readChunk(state, x >> 5, y >> 5).terrain[((y & 31) << 5) | (x & 31)] as Terrain;
}

/** Nœud de ressource sur la tuile, ou null. Lecture pure : ne charge aucun morceau. */
export function nodeAt(state: GameState, x: number, y: number): { kind: NodeKind; amount: number } | null {
  x = Math.floor(x); y = Math.floor(y);
  const c = readChunk(state, x >> 5, y >> 5);
  const i = ((y & 31) << 5) | (x & 31);
  const kind = c.nodeKind[i] as NodeKind;
  if (kind === NodeKind.Aucun) return null;
  return { kind, amount: c.nodeAmount[i] };
}

/**
 * Retire jusqu'à `amount` unités du nœud de la tuile. Renvoie la quantité retirée.
 * Quand le nœud tombe à 0 : il disparaît et un événement 'epuise' est émis.
 */
export function takeFromNode(state: GameState, x: number, y: number, amount: number): number {
  x = Math.floor(x); y = Math.floor(y);
  const c = getChunk(state, x >> 5, y >> 5);
  const i = ((y & 31) << 5) | (x & 31);
  const kind = c.nodeKind[i] as NodeKind;
  if (kind === NodeKind.Aucun) return 0;
  const have = c.nodeAmount[i];
  const taken = Math.max(0, Math.min(have, Math.floor(amount)));
  if (taken === 0 && have > 0) return 0;
  c.nodeAmount[i] = have - taken;
  if (have - taken === 0) {
    c.nodeKind[i] = NodeKind.Aucun;
    state.events.push({ type: 'epuise', x, y, kind });
  }
  return taken;
}

// ------------------------------------------------------------ peuplement d'un morceau
function addAnimal(state: GameState, type: AnimalId, x: number, y: number, wait: number): Animal {
  const a: Animal = { id: state.nextId++, type, x, y, tx: x, ty: y, wait };
  state.animals.set(a.id, a);
  return a;
}

/** Faune et avant-poste d'un morceau qui vient d'être chargé. Déterministe selon (graine, cx, cy). */
function populateChunk(state: GameState, c: Chunk): void {
  const seed = state.seed;
  const x0 = c.cx * CHUNK, y0 = c.cy * CHUNK;
  const r = localRng(ihash(mix(seed, 70), c.cx, c.cy));
  const free = (lx: number, ly: number): boolean => {
    if (lx < 0 || ly < 0 || lx >= CHUNK || ly >= CHUNK) return false;
    const i = ly * CHUNK + lx;
    if (c.terrain[i] !== Terrain.Sol || c.nodeKind[i] !== NodeKind.Aucun) return false;
    const x = x0 + lx, y = y0 + ly;
    return x * x + y * y >= 49; // rien à moins de 6 tuiles de l'origine (avec marge)
  };
  /** nombre d'arbres dans le carré de rayon rad (limité au morceau). */
  const trees = (lx: number, ly: number, rad: number): number => {
    let n = 0;
    for (let yy = Math.max(0, ly - rad); yy <= Math.min(CHUNK - 1, ly + rad); yy++)
      for (let xx = Math.max(0, lx - rad); xx <= Math.min(CHUNK - 1, lx + rad); xx++)
        if (c.nodeKind[yy * CHUNK + xx] === NodeKind.Arbre) n++;
    return n;
  };
  const herd = (type: AnimalId, lx: number, ly: number, n: number): void => {
    for (let k = 0; k < n; k++) {
      let ax = lx + Math.floor(r() * 5) - 2, ay = ly + Math.floor(r() * 5) - 2;
      if (!free(ax, ay)) { ax = lx; ay = ly; }
      addAnimal(state, type, x0 + ax + 0.5, y0 + ay + 0.5, Math.floor(r() * 90));
    }
  };

  // chevreuils : une harde de 2 à 5 en lisière de forêt
  if (r() < 0.55) {
    for (let k = 0; k < 8; k++) {
      const lx = 2 + Math.floor(r() * 28), ly = 2 + Math.floor(r() * 28);
      if (free(lx, ly) && trees(lx, ly, 3) >= 2) { herd('chevreuil', lx, ly, 2 + Math.floor(r() * 4)); break; }
    }
  }
  // vaches : 1 à 4 dans un pré dégagé
  if (r() < 0.35) {
    for (let k = 0; k < 8; k++) {
      const lx = 3 + Math.floor(r() * 26), ly = 3 + Math.floor(r() * 26);
      if (free(lx, ly) && trees(lx, ly, 4) === 0 && free(lx - 2, ly) && free(lx + 2, ly) && free(lx, ly - 2) && free(lx, ly + 2)) {
        herd('vache', lx, ly, 1 + Math.floor(r() * 4));
        break;
      }
    }
  }
  // harde garantie entre 8 et 20 tuiles de l'origine
  const G = guaranteed(seed, state.planet);
  if (G.deerX >> 5 === c.cx && G.deerY >> 5 === c.cy) {
    for (let k = 0; k < 3; k++) {
      addAnimal(state, 'chevreuil', G.deerX + 0.3 + r() * 0.4, G.deerY + 0.3 + r() * 0.4, Math.floor(r() * 90));
    }
  }

  // avant-poste : au plus un par bloc de 3x3 morceaux
  const bx = Math.floor(c.cx / 3), by = Math.floor(c.cy / 3);
  const so = mix(seed, 80);
  if (hash2(so, bx, by) < 0.4 * (traitOf(state)?.outposts ?? 1)) { // sim-08 : colonie minière
    const pick = Math.floor(hash2(mix(so, 1), bx, by) * 9);
    if (bx * 3 + (pick % 3) === c.cx && by * 3 + Math.floor(pick / 3) === c.cy) {
      const px = 4 + Math.floor(hash2(mix(so, 2), bx, by) * 24);
      const py = 4 + Math.floor(hash2(mix(so, 3), bx, by) * 24);
      // tuile de Sol libre la plus proche du point tiré (anneaux carrés croissants)
      let fx = -1, fy = -1;
      search:
      for (let rad = 0; rad < CHUNK; rad++) {
        for (let dy = -rad; dy <= rad; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
            if (free(px + dx, py + dy)) { fx = px + dx; fy = py + dy; break search; }
          }
        }
      }
      if (fx >= 0) {
        const x = x0 + fx, y = y0 + fy;
        const dist = Math.sqrt(x * x + y * y);
        if (dist >= OUTPOST.minDist) {
          const level = 1 + Math.floor(dist / 120);
          const hp = OUTPOST.hp + OUTPOST.hpPerLevel * (level - 1);
          const id = state.nextId++;
          state.outposts.set(id, { id, x, y, hp, maxHp: hp, cooldown: 0, spawnTimer: OUTPOST.patrolTicks, level });
        }
      }
    }
  }
}

// ------------------------------------------------------------ faune
/** Vrai si la tuile est du Sol dans un morceau DÉJÀ chargé (la faune ne charge rien). */
function walkable(state: GameState, tx: number, ty: number): boolean {
  const c = peekChunk(state, tx >> 5, ty >> 5);
  return c !== undefined && c.terrain[((ty & 31) << 5) | (tx & 31)] === Terrain.Sol;
}

/** Morceaux chargés, rangés par (cx, cy). */
function sortedChunks(state: GameState): Chunk[] {
  return [...state.chunks.values()].sort((a, b) => a.cx - b.cx || a.cy - b.cy);
}

function repopulate(state: GameState): void {
  const n = state.chunks.size;
  if (n === 0 || state.animals.size >= Math.floor(n * REPOP_PER_CHUNK * (biomeRules(state).fauna ?? 1))) return; // sim-08 : steppe
  // (morceaux rangés par coordonnées : le tirage ne dépend pas de l'ordre de chargement)
  const chunk: Chunk | undefined = sortedChunks(state)[Math.floor(rand(state) * n)];
  if (!chunk) return;
  const type: AnimalId = rand(state) < 0.65 ? 'chevreuil' : 'vache';
  const lim2 = REPOP_TAPIS_DIST * REPOP_TAPIS_DIST;
  for (let k = 0; k < 6; k++) {
    const lx = Math.floor(rand(state) * CHUNK), ly = Math.floor(rand(state) * CHUNK);
    if (chunk.terrain[ly * CHUNK + lx] !== Terrain.Sol) continue;
    const x = chunk.cx * CHUNK + lx, y = chunk.cy * CHUNK + ly;
    const bx = x - state.brain.x, by = y - state.brain.y;
    if (bx * bx + by * by <= lim2) continue;
    let ok = true;
    for (const k2 of state.tapis) {
      const dx = Math.floor(k2 / 65536) - 32768 - x, dy = (k2 % 65536) - 32768 - y;
      if (dx * dx + dy * dy <= lim2) { ok = false; break; }
    }
    if (!ok) continue;
    addAnimal(state, type, x + 0.5, y + 0.5, 30 + Math.floor(rand(state) * 60));
    return;
  }
}

/** Faune : errance, fuite, repeuplement lent loin de l'infestation. */
/**
 * Mémo (propriété à clé symbole, non énumérable : ni sauvegardée ni comparée) de la dernière tuile vérifiée « hors
 * tapis » et de la version du tapis à ce moment : tant que la tuile et le tapis n'ont pas changé, la vérification
 * est inutile (le résultat est le même).
 */
const CHK_TILE = Symbol('tuileVerifiee'), CHK_VER = Symbol('versionTapis');
type Memo = { [CHK_TILE]?: number; [CHK_VER]?: number };

export function tickWorld(state: GameState): void {
  const tapis = state.tapis;
  const hasTapis = tapis.size > 0;
  const ver = tapisVersion;
  for (const a of state.animals.values()) {
    const tx = Math.floor(a.x), ty = Math.floor(a.y);
    let onTapis = false;
    if (hasTapis) {
      const tk = tkey(tx, ty), m = a as Animal & Memo;
      if (m[CHK_TILE] === tk && m[CHK_VER] === ver) onTapis = false;
      else if (tapis.has(tk)) onTapis = true;
      else if (CHK_TILE in m) { m[CHK_TILE] = tk; m[CHK_VER] = ver; }
      else {
        Object.defineProperty(m, CHK_TILE, { value: tk, writable: true, enumerable: false, configurable: true });
        Object.defineProperty(m, CHK_VER, { value: ver, writable: true, enumerable: false, configurable: true });
      }
    }
    if (onTapis) {
      // happé par le tapis vivant
      deliver(state, 'biomasse', ANIMALS[a.type].biomasse);
      state.stats.animalsEaten++;
      state.fx.push({ kind: 'absorbe', x1: a.x, y1: a.y, x2: a.x, y2: a.y, ttl: 15, humain: false });
      state.animals.delete(a.id);
      continue;
    }
    if (a.wait > 0) {
      if (--a.wait === 0) {
        a.tx = a.x + (rand(state) * 2 - 1) * 5;
        a.ty = a.y + (rand(state) * 2 - 1) * 5;
      }
      continue;
    }
    const dx = a.tx - a.x, dy = a.ty - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const step = ANIMALS[a.type].speed / TPS;
    if (d <= step) {
      a.x = a.tx; a.y = a.ty;
      a.wait = 30 + Math.floor(rand(state) * 120);
      continue;
    }
    const nx = a.x + (dx / d) * step, ny = a.y + (dy / d) * step;
    const ntx = Math.floor(nx), nty = Math.floor(ny);
    if ((ntx !== tx || nty !== ty) && !walkable(state, ntx, nty)) {
      // obstacle (roche, eau, bord du monde chargé) : on s'arrête et on repartira ailleurs
      a.tx = a.x; a.ty = a.y;
      a.wait = 15 + Math.floor(rand(state) * 45);
      continue;
    }
    a.x = nx; a.y = ny;
  }
  if (state.tick % REPOP_TICKS === 0) repopulate(state);
  if (state.tick % REGROW_TICKS === 0) regrow(state);
}

/**
 * Morceau d'origine (pur, donc mémorisable) et son nombre d'arbres : generateChunk coûte cher et regrow le
 * demandait à chaque passage. La mémoire est liée à la graine et à la planète (au plus un morceau par morceau chargé).
 */
let baseMemo: { seed: number; planet: number; chunks: Map<string, { base: Chunk; nb: number }> } | null = null;
function baseTrees(state: GameState, c: Chunk): { base: Chunk; nb: number } {
  if (baseMemo === null || baseMemo.seed !== state.seed || baseMemo.planet !== state.planet) baseMemo = { seed: state.seed, planet: state.planet, chunks: new Map() };
  const k = ckey(c.cx, c.cy);
  let e = baseMemo.chunks.get(k);
  if (e === undefined) {
    const base = generateChunk(state.seed, c.cx, c.cy, state.planet);
    let nb = 0;
    for (let i = 0; i < CHUNK * CHUNK; i++) if (base.nodeKind[i] === NodeKind.Arbre) nb++;
    e = { base, nb };
    baseMemo.chunks.set(k, e);
  } else { BIO = biomeOf(state.planet); RICH = planetRichness(state.planet); } // (generateChunk les posait)
  return e;
}

/**
 * La forêt repousse lentement là où le tapis vivant ne l'étouffe pas : quelques
 * tuiles tirées au hasard retrouvent l'arbre que la génération y avait mis.
 */
function regrow(state: GameState): void {
  const chunks = sortedChunks(state);
  if (chunks.length === 0) return;
  const tries = Math.round(3 * (biomeRules(state).regrow ?? 1)); // sim-08 : forêt vorace
  for (let n = 0; n < tries; n++) {
    const c = chunks[Math.floor(rand(state) * chunks.length)];
    const { base, nb } = baseTrees(state, c);
    // forêt épuisée (moins du quart des arbres d'origine) : la repousse y est multipliée
    let nc = 0;
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      if (c.nodeKind[i] === NodeKind.Arbre && base.nodeKind[i] === NodeKind.Arbre) nc++;
    }
    for (let t = 0; t < (nc * 4 < nb ? 10 * REGROW_DEPLETED : 10); t++) {
      const i = Math.floor(rand(state) * CHUNK * CHUNK);
      if (base.nodeKind[i] !== NodeKind.Arbre || c.nodeKind[i] !== NodeKind.Aucun) continue;
      const x = c.cx * CHUNK + (i % CHUNK), y = c.cy * CHUNK + Math.floor(i / CHUNK);
      const k = tkey(x, y);
      if (state.tapis.has(k) || state.segments.has(k) || state.organAt.has(k)) continue;
      c.nodeKind[i] = NodeKind.Arbre;
      c.nodeAmount[i] = base.nodeAmount[i];
    }
  }
}
