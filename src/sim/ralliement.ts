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
/** Au-delà de ce rayon autour du drapeau, une proie qui n'est pas au contact ne détourne plus la créature ralliée. */
export const RAYON_POURSUITE = RALLIEMENT.radius + RALLIEMENT.poursuite;
/** Distance de la créature en deçà de laquelle une proie reste attaquée même loin du drapeau (ce qui est sur son chemin). */
export const RAYON_CONTACT = RALLIEMENT.contact;

/** Demi-taille d'une structure humaine (tuiles) : une structure compte dans le rayon dès que son bord y touche. */
export function rayonOutpostRalliement(p: { kind?: 'avant-poste' | 'bastion' | 'forteresse' }): number {
  return p.kind === 'forteresse' ? 2.2 : p.kind === 'bastion' ? 1.4 : 0.7;
}
