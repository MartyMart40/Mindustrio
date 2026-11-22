/**
 * ÉVOLUTION et CERVEAU : achats dans l'arbre, stades, digestion lente du cerveau,
 * régénération, dégâts au cerveau.
 * (ébauche : signatures du contrat, à implémenter)
 */
import type { CmdResult, Cost, GameState } from './types';

/** Coût courant d'une évolution (tient compte du niveau pour les répétables). */
export function evolutionCost(state: GameState, id: string): Cost {
  throw new Error('à implémenter');
}

export function canEvolve(state: GameState, id: string): CmdResult {
  throw new Error('à implémenter');
}

export function evolve(state: GameState, id: string): CmdResult {
  throw new Error('à implémenter');
}

/** Dégâts au cerveau-mère (événement 'cerveauTouche', limité à un par seconde). */
export function damageBrain(state: GameState, dmg: number): void {
  throw new Error('à implémenter');
}

/** Digestion lente du minerai brut en stock, régénération du cerveau. */
export function tickBrain(state: GameState): void {
  throw new Error('à implémenter');
}
