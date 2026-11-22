/**
 * Échelle d'une planète : difficulté choisie × numéro de planète. Fichier léger (aucune
 * dépendance vers les autres systèmes) pour que combat.ts et waves.ts puissent le lire.
 */
import { DIFFICULTIES, PLANET_STEP } from '../content/content';
import type { GameState } from './types';

/** Multiplicateur de richesse du sol d'une planète (pur : sert aussi à generateChunk). */
export function planetRichness(planet: number): number {
  return 1 + PLANET_STEP.richness * (Math.max(1, planet) - 1);
}

/** enemy : vie et dégâts des humains ; budget : taille des assauts ; richness : quantités des nœuds. */
export function planetScale(state: GameState): { enemy: number; budget: number; richness: number } {
  const d = DIFFICULTIES[state.difficulty] ?? DIFFICULTIES.normal;
  const n = Math.max(1, state.planet ?? 1) - 1;
  return {
    enemy: d.enemy * (1 + PLANET_STEP.enemy * n),
    budget: d.budget * (1 + PLANET_STEP.budget * n),
    richness: planetRichness(state.planet ?? 1),
  };
}
