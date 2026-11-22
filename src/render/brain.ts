/**
 * Taille du cerveau-mère, lue dans l'état et les données avec des replis :
 * le cerveau grandit à chaque stade (rayon 1 = 3x3 tuiles, 2 = 5x5, ...).
 */
import { BRAIN, ORGANS } from '../content/content';
import { sectorRadius } from '../sim/organs';
import { brainRadius, maxRoots, rootCount } from '../sim/tentacles';
import type { GameState } from '../sim/types';

export interface BrainSize { r: number; roots: number; hp: number; tapis: number; lash: number }

/** Données de taille d'un stade, ou null si le contenu n'en définit pas. */
export function brainSize(stage: number): BrainSize | null {
  const sizes = (BRAIN as unknown as { sizes?: Record<number, Partial<BrainSize> | undefined> }).sizes;
  const s = sizes ? sizes[stage] : undefined;
  if (!s) return null;
  return {
    r: s.r ?? 1, roots: s.roots ?? 0, hp: s.hp ?? BRAIN.hp,
    tapis: s.tapis ?? 0, lash: s.lash ?? BRAIN.lash.range,
  };
}

/** Rayon du cerveau en tuiles (1 = 3x3). */
export function brainR(state: GameState): number {
  const r = brainRadius(state);
  return typeof r === 'number' && r >= 1 ? r : 1;
}

/** Portée du fouet du cerveau au stade courant. */
export function lashRange(state: GameState): number {
  return brainSize(state.evo.stage)?.lash ?? BRAIN.lash.range;
}

export { maxRoots, rootCount };

/** Rayon effectif du secteur d'un nodule, en tuiles. */
export function noduleSector(state: GameState): number {
  const r = sectorRadius(state);
  return typeof r === 'number' && r > 0 ? r : 0;
}

/** Rayon du secteur d'un organe qui en a un (nodule, nid de larves), 0 sinon. */
export function organSector(state: GameState, type: string): number {
  if (type === 'nodule') return noduleSector(state);
  const def = (ORGANS as unknown as Record<string, { sector?: number } | undefined>)[type];
  if (!def || !def.sector) return 0;
  const k = (state.evo.mods as unknown as { sector?: number }).sector;
  return def.sector * (typeof k === 'number' && k > 0 ? k : 1);
}
