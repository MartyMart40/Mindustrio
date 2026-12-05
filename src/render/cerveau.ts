/**
 * Forme du cerveau-mère selon son stade et sa vie : logique pure (sans canvas), lue par le renderer.
 * Les quantités sont continues (nombre flottant) pour que le passage d'un stade à l'autre se fasse en
 * douceur : le renderer affiche `Math.ceil(n)` éléments, le dernier avec une opacité proportionnelle.
 */

export const STADE_MIN = 1;
export const STADE_MAX = 4;

/** Durée (secondes) de la transition douce entre deux stades. */
export const DUREE_TRANSITION = 1.8;

/** Ramène un stade quelconque (flottant, NaN, hors bornes) dans [1, 4]. */
export function stadeValide(s: number): number {
  if (!Number.isFinite(s)) return STADE_MIN;
  return Math.max(STADE_MIN, Math.min(STADE_MAX, s));
}

/** Stade affiché : se rapproche du stade réel avec une courbe douce (jamais de saut). */
export function stadeAffiche(courant: number, cible: number, dt: number): number {
  const c = stadeValide(courant), t = stadeValide(cible);
  if (Math.abs(t - c) < 0.002) return t;
  // approche exponentielle : environ 95 % du chemin en DUREE_TRANSITION secondes
  const k = 1 - Math.exp(-Math.max(0, dt) * 3 / DUREE_TRANSITION);
  return c + (t - c) * k;
}

/** Interpolation linéaire entre les valeurs d'un tableau indexé par stade (index 0 = stade 1). */
function parStade(vals: readonly number[], stade: number): number {
  const s = stadeValide(stade) - 1;
  const i = Math.min(vals.length - 2, Math.floor(s));
  const f = s - i;
  return vals[i] + (vals[i + 1] - vals[i]) * f;
}

export interface FormeCerveau {
  /** sillons supplémentaires (circonvolutions) de chaque hémisphère */
  circonvolutions: number;
  /** veines lumineuses qui pulsent depuis le noyau */
  veines: number;
  /** excroissances sur le contour */
  excroissances: number;
  /** tentacules courts de la couronne (stade 4) */
  tentacules: number;
  /** fissures visibles (blessures) */
  fissures: number;
  /** opacité de la lueur rouge des blessures, de 0 à 0,55 */
  lueurRouge: number;
  /** intensité des veines (0 à 1) : plus vives aux gros stades */
  eclatVeines: number;
}

/** Fraction de vie de 0 à 1 (1 si la vie maximale est inconnue). */
export function fractionVie(hp: number, maxHp: number): number {
  if (!(maxHp > 0) || !Number.isFinite(hp)) return 1;
  return Math.max(0, Math.min(1, hp / maxHp));
}

/** Nombre de fissures selon la vie : aucune au-dessus de 70 %, jusqu'à 7 près de la mort. */
export function fissuresDeVie(frac: number): number {
  const f = Math.max(0, Math.min(1, frac));
  if (f >= 0.7) return 0;
  return Math.min(7, (0.7 - f) / 0.1);
}

/** Lueur rouge des blessures : naît sous 60 % de vie, atteint 0,55 à vie nulle. */
export function lueurDeVie(frac: number): number {
  const f = Math.max(0, Math.min(1, frac));
  if (f >= 0.6) return 0;
  return ((0.6 - f) / 0.6) * 0.55;
}

/** Forme du cerveau pour un stade (éventuellement flottant, en transition) et une fraction de vie. */
export function formeCerveau(stade: number, frac: number): FormeCerveau {
  const s = stadeValide(stade);
  return {
    circonvolutions: parStade([1, 3, 5, 8], s),
    veines: parStade([2, 4, 6, 9], s),
    excroissances: parStade([0, 3, 7, 12], s),
    // les tentacules courts n'apparaissent qu'à l'approche du stade 4
    tentacules: Math.max(0, parStade([0, 0, 0, 9], s)),
    fissures: fissuresDeVie(frac),
    lueurRouge: lueurDeVie(frac),
    eclatVeines: parStade([0.45, 0.6, 0.78, 1], s),
  };
}

/** Découpe une quantité continue en nombre d'éléments à dessiner et opacité du dernier. */
export function compteFondu(n: number): { n: number; frac: number } {
  if (!(n > 0)) return { n: 0, frac: 1 };
  const ent = Math.ceil(n - 1e-9);
  const frac = n - (ent - 1);
  return { n: ent, frac: Math.max(0, Math.min(1, frac)) };
}

/**
 * Vitesse du battement (radians par seconde) : plus lent pour un gros cerveau, nettement plus vive
 * pendant un assaut, irrégulière sous 35 % de vie (`irregulier` entre -1 et 1 vient de l'appelant).
 */
export function cadenceCerveau(k: number, assaut: boolean, frac: number, irregulier: number): number {
  let rate = 2.4 / Math.sqrt(Math.max(0.5, k));
  if (assaut) rate *= 1.8;
  if (frac < 0.35) rate *= 1.25 + 0.6 * irregulier;
  return rate;
}
