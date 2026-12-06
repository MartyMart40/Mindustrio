/**
 * DRAPEAU DE RALLIEMENT : un point que le joueur pose sur la carte (un seul à la fois). Les créatures en posture
 * Chasse ou Assaut, sans ennemi à portée immédiate, y convergent et attaquent tout ce qui est hostile dans le
 * rayon RALLIEMENT.radius (humains, avant-postes, bastions, forteresses). Garde et Patrouille des lignes l'ignorent ;
 * le repli des blessés reste prioritaire (voir combat.ts).
 */
import { RALLIEMENT } from '../content/content';
import type { CmdResult, GameState, Pt } from './types';

/** Un drapeau est sain si ses deux coordonnées sont des entiers finis. */
export function ralliementSain(p: unknown): p is Pt {
  const q = p as Pt | null;
  return q !== null && typeof q === 'object' && Number.isInteger(q.x) && Number.isInteger(q.y);
}

/** Commande 'ralliement' : `pt` pose ou déplace le drapeau, `null` le lève. */
export function setRalliement(state: GameState, pt: Pt | null): CmdResult {
  if (pt === null) {
    if (state.ralliement === undefined) return { ok: false, reason: 'Aucun drapeau à lever.' };
    delete state.ralliement;
    return { ok: true };
  }
  if (!ralliementSain(pt)) return { ok: false, reason: 'Point de ralliement invalide.' };
  state.ralliement = { x: pt.x, y: pt.y };
  return { ok: true };
}

/** Centre du drapeau en coordonnées de monde (milieu de la tuile), ou null. */
export function centreRalliement(state: GameState): Pt | null {
  const r = state.ralliement;
  return r === undefined ? null : { x: r.x + 0.5, y: r.y + 0.5 };
}

/** Rayon d'effet (tuiles). */
export const RAYON_RALLIEMENT = RALLIEMENT.radius;
