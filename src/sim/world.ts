/**
 * MONDE : génération des morceaux, terrain, nœuds de ressources, faune, avant-postes.
 * (ébauche : signatures du contrat, à implémenter)
 */
import type { Chunk, GameState } from './types';
import { NodeKind, Terrain } from './types';

/**
 * Génère les données PURES d'un morceau (terrain + nœuds) à partir de la graine.
 * Aucun état, aucun effet de bord : le rendu s'en sert aussi pour dessiner les
 * morceaux que la simulation n'a pas encore chargés.
 */
export function generateChunk(seed: number, cx: number, cy: number): Chunk {
  throw new Error('à implémenter');
}

/** Renvoie le morceau de l'état, en le chargeant au besoin (voir ensureArea). */
export function getChunk(state: GameState, cx: number, cy: number): Chunk {
  throw new Error('à implémenter');
}

/**
 * Charge dans l'état tous les morceaux qui touchent le carré de rayon `radius`
 * autour de (x,y). Au premier chargement d'un morceau, y fait apparaître sa
 * faune et son avant-poste éventuel (déterministes selon graine + cx,cy).
 */
export function ensureArea(state: GameState, x: number, y: number, radius: number): void {
  throw new Error('à implémenter');
}

export function terrainAt(state: GameState, x: number, y: number): Terrain {
  throw new Error('à implémenter');
}

/** Nœud de ressource sur la tuile, ou null. */
export function nodeAt(state: GameState, x: number, y: number): { kind: NodeKind; amount: number } | null {
  throw new Error('à implémenter');
}

/**
 * Retire jusqu'à `amount` unités du nœud de la tuile. Renvoie la quantité retirée.
 * Quand le nœud tombe à 0 : il disparaît et un événement 'epuise' est émis.
 */
export function takeFromNode(state: GameState, x: number, y: number, amount: number): number {
  throw new Error('à implémenter');
}

/** Faune : errance, fuite, repeuplement lent loin de l'infestation. */
export function tickWorld(state: GameState): void {
  throw new Error('à implémenter');
}
