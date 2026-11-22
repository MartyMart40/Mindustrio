/**
 * ASSAUTS : niveau d'alerte, minuterie, direction annoncée, composition, apparition.
 * (ébauche : signatures du contrat, à implémenter)
 */
import type { GameState, HumanId } from './types';

/** Niveau d'alerte courant, selon WAVES.alerte. Pur. */
export function computeAlerte(state: GameState): number {
  throw new Error('à implémenter');
}

/** Composition du prochain assaut pour l'alerte courante (aperçu pour l'interface). Pur. */
export function previewWave(state: GameState): Record<HumanId, number> {
  throw new Error('à implémenter');
}

export function tickWaves(state: GameState): void {
  throw new Error('à implémenter');
}
