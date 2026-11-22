/**
 * COMBAT : tirs des organes de défense, créatures autonomes, humains, avant-postes.
 *
 * Les grilles spatiales ci-dessous sont des variables de module reconstruites à
 * chaque tic : elles ne font pas partie de l'état et n'ont aucune mémoire.
 */
import { BRAIN, CORPSE_BIOMASS, CREATURES, HUMANS, ORGANS, OUTPOST } from '../content/content';
import { damageBrain } from './evolution';
import { damageOrgan } from './organs';
import { rand } from './rng';
import { planetScale } from './scale';
import { canAfford, deliver, gain, pay } from './stock';
import { damageSegment } from './tentacles';
import type { Creature, CreatureId, Fx, GameState, Human, HumanId, Outpost, TargetRef } from './types';
import { TPS, tkey } from './types';

/** rayon de vision des humains (tuiles). */
const VISION = 7;
/** tics entre deux recherches de cible d'un humain. */
const RETARGET = 15;
/** tics entre deux recherches de cible d'une créature. */
const CREATURE_RETARGET = 10;
/** distance maximale à laquelle une créature part attaquer un avant-poste. */
const OUTPOST_SEEK = 90;
/** distance du point de ralliement des créatures, du côté annoncé de l'assaut. */
const RALLY_DIST = 12;
/** au-delà de ce nombre d'humains vivants, les avant-postes n'envoient plus de patrouille. */
const PATROL_HUMAN_CAP = 500;
/** demi-taille d'un avant-poste, ajoutée à la portée de mêlée des créatures. */
const OUTPOST_RADIUS = 0.7;
const PUSH = 0.04;
const GOLDEN = 2.399963229728653;

// ---------------------------------------------------------------- apparition
export function spawnCreature(state: GameState, type: CreatureId, x: number, y: number): Creature {
  const hp = Math.round(CREATURES[type].hp * state.evo.mods.creatureHp);
  const c: Creature = { id: state.nextId++, type, x, y, hp, maxHp: hp, cooldown: 0, target: 0 };
  state.creatures.set(c.id, c);
  return c;
}

export function spawnHuman(state: GameState, type: HumanId, x: number, y: number): Human {
  const hp = Math.round(HUMANS[type].hp * planetScale(state).enemy);
  const id = state.nextId++;
  // la première recherche de cible est décalée selon l'id pour étaler le travail
  const h: Human = { id, type, x, y, hp, maxHp: hp, cooldown: 0, retarget: 1 + (id % RETARGET), target: null };
  state.humans.set(id, h);
  return h;
}

// ---------------------------------------------------------------- grille spatiale
const CELL = 4;
type Mobile = { x: number; y: number; hp: number };
type Grid<T> = Map<number, T[]>;

function buildGrid<T extends Mobile>(items: Iterable<T>): Grid<T> {
  const g: Grid<T> = new Map();
  for (const it of items) {
    const k = tkey(Math.floor(it.x / CELL), Math.floor(it.y / CELL));
    const cell = g.get(k);
    if (cell) cell.push(it); else g.set(k, [it]);
  }
  return g;
}

/** Appelle fn pour chaque élément vivant à moins de r de (x,y), avec la distance au carré. */
function within<T extends Mobile>(grid: Grid<T>, x: number, y: number, r: number, fn: (t: T, d2: number) => void): void {
  if (grid.size === 0) return;
  const r2 = r * r;
  const cx0 = Math.floor((x - r) / CELL), cx1 = Math.floor((x + r) / CELL);
  const cy0 = Math.floor((y - r) / CELL), cy1 = Math.floor((y + r) / CELL);
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const cell = grid.get(tkey(cx, cy));
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const t = cell[i];
        if (t.hp <= 0) continue;
        const dx = t.x - x, dy = t.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) fn(t, d2);
      }
    }
  }
}

function nearest<T extends Mobile>(grid: Grid<T>, x: number, y: number, r: number, ok?: (t: T) => boolean): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  within(grid, x, y, r, (t, d2) => {
    if (d2 < bestD && (!ok || ok(t))) { bestD = d2; best = t; }
  });
  return best;
}

let hGrid: Grid<Human> = new Map();
let cGrid: Grid<Creature> = new Map();
let groundHumans: Human[] = [];

const isGround = (h: Human): boolean => !HUMANS[h.type].flying;
const isAir = (h: Human): boolean => HUMANS[h.type].flying;

function fx(state: GameState, kind: Fx['kind'], x1: number, y1: number, x2: number, y2: number, ttl: number, humain: boolean): void {
  state.fx.push({ kind, x1, y1, x2, y2, ttl, humain });
}

/** Écarte légèrement une unité de celle qui occupe déjà sa demi-tuile. */
function separate(occ: Map<number, Mobile>, u: Mobile, id: number, state: GameState, ground: boolean): void {
  const k = tkey(Math.floor(u.x * 2), Math.floor(u.y * 2));
  const o = occ.get(k);
  if (!o) { occ.set(k, u); return; }
  let dx = u.x - o.x, dy = u.y - o.y;
  let d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-4) { const a = id * GOLDEN; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
  const nx = u.x + (dx / d) * PUSH, ny = u.y + (dy / d) * PUSH;
  if (ground && blockerAt(state, nx, ny, u.x, u.y) !== 0) return;
  u.x = nx; u.y = ny;
}

/** Id de la paroi qui empêche d'entrer sur la tuile de (nx,ny) depuis (x,y), ou 0. */
function blockerAt(state: GameState, nx: number, ny: number, x: number, y: number): number {
  const tx = Math.floor(nx), ty = Math.floor(ny);
  if (tx === Math.floor(x) && ty === Math.floor(y)) return 0;
  const id = state.organAt.get(tkey(tx, ty));
  if (!id) return 0;
  const o = state.organs.get(id);
  return o && ORGANS[o.type].blocks ? id : 0;
}

// ---------------------------------------------------------------- organes de défense
function tickDefense(state: GameState): void {
  const mult = state.evo.mods.organDamage;
  const reach = state.evo.mods.organRange;
  // le cerveau-mère fouette lui-même ce qui s'approche (hors état de vol)
  const b = state.brain;
  if ((b.lash ?? 0) > 0) b.lash = (b.lash ?? 0) - 1;
  else {
    const size = BRAIN.sizes[state.evo.stage] ?? BRAIN.sizes[1];
    const t = nearest(hGrid, b.x + 0.5, b.y + 0.5, size.lash, isGround);
    if (t) {
      t.hp -= BRAIN.lash.damage * mult * state.evo.mods.lash;
      fx(state, 'morsure', b.x + 0.5, b.y + 0.5, t.x, t.y, 6, false);
      b.lash = BRAIN.lash.cooldown;
    } else b.lash = 4;
  }
  for (const o of state.organs.values()) {
    const def = ORGANS[o.type];
    if (!def.range || !def.damage) continue;
    if (!o.connected || o.building !== 0) continue;
    if (o.cooldown > 0) { o.cooldown--; continue; }
    if (def.ammo && !canAfford(state, def.ammo)) continue;
    const ox = o.x + 0.5, oy = o.y + 0.5;
    const hitG = !!def.hitsGround, hitA = !!def.hitsAir;
    const t = nearest(hGrid, ox, oy, def.range * reach, hitG && hitA ? undefined : hitG ? isGround : isAir);
    if (!t) { o.cooldown = 3; continue; } // rien en vue : on ne cherche pas à chaque tic
    if (def.ammo) pay(state, def.ammo);
    const dmg = def.damage * mult;
    if (def.splash) {
      within(hGrid, t.x, t.y, def.splash, (h) => { if (isGround(h)) h.hp -= dmg; });
      if (isAir(t)) t.hp -= dmg;
      fx(state, 'acide', ox, oy, t.x, t.y, 10, false);
    } else {
      t.hp -= dmg;
      fx(state, 'tir', ox, oy, t.x, t.y, 6, false);
    }
    o.cooldown = def.cooldown ?? 30;
  }
}

// ---------------------------------------------------------------- créatures
function tickCreatures(state: GameState): void {
  const mult = state.evo.mods.creatureDamage;
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const rx = bx + Math.cos(state.waves.dir) * RALLY_DIST, ry = by + Math.sin(state.waves.dir) * RALLY_DIST;
  const occ = new Map<number, Mobile>();
  for (const c of state.creatures.values()) {
    if (c.hp <= 0) continue;
    const def = CREATURES[c.type];
    if (c.cooldown > 0) c.cooldown--;

    let h: Human | undefined = c.target ? state.humans.get(c.target) : undefined;
    if (h && (h.hp <= 0 || !isGround(h))) h = undefined;
    let op: Outpost | undefined = !h && c.target ? state.outposts.get(c.target) : undefined;
    if (op && op.hp <= 0) op = undefined;

    if ((!h && !op) || (state.tick + c.id) % CREATURE_RETARGET === 0) {
      h = undefined; op = undefined;
      let best = def.aggro * def.aggro;
      for (let i = 0; i < groundHumans.length; i++) {
        const g = groundHumans[i];
        if (g.hp <= 0) continue;
        const dx = g.x - c.x, dy = g.y - c.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < best) { best = d2; h = g; }
      }
      if (!h) {
        best = OUTPOST_SEEK * OUTPOST_SEEK;
        for (const p of state.outposts.values()) {
          if (p.hp <= 0) continue;
          const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < best) { best = d2; op = p; }
        }
      }
      c.target = h ? h.id : op ? op.id : 0;
    }

    let gx: number, gy: number, reach: number;
    if (h) { gx = h.x; gy = h.y; reach = def.range; }
    else if (op) { gx = op.x + 0.5; gy = op.y + 0.5; reach = def.range + OUTPOST_RADIUS; }
    else {
      // se poste du côté annoncé du prochain assaut, avec une dispersion propre à chacune
      const a = c.id * GOLDEN, r = 1 + (c.id % 5);
      gx = rx + Math.cos(a) * r; gy = ry + Math.sin(a) * r; reach = 0.3;
    }
    const dx = gx - c.x, dy = gy - c.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > reach) {
      const step = Math.min(def.speed / TPS, d - reach * 0.9);
      c.x += (dx / d) * step; c.y += (dy / d) * step;
    } else if (c.cooldown <= 0 && (h || op)) {
      const dmg = def.damage * mult;
      if (h) h.hp -= dmg; else if (op) op.hp -= dmg;
      c.cooldown = def.cooldown;
      fx(state, 'morsure', c.x, c.y, gx, gy, 6, false);
    }
    separate(occ, c, c.id, state, false);
  }
}

// ---------------------------------------------------------------- humains
/** Position et distance de la cible, écrites ici pour éviter des allocations. */
let tgX = 0, tgY = 0, tgD = 0;

/** Renseigne tgX/tgY/tgD pour la cible. Renvoie faux si elle n'existe plus. */
function locate(state: GameState, t: TargetRef, x: number, y: number): boolean {
  switch (t.kind) {
    case 'cerveau': {
      const b = state.brain, br = b.r ?? 1;
      tgX = Math.max(b.x - br, Math.min(x, b.x + br + 1));
      tgY = Math.max(b.y - br, Math.min(y, b.y + br + 1));
      break;
    }
    case 'segment': {
      const s = state.segments.get(t.key);
      if (!s) return false;
      tgX = s.x + 0.5; tgY = s.y + 0.5;
      break;
    }
    case 'organe': {
      const o = state.organs.get(t.id);
      if (!o) return false;
      tgX = o.x + 0.5; tgY = o.y + 0.5;
      break;
    }
    case 'creature': {
      const c = state.creatures.get(t.id);
      if (!c || c.hp <= 0) return false;
      tgX = c.x; tgY = c.y;
      break;
    }
  }
  const dx = tgX - x, dy = tgY - y;
  tgD = Math.sqrt(dx * dx + dy * dy);
  return true;
}

/** Chose attaquable la plus proche de (x,y) dans le rayon r, ou null. */
function findTarget(state: GameState, x: number, y: number, r: number): TargetRef | null {
  let best = r * r;
  let ref: TargetRef | null = null;

  const c = nearest(cGrid, x, y, r);
  if (c) {
    const dx = c.x - x, dy = c.y - y;
    best = dx * dx + dy * dy;
    ref = { kind: 'creature', id: c.id };
  }

  if (state.segments.size > 0 || state.organAt.size > 0) {
    const fx0 = Math.floor(x), fy0 = Math.floor(y);
    const n = Math.ceil(r);
    let organId = 0, segKey = -1;
    for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
      const dy = ty + 0.5 - y;
      const dy2 = dy * dy;
      if (dy2 >= best) continue;
      for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
        const dx = tx + 0.5 - x;
        const d2 = dx * dx + dy2;
        if (d2 >= best) continue;
        const k = tkey(tx, ty);
        const oid = state.organAt.get(k);
        if (oid) { best = d2; organId = oid; segKey = -1; continue; }
        if (state.segments.has(k)) { best = d2; segKey = k; organId = 0; }
      }
    }
    if (organId) ref = { kind: 'organe', id: organId };
    else if (segKey >= 0) ref = { kind: 'segment', key: segKey };
  }

  const b = state.brain, br = b.r ?? 1;
  const px = Math.max(b.x - br, Math.min(x, b.x + br + 1)) - x;
  const py = Math.max(b.y - br, Math.min(y, b.y + br + 1)) - y;
  if (px * px + py * py < best) ref = { kind: 'cerveau' };
  return ref;
}

function strike(state: GameState, t: TargetRef, dmg: number, vs: number): void {
  switch (t.kind) {
    case 'cerveau': damageBrain(state, dmg); break;
    case 'segment': damageSegment(state, t.key, dmg * vs); break;
    case 'organe': damageOrgan(state, t.id, dmg * vs); break;
    case 'creature': {
      const c = state.creatures.get(t.id);
      if (c) c.hp -= dmg;
      break;
    }
  }
}

function tickHumans(state: GameState): void {
  const enemy = planetScale(state).enemy;
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const occ = new Map<number, Mobile>();
  for (const h of state.humans.values()) {
    if (h.hp <= 0) continue;
    const def = HUMANS[h.type];
    if (h.cooldown > 0) h.cooldown--;

    if (h.target && !locate(state, h.target, h.x, h.y)) { h.target = null; h.retarget = 0; }
    if (--h.retarget <= 0) {
      h.retarget = RETARGET;
      h.target = findTarget(state, h.x, h.y, VISION);
    }

    let gx = bx, gy = by, inRange = false;
    if (h.target && locate(state, h.target, h.x, h.y)) {
      gx = tgX; gy = tgY;
      inRange = tgD <= def.range;
    }

    if (inRange && h.target) {
      if (h.cooldown <= 0) {
        h.cooldown = def.cooldown;
        fx(state, h.type === 'incinerateur' ? 'flamme' : 'tir', h.x, h.y, gx, gy, 6, true);
        strike(state, h.target, def.damage * enemy, def.vsStructure);
      }
    } else {
      const dx = gx - h.x, dy = gy - h.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1e-6) {
        const step = Math.min(def.speed / TPS, d);
        const nx = h.x + (dx / d) * step, ny = h.y + (dy / d) * step;
        const wall = def.flying ? 0 : blockerAt(state, nx, ny, h.x, h.y);
        if (wall) {
          // une paroi barre le passage : on s'en prend à elle
          if (!h.target || h.target.kind !== 'organe' || h.target.id !== wall) h.target = { kind: 'organe', id: wall };
        } else { h.x = nx; h.y = ny; }
      }
    }
    separate(occ, h, h.id, state, !def.flying);
  }
}

// ---------------------------------------------------------------- avant-postes
/** Vrai si le cerveau ou un segment relié est à moins de `range` de (x,y). */
function infestationNear(state: GameState, x: number, y: number, range: number): boolean {
  const r2 = range * range;
  let dx = state.brain.x + 0.5 - x, dy = state.brain.y + 0.5 - y;
  const reach = range + (state.brain.r ?? 1);
  if (dx * dx + dy * dy < reach * reach) return true;
  for (const s of state.segments.values()) {
    if (!s.connected) continue;
    dx = s.x + 0.5 - x; dy = s.y + 0.5 - y;
    if (dx * dx + dy * dy < r2) return true;
  }
  return false;
}

function tickOutposts(state: GameState): void {
  for (const p of state.outposts.values()) {
    if (p.hp <= 0) continue;
    const px = p.x + 0.5, py = p.y + 0.5;

    if (p.cooldown > 0) p.cooldown--;
    else {
      p.cooldown = OUTPOST.cooldown;
      const c = nearest(cGrid, px, py, OUTPOST.range);
      if (c) {
        c.hp -= OUTPOST.damage;
        fx(state, 'tir', px, py, c.x, c.y, 6, true);
      } else {
        const t = findStructure(state, px, py, OUTPOST.range);
        if (t && locate(state, t, px, py)) {
          fx(state, 'tir', px, py, tgX, tgY, 6, true);
          strike(state, t, OUTPOST.damage, 1);
        }
      }
    }

    if (--p.spawnTimer <= 0) {
      p.spawnTimer = OUTPOST.patrolTicks;
      if (state.waves.number >= OUTPOST.patrolFromWave && state.humans.size < PATROL_HUMAN_CAP && infestationNear(state, px, py, OUTPOST.patrolRange)) {
        const n = 2 + 2 * p.level;
        const burners = p.level >= 2 ? Math.min(n - 1, p.level - 1) : 0;
        for (let i = 0; i < n; i++) {
          const a = rand(state) * Math.PI * 2, r = 1.5 + rand(state) * 2;
          spawnHuman(state, i < burners ? 'incinerateur' : 'soldat', px + Math.cos(a) * r, py + Math.sin(a) * r);
        }
      }
    }
  }
}

/** Organe ou segment le plus proche dans le rayon (pour les avant-postes). */
function findStructure(state: GameState, x: number, y: number, r: number): TargetRef | null {
  if (state.segments.size === 0 && state.organAt.size === 0) return null;
  let best = r * r;
  let ref: TargetRef | null = null;
  const fx0 = Math.floor(x), fy0 = Math.floor(y), n = Math.ceil(r);
  for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
    for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
      const dx = tx + 0.5 - x, dy = ty + 0.5 - y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= best) continue;
      const k = tkey(tx, ty);
      const oid = state.organAt.get(k);
      if (oid) { best = d2; ref = { kind: 'organe', id: oid }; }
      else if (state.segments.has(k)) { best = d2; ref = { kind: 'segment', key: k }; }
    }
  }
  return ref;
}

// ---------------------------------------------------------------- morts
function cleanup(state: GameState): void {
  for (const h of state.humans.values()) {
    if (h.hp > 0) continue;
    state.humans.delete(h.id);
    state.stats.humansKilled++;
    fx(state, 'mort', h.x, h.y, h.x, h.y, 12, true);
    // tombé sur le tapis vivant : la dépouille est digérée sur place
    if (state.tapis.has(tkey(Math.floor(h.x), Math.floor(h.y)))) {
      deliver(state, 'biomasse', HUMANS[h.type].cost * CORPSE_BIOMASS);
    }
  }
  for (const c of state.creatures.values()) {
    if (c.hp > 0) continue;
    state.creatures.delete(c.id);
    fx(state, 'mort', c.x, c.y, c.x, c.y, 12, false);
  }
  for (const p of state.outposts.values()) {
    if (p.hp > 0) continue;
    state.outposts.delete(p.id);
    gain(state, OUTPOST.loot, p.level);
    state.stats.outpostsDestroyed++;
    state.events.push({ type: 'avantPosteDetruit', x: p.x, y: p.y });
    fx(state, 'mort', p.x + 0.5, p.y + 0.5, p.x + 0.5, p.y + 0.5, 20, true);
  }
}

// ---------------------------------------------------------------- tic
export function tickCombat(state: GameState): void {
  hGrid = buildGrid(state.humans.values());
  cGrid = buildGrid(state.creatures.values());
  groundHumans = [];
  for (const h of state.humans.values()) if (isGround(h)) groundHumans.push(h);

  tickDefense(state);
  tickCreatures(state);
  tickHumans(state);
  tickOutposts(state);
  cleanup(state);

  // rien ne doit survivre au tic hors de l'état
  hGrid = new Map(); cGrid = new Map(); groundHumans = [];
}
