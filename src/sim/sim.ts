/**
 * Orchestration de la simulation : création d'une partie, pas de simulation,
 * commandes du joueur. Chaque système vit dans son propre fichier.
 */
import { BASE_MODS, BRAIN } from '../content/content';
import { SAVE_VERSION } from './save';
import { emptyStock, gain } from './stock';
import type { CmdResult, Command, GameState } from './types';
import { TPS } from './types';
import { ensureArea, tickWorld } from './world';
import { rebuildDerived, removeAt, startGrowth, tickTentacles } from './tentacles';
import { placeOrgan, tickOrgans } from './organs';
import { evolve, tickBrain } from './evolution';
import { tickCombat } from './combat';
import { tickWaves } from './waves';
import { WAVES } from '../content/content';

export function createGame(seed: number): GameState {
  const state: GameState = {
    version: SAVE_VERSION, seed, tick: 0, rng: seed | 0, nextId: 1,
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: BRAIN.sizes[1].hp, maxHp: BRAIN.sizes[1].hp, digest: 0, r: BRAIN.sizes[1].r },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: true,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: WAVES.firstDelay, dir: 0, alerte: 0, queue: [], spawnTimer: 0 },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
  gain(state, BRAIN.startStock);
  ensureArea(state, 0, 0, 48);
  rebuildDerived(state);
  return state;
}

/** Avance la simulation d'un tic. Ordre fixe : il fait partie du contrat. */
export function tick(state: GameState): void {
  if (state.gameOver) return;
  state.tick++;
  tickWorld(state);
  tickTentacles(state);
  tickOrgans(state);
  tickBrain(state);
  tickCombat(state);
  tickWaves(state);
  for (let i = state.fx.length - 1; i >= 0; i--) if (--state.fx[i].ttl <= 0) state.fx.splice(i, 1);
  if (state.brain.hp <= 0 && !state.gameOver) {
    state.brain.hp = 0;
    state.gameOver = true;
    state.events.push({ type: 'defaite' });
  }
}

export function applyCommand(state: GameState, cmd: Command): CmdResult {
  if (state.gameOver) return { ok: false, reason: 'La partie est terminée.' };
  switch (cmd.type) {
    case 'pousser': return startGrowth(state, cmd.from, cmd.to);
    case 'organe': return placeOrgan(state, cmd.organ, cmd.x, cmd.y);
    case 'retirer': return removeAt(state, cmd.x, cmd.y);
    case 'evoluer': return evolve(state, cmd.id);
  }
}

export const seconds = (state: GameState): number => state.tick / TPS;
