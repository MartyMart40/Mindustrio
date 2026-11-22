/**
 * COMBAT : tirs des organes de défense, créatures autonomes, humains, avant-postes.
 * (ébauche : signatures du contrat, à implémenter)
 */
import type { Creature, CreatureId, GameState, Human, HumanId } from './types';

export function spawnCreature(state: GameState, type: CreatureId, x: number, y: number): Creature {
  throw new Error('à implémenter');
}

export function spawnHuman(state: GameState, type: HumanId, x: number, y: number): Human {
  throw new Error('à implémenter');
}

export function tickCombat(state: GameState): void {
  throw new Error('à implémenter');
}
