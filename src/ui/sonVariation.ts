/**
 * Variation des bruitages et limite de voix : calculs purs, sans DOM ni WebAudio.
 * Le hasard est fourni par l'appelant (Math.random côté interface), jamais par la simulation.
 */

/** amplitude de la variation de hauteur (+/- 5 %) et de volume (+/- 6 %) */
export const VAR_HAUTEUR = 0.05;
export const VAR_VOLUME = 0.06;
/** limite de départs d'un même son dans une fenêtre glissante */
export const MAX_PAR_FENETRE = 3;
export const FENETRE_MS = 100;

/** Facteur multiplicatif autour de 1, pour un tirage u dans [0, 1[. */
export function facteurAutour(u: number, amplitude: number): number {
  const x = Number.isFinite(u) ? Math.max(0, Math.min(1, u)) : 0.5;
  return 1 + (x * 2 - 1) * amplitude;
}

export const facteurHauteur = (u: number): number => facteurAutour(u, VAR_HAUTEUR);
export const facteurVolume = (u: number): number => facteurAutour(u, VAR_VOLUME);

/**
 * Demande l'autorisation de jouer à l'instant now (ms). `historique` contient les départs récents du même son
 * (modifié sur place). Refuse si `max` départs ont déjà eu lieu dans les `fenetre` dernières millisecondes.
 */
export function autoriseDepart(historique: number[], now: number, max = MAX_PAR_FENETRE, fenetre = FENETRE_MS): boolean {
  while (historique.length && now - historique[0] >= fenetre) historique.shift();
  if (historique.length >= max) return false;
  historique.push(now);
  return true;
}
