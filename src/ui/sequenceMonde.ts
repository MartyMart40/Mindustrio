/**
 * Séquence de passage d'une planète à l'autre (après une conquête, à l'essaimage) : logique pure du
 * chronométrage, sans DOM. La cinématique (cinematique.ts) la lit pour dessiner et pour savoir quand
 * changer de monde. Rien ici ne touche la simulation.
 *
 * Déroulé (secondes) : adieu (la planète conquise vue de loin se couvre de magenta), changement de
 * monde sous le noir, voyage, arrivée (nom et biome de la planète suivante), ouverture sur le jeu.
 */
export interface Chrono {
  /** le monde change ici, écran couvert */
  mid: number;
  /** le nom et le biome de la planète d'arrivée apparaissent */
  arrivee: number;
  /** l'écran se rouvre sur le nouveau monde */
  iris: number;
  /** fin de la séquence */
  fin: number;
}

/** Durée normale : 4,7 s, dans la fourchette 3 à 5 s voulue. */
export const CHRONO: Chrono = { mid: 1.9, arrivee: 3.2, iris: 4.0, fin: 4.7 };
/** Effets réduits : image fixe, sans voyage animé, plus courte. */
export const CHRONO_REDUIT: Chrono = { mid: 0.3, arrivee: 0.6, iris: 2.1, fin: 2.4 };
/** Un toucher avant ce délai est ignoré (le doigt qui vient de confirmer l'essaimage). */
export const TAP_DELAI = 0.35;

export const chrono = (reduit: boolean): Chrono => (reduit ? CHRONO_REDUIT : CHRONO);

const borne = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Avancement de la contamination magenta de la planète quittée (0 à 1), entre 0,3 s et 1,6 s. En réduit : déjà couverte. */
export function contamination(t: number, reduit: boolean): number {
  if (reduit) return 1;
  const p = borne((t - 0.3) / 1.3);
  return p * p * (3 - 2 * p);
}

/** Passage d'une étape à l'autre ; le toucher saute à l'étape suivante. */
export type Etape = 'adieu' | 'voyage' | 'arrivee' | 'fin';

export function etape(t: number, c: Chrono): Etape {
  if (t >= c.fin) return 'fin';
  if (t >= c.arrivee) return 'arrivee';
  if (t >= c.mid) return 'voyage';
  return 'adieu';
}

/**
 * Temps de la séquence après un toucher à l'instant t : null si le toucher est trop tôt (ignoré),
 * sinon l'arrivée (on voit le nom de la planète) puis, à un second toucher, l'ouverture sur le jeu.
 */
export function apresTap(t: number, c: Chrono): number | null {
  if (t < TAP_DELAI) return null;
  if (t < c.arrivee) return c.arrivee;
  if (t < c.iris) return c.iris;
  return null;
}

/**
 * Temps de la séquence après « Passer » (Échap, Espace, Entrée ou bouton) à l'instant t : null si c'est trop tôt
 * ou si l'ouverture est déjà en cours ; sinon l'ouverture sur le jeu. Le changement de monde (`mid`) n'est jamais
 * sauté : la boucle d'animation le fait toujours, une seule fois, dès que l'horloge l'a dépassé.
 */
export function apresPasser(t: number, c: Chrono): number | null {
  if (t < TAP_DELAI) return null;
  if (t < c.iris) return c.iris;
  return null;
}

/** Opacité du texte d'arrivée (fondu d'entrée, puis de sortie à l'ouverture). */
export function opaciteArrivee(t: number, c: Chrono): number {
  return borne((t - c.arrivee) / 0.5) * (1 - borne((t - c.iris + 0.1) / 0.4));
}
