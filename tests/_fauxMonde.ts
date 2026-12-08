/**
 * Faux monde et faux combat pour les tests des tentacules, organes et évolutions :
 * terrain et nœuds en mémoire, état construit à la main.
 */
import { BASE_MODS, BRAIN, PALIERS_V } from '../src/content/content';
import { emptyStock } from '../src/sim/stock';
import type { Creature, CreatureId, GameState } from '../src/sim/types';
import { NodeKind, Terrain, tkey } from '../src/sim/types';

const terrain = new Map<number, Terrain>();
const nodes = new Map<number, { kind: NodeKind; amount: number }>();

export function resetWorld(): void { terrain.clear(); nodes.clear(); }
export function setTerrain(x: number, y: number, t: Terrain): void { terrain.set(tkey(x, y), t); }
export function setNode(x: number, y: number, kind: NodeKind, amount: number): void {
  nodes.set(tkey(x, y), { kind, amount });
}

// --- même interface que src/sim/world.ts
export function terrainAt(_s: GameState, x: number, y: number): Terrain {
  return terrain.get(tkey(x, y)) ?? Terrain.Sol;
}
export function nodeAt(_s: GameState, x: number, y: number): { kind: NodeKind; amount: number } | null {
  const n = nodes.get(tkey(x, y));
  return n ? { kind: n.kind, amount: n.amount } : null;
}
export function takeFromNode(state: GameState, x: number, y: number, amount: number): number {
  const n = nodes.get(tkey(x, y));
  if (!n) return 0;
  const got = Math.min(amount, n.amount);
  n.amount -= got;
  if (n.amount <= 0) {
    nodes.delete(tkey(x, y));
    state.events.push({ type: 'epuise', x, y, kind: n.kind });
  }
  return got;
}
export function ensureArea(): void {}
export function tickWorld(): void {}
export function generateChunk(): never { throw new Error('faux monde'); }
export function getChunk(): never { throw new Error('faux monde'); }
export function planetTargets(): never[] { return []; }

// --- même interface que src/sim/combat.ts
export function spawnCreature(state: GameState, type: CreatureId, x: number, y: number): Creature {
  const c: Creature = { id: state.nextId++, type, x, y, hp: 10, maxHp: 10, cooldown: 0, target: 0 };
  state.creatures.set(c.id, c);
  return c;
}
export function spawnHuman(): never { throw new Error('faux combat'); }
export function tickCombat(): void {}

/** État vide, cerveau en (0,0), construit sans createGame. */
export function makeState(biomasse = 1000): GameState {
  const state: GameState = {
    version: 1, seed: 1, tick: 0, rng: 1, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: BRAIN.hp, maxHp: BRAIN.hp, digest: 0, r: 1 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: true,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: 99999, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    sites: [], boons: [], paliers: [], calmBonus: 1, paliersV: PALIERS_V,
    events: [], fx: [], gameOver: false,
  };
  state.stock.biomasse = biomasse;
  return state;
}
