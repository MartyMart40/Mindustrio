import type { GameState } from './types';

/** Générateur à graine (mulberry32) dont l'état vit dans GameState.rng. Renvoie [0,1). */
export function rand(state: GameState): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randRange = (s: GameState, a: number, b: number): number => a + rand(s) * (b - a);
export const randInt = (s: GameState, a: number, b: number): number => Math.floor(randRange(s, a, b + 1));

/** Hachage pur de coordonnées : sert à la génération du monde, sans état. Renvoie [0,1). */
export function hash2(seed: number, x: number, y: number): number {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
