/**
 * Aspect des tentacules selon la croissance de la colonie : logique pure (sans canvas).
 * Le renderer dessine les détails en lots (un seul chemin par style) dans le cache des textures
 * de morceau, donc le coût n'est payé qu'à la reconstruction d'un morceau.
 *
 * Stade 1 : lisses et fins. Stade 2 : anneaux. Stade 3 : écailles et épines discrètes au bord.
 * Stade 4 : veines lumineuses et petites excroissances. Les troncs (grosseur 3, qui portent le plus
 * de trafic) sont plus gros que les brindilles. Les évolutions à ronces font ressortir les épines.
 */

import type { MotifId } from './cosmetiques';

export type Texture = 'lisse' | 'anneaux' | 'ecailles' | 'veines';

/** Zoom (pixels par tuile) en dessous duquel les détails sont coupés : ils ne se verraient pas. */
export const ZOOM_DETAIL = 11;

/** Largeurs de base par grosseur 1..3 (tuiles), index 0 inutilisé. */
export const LARGEUR_BASE = [0, 0.27, 0.39, 0.52];

/** Facteur d'épaisseur par stade 1..4, index 0 inutilisé. */
const FACTEUR_STADE = [1, 1, 1.1, 1.2, 1.3];

/** Durée (secondes) pendant laquelle un segment neuf garde son bout vert tendre avant de durcir. */
export const DUREE_DURCISSEMENT = 2.4;

/** Ramène un stade quelconque dans 1..4. */
export function stadeTentacule(stade: number): number {
  if (!Number.isFinite(stade)) return 1;
  return Math.max(1, Math.min(4, Math.round(stade)));
}

/** Ramène une grosseur quelconque dans 1..3. */
export function grosseur(niveau: number): number {
  if (!Number.isFinite(niveau)) return 1;
  return Math.max(1, Math.min(3, Math.round(niveau)));
}

/** Facteur d'épaisseur du stade (1 au stade 1). */
export function facteurStade(stade: number): number {
  return FACTEUR_STADE[stadeTentacule(stade)];
}

/** Largeur (tuiles) d'un tentacule de grosseur `niveau` au stade `stade`. */
export function largeurTentacule(niveau: number, stade: number): number {
  return LARGEUR_BASE[grosseur(niveau)] * facteurStade(stade);
}

/** Vrai pour un tronc (grosseur 3) : plus gros que les brindilles et portant le trafic. */
export function estTronc(niveau: number): boolean {
  return grosseur(niveau) >= 3;
}

/** Texture du stade. */
export function textureStade(stade: number): Texture {
  const s = stadeTentacule(stade);
  return s === 1 ? 'lisse' : s === 2 ? 'anneaux' : s === 3 ? 'ecailles' : 'veines';
}

export interface EntreeStyle {
  stade: number;
  /** pixels de l'écran par tuile (zoom de la caméra) */
  zoom: number;
  /** qualité Moyenne ou Basse (ou cran adaptatif dégradé) */
  lowDetail: boolean;
  /** points de dégâts renvoyés par les ronces (mods.thorns), 0 sinon */
  ronces?: number;
  /** motif cosmétique choisi (Classique si absent) */
  motif?: MotifId;
}

export interface StyleTentacule {
  stade: number;
  texture: Texture;
  /** vrai : les détails de texture sont dessinés (zoom suffisant et qualité Haute) */
  detail: boolean;
  /** anneaux sombres en travers (stade 2) */
  anneaux: boolean;
  /** épines et écailles au bord (stade 3 et plus, ou ronces) */
  epines: boolean;
  /** veines lumineuses et excroissances (stade 4) */
  veines: boolean;
  /** motif cosmétique dessiné : Classique, ou celui choisi quand les détails sont visibles (sinon Classique) */
  motif: MotifId;
  /** clé entière du style : sert à invalider le cache des textures quand il change */
  cle: number;
}

const INDEX_MOTIF: Record<MotifId, number> = { classique: 0, annele: 1, epineux: 2, dore: 3, bio: 4 };

/** Style complet : ce qui se dessine selon le stade, le zoom, la qualité et les ronces. */
export function styleTentacule(e: EntreeStyle): StyleTentacule {
  const stade = stadeTentacule(e.stade);
  const detail = !e.lowDetail && e.zoom >= ZOOM_DETAIL;
  const ronces = (e.ronces || 0) > 0;
  const anneaux = detail && stade === 2;
  const epines = detail && (stade >= 3 || ronces);
  const veines = detail && stade >= 4;
  const motif: MotifId = detail && e.motif ? e.motif : 'classique';
  // le motif s'ajoute au-dessus des bits du stade (stade * 16 + drapeaux) : Classique garde la clé d'origine
  const cle = stade * 16 + (detail ? 8 : 0) + (anneaux ? 1 : 0) + (epines ? 2 : 0) + (veines ? 4 : 0) + INDEX_MOTIF[e.motif ?? 'classique'] * 256;
  return { stade, texture: textureStade(stade), detail, anneaux, epines, veines, motif, cle };
}

/** Fraction de vie 0..1 (1 si la vie maximale est inconnue). */
export function fractionVieSegment(hp: number, maxHp: number): number {
  if (!(maxHp > 0) || !Number.isFinite(hp)) return 1;
  return Math.max(0, Math.min(1, hp / maxHp));
}

/** Gravité de l'usure d'un segment : 0 au dessus de 80 % de vie, jusqu'à 1 près de la rupture. */
export function usure(hp: number, maxHp: number): number {
  const f = fractionVieSegment(hp, maxHp);
  if (f >= 0.8) return 0;
  return Math.min(1, (0.8 - f) / 0.7);
}

/** Opacité de l'assombrissement d'un segment abîmé (0 si intact). */
export function alphaAssombri(hp: number, maxHp: number): number {
  return usure(hp, maxHp) * 0.55;
}

/** Vrai si les entailles se dessinent : segment bien abîmé, gros plan, qualité Haute. */
export function entaillesVisibles(hp: number, maxHp: number, zoom: number, lowDetail: boolean): boolean {
  return !lowDetail && zoom >= ZOOM_DETAIL && usure(hp, maxHp) >= 0.35;
}

/**
 * Durcissement d'un segment neuf : 0 (bout vert tendre) à 1 (durci) selon son âge en secondes.
 * Une courbe douce : le vert reste net au début puis s'estompe.
 */
export function durcissement(age: number): number {
  if (!(age > 0)) return 0;
  if (age >= DUREE_DURCISSEMENT) return 1;
  const t = age / DUREE_DURCISSEMENT;
  return t * t * (3 - 2 * t);
}

/** Opacité du vert tendre d'un segment neuf (0,85 à la pousse, 0 une fois durci). */
export function alphaVert(age: number): number {
  return 0.85 * (1 - durcissement(age));
}
