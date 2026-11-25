import { BASE_MODS } from '../content/content';
import { seedTargets } from './scale';
import { emptyStock } from './stock';
import type { Chunk, GameState } from './types';
import { growBrain, rebuildDerived } from './tentacles';
import { generateChunk, planetTargets } from './world';

export const SAVE_VERSION = 1;

/**
 * Sérialise l'état complet en texte JSON. Les morceaux ne sont pas stockés en
 * entier : on les régénère depuis la graine et on ne garde que les nœuds entamés.
 */
export function serialize(state: GameState): string {
  const chunks: [number, number, number[]][] = [];
  for (const c of state.chunks.values()) {
    const base = generateChunk(state.seed, c.cx, c.cy, state.planet);
    const diff: number[] = [];
    for (let i = 0; i < c.nodeAmount.length; i++)
      if (c.nodeAmount[i] !== base.nodeAmount[i] || c.nodeKind[i] !== base.nodeKind[i]) diff.push(i, c.nodeAmount[i]);
    chunks.push([c.cx, c.cy, diff]);
  }
  return JSON.stringify({ ...state, chunks, tapis: 0, organAt: 0, events: [], fx: [] }, (_k, v) => {
    if (v instanceof Map) return { __t: 'Map', v: [...v.entries()] };
    if (v instanceof Set) return { __t: 'Set', v: [...v.values()] };
    return v;
  });
}

/** Reconstruit un état à partir du texte produit par serialize. Lance une erreur si invalide. */
export function deserialize(text: string): GameState {
  const raw = JSON.parse(text, (_k, v) => {
    if (v && typeof v === 'object' && '__t' in v) {
      if (v.__t === 'Map') return new Map(v.v);
      if (v.__t === 'Set') return new Set(v.v);
    }
    return v;
  });
  if (!raw || raw.version !== SAVE_VERSION) throw new Error('Sauvegarde incompatible');
  const chunks = new Map<string, Chunk>();
  for (const [cx, cy, diff] of raw.chunks as [number, number, number[]][]) {
    const c = generateChunk(raw.seed, cx, cy, raw.planet ?? 1);
    for (let i = 0; i < diff.length; i += 2) {
      c.nodeAmount[diff[i]] = diff[i + 1];
      if (diff[i + 1] === 0) c.nodeKind[diff[i]] = 0;
    }
    chunks.set(cx + ',' + cy, c);
  }
  const state = raw as GameState;
  state.chunks = chunks;
  state.tapis = new Set();
  state.organAt = new Map();
  state.events = [];
  state.fx = [];
  // anciennes sauvegardes : les champs ajoutés depuis prennent leur valeur par défaut
  state.stock = { ...emptyStock(), ...raw.stock };
  const stats = raw.stats ?? {};
  state.stats = {
    absorbed: { ...emptyStock(), ...stats.absorbed },
    produced: { ...emptyStock(), ...stats.produced },
    humansKilled: stats.humansKilled ?? 0,
    outpostsDestroyed: stats.outpostsDestroyed ?? 0,
    animalsEaten: stats.animalsEaten ?? 0,
    segmentsGrown: stats.segmentsGrown ?? 0,
  };
  state.evo.mods = { ...BASE_MODS, ...raw.evo.mods };
  state.planet = raw.planet ?? 1;
  state.difficulty = raw.difficulty ?? 'normal';
  state.genes = raw.genes ?? [];
  state.scars = raw.scars ?? [];
  state.conquered = raw.conquered ?? false;
  // sauvegarde d'avant la conquête : la planète reçoit ses bastions et sa forteresse
  if (raw.reprisal === undefined) { state.reprisal = 0; seedTargets(state, planetTargets(state.seed, state.planet)); }
  state.career = {
    planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0,
    ...raw.career,
  };
  // sauvegarde d'avant les organes de traitement sur le tapis : digesteurs et glandes greffés sur un
  // segment restent où ils sont et puisent désormais dans le stock (leur ancien tampon est oublié)
  for (const o of state.organs.values()) {
    const old = o as unknown as { buf?: unknown; pass?: unknown };
    delete old.buf; delete old.pass;
  }
  rebuildDerived(state);
  // sauvegarde d'avant la croissance du cerveau : il prend la taille de son stade
  if (raw.brain.r === undefined) {
    state.brain.r = 1;
    if (state.evo.stage > 1) growBrain(state);
  }
  return state;
}
