/**
 * ORGANES : pose, pousse de l'organe, digesteurs, couveuses, dégâts.
 * (les tirs des organes de défense sont dans combat.ts)
 * (ébauche : signatures du contrat, à implémenter)
 */
import type { CmdResult, GameState, OrganId } from './types';

/** Vérifie sans rien modifier : stade, coût, emplacement. */
export function canPlaceOrgan(state: GameState, organ: OrganId, x: number, y: number): CmdResult {
  throw new Error('à implémenter');
}

export function placeOrgan(state: GameState, organ: OrganId, x: number, y: number): CmdResult {
  throw new Error('à implémenter');
}

/** Inflige des dégâts à un organe ; le retire s'il meurt. */
export function damageOrgan(state: GameState, id: number, dmg: number): void {
  throw new Error('à implémenter');
}

/** Pousse des organes en construction, couveuses. */
export function tickOrgans(state: GameState): void {
  throw new Error('à implémenter');
}
