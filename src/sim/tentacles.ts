/**
 * TENTACULES : tracé, pousse, enracinement, absorption, circulation des paquets,
 * grossissement, coupures, tapis vivant.
 * (ébauche : signatures du contrat, à implémenter)
 */
import type { CmdResult, GameState, GrowthPlan, Pt } from './types';

/** Vrai si (x,y) fait partie des 3x3 tuiles du cerveau-mère. */
export function isBrainTile(state: GameState, x: number, y: number): boolean {
  return Math.abs(x - state.brain.x) <= 1 && Math.abs(y - state.brain.y) <= 1;
}

/**
 * Aperçu PUR (ne modifie rien) d'un tracé de `from` à `to`.
 * `from` doit être une tuile du cerveau ou un segment relié existant.
 * Le chemin évite ce qui est infranchissable et s'arrête au besoin avant `to`.
 */
export function planGrowth(state: GameState, from: Pt, to: Pt): GrowthPlan {
  throw new Error('à implémenter');
}

/** Lance la pousse (paie le coût). */
export function startGrowth(state: GameState, from: Pt, to: Pt): CmdResult {
  throw new Error('à implémenter');
}

/** Retire ce qui se trouve sur la tuile : organe, sinon segment (et tout son sous-arbre). */
export function removeAt(state: GameState, x: number, y: number): CmdResult {
  throw new Error('à implémenter');
}

/** Inflige des dégâts à un segment. S'il meurt : coupure, événement 'coupe', dirty. */
export function damageSegment(state: GameState, key: number, dmg: number): void {
  throw new Error('à implémenter');
}

/** Pousse, absorption, circulation, grossissement, dépérissement des segments coupés. */
export function tickTentacles(state: GameState): void {
  throw new Error('à implémenter');
}

/**
 * Recalcule tout ce qui est dérivé : Segment.connected, state.tapis,
 * state.organAt, Organ.connected. Appelé après un chargement et quand dirty.
 */
export function rebuildDerived(state: GameState): void {
  throw new Error('à implémenter');
}
