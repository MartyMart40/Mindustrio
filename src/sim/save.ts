import type { GameState } from './types';
import { rebuildDerived } from './tentacles';

export const SAVE_VERSION = 1;

/** Sérialise l'état complet en texte JSON. */
export function serialize(state: GameState): string {
  return JSON.stringify(state, (_k, v) => {
    if (v instanceof Map) return { __t: 'Map', v: [...v.entries()] };
    if (v instanceof Set) return { __t: 'Set', v: [...v.values()] };
    if (v instanceof Uint8Array) return { __t: 'U8', v: Array.from(v) };
    if (v instanceof Uint16Array) return { __t: 'U16', v: Array.from(v) };
    return v;
  });
}

/** Reconstruit un état à partir du texte produit par serialize. Lance une erreur si invalide. */
export function deserialize(text: string): GameState {
  const state = JSON.parse(text, (_k, v) => {
    if (v && typeof v === 'object' && '__t' in v) {
      if (v.__t === 'Map') return new Map(v.v);
      if (v.__t === 'Set') return new Set(v.v);
      if (v.__t === 'U8') return Uint8Array.from(v.v);
      if (v.__t === 'U16') return Uint16Array.from(v.v);
    }
    return v;
  }) as GameState;
  if (!state || state.version !== SAVE_VERSION) throw new Error('Sauvegarde incompatible');
  state.events = [];
  state.fx = [];
  rebuildDerived(state);
  return state;
}
