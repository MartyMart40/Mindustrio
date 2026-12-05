/**
 * Grands moments à l'écran : logique pure (sans canvas) du liseré d'assaut, de la lueur et de l'onde
 * de passage de stade. Juice les dessine ; les tests vérifient ces courbes.
 */

/** Durée du liseré rouge au début d'un assaut, en secondes. */
export const LISERE_DUREE = 4.5;
/** Durée de la lueur du cerveau au passage de stade, en secondes. */
export const LUEUR_DUREE = 1.6;
/** Portée maximale de l'onde de stade, en tuiles. */
export const ONDE_PORTEE = 28;

/**
 * Intensité du liseré (0 à 1) `age` secondes après le début. Version sobre (mouvement réduit,
 * Effets réduits) : simple fondu sans pulsation.
 */
export function lisereAlpha(age: number, sobre: boolean, duree = LISERE_DUREE): number {
  if (!(age >= 0) || age >= duree) return 0;
  const t = age / duree;
  const fondu = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.4);
  if (sobre) return Math.max(0, Math.min(1, fondu * 0.7));
  const pouls = 0.62 + 0.38 * Math.sin(age * 7.5);
  return Math.max(0, Math.min(1, fondu * pouls));
}

export interface PoidsBords { haut: number; bas: number; gauche: number; droite: number }

/** Poids (0 à 1) de chaque bord de l'écran pour une direction en radians (0 = est, y vers le bas). */
export function poidsBords(dir: number): PoidsBords {
  const c = Math.cos(dir), s = Math.sin(dir);
  return { droite: Math.max(0, c), bas: Math.max(0, s), gauche: Math.max(0, -c), haut: Math.max(0, -s) };
}

/** Lueur (0 à 1) du cerveau `age` secondes après le passage de stade : montée rapide, descente douce. */
export function lueurAlpha(age: number, duree = LUEUR_DUREE): number {
  if (!(age >= 0) || age >= duree) return 0;
  const t = age / duree;
  return t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 2);
}

/** Rayon (tuiles) de l'onde de stade après `age` secondes, ralentissant vers sa portée. */
export function ondeRayon(age: number, duree: number, portee = ONDE_PORTEE): number {
  if (!(age >= 0)) return 0;
  const t = Math.min(1, age / duree);
  return portee * (1 - (1 - t) * (1 - t));
}

/** Couleur de l'onde selon le stade (1 à 4 et au-delà). */
export const COULEURS_STADE = ['#ff8fc0', '#ffd96a', '#9fd0ff', '#b98cff', '#d6ff6a'];
export function couleurStade(stade: number): string {
  const i = Math.max(0, Math.min(COULEURS_STADE.length - 1, Math.floor(stade) - 1));
  return COULEURS_STADE[i];
}
