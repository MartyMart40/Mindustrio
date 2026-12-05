/**
 * Couche d'intensité de la musique pendant un assaut : calcul pur (aucun DOM, aucun WebAudio).
 * L'intensité (0..1) monte en fondu quand l'assaut commence et redescend en fondu quand il se termine.
 * Le niveau de la couche est exprimé avant le bus de la musique : le réglage Musique du joueur s'y applique donc.
 */

/** durée du fondu d'entrée et de sortie, en secondes */
export const MONTEE_S = 3;
export const DESCENTE_S = 4;
/** niveau maximal de la couche (avant le bus de la musique) */
export const GAIN_COUCHE = 0.75;
/** en dessous de ce seuil, la couche est considérée comme éteinte (plus de notes planifiées) */
export const SEUIL_COUCHE = 0.02;

/** Cible d'intensité selon la phase de vague : 1 pendant l'assaut, 0 sinon. */
export function cibleIntensite(phase: string | undefined, finie = false): number {
  return phase === 'assaut' && !finie ? 1 : 0;
}

/** Avance l'intensité vers la cible, linéairement, selon le temps écoulé (secondes). Reste dans 0..1. */
export function avanceIntensite(courant: number, cible: number, dt: number): number {
  const c = Number.isFinite(courant) ? Math.max(0, Math.min(1, courant)) : 0;
  const t = Math.max(0, Math.min(1, Number.isFinite(cible) ? cible : 0));
  const d = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  if (c < t) return Math.min(t, c + d / MONTEE_S);
  if (c > t) return Math.max(t, c - d / DESCENTE_S);
  return c;
}

/**
 * Gain de la couche. Le volume Musique (0..1) est appliqué ici aussi,
 * pour que la couche reste proportionnelle au réglage du joueur et se taise à zéro.
 */
export function niveauCouche(intensite: number, volMusique = 1): number {
  const i = Number.isFinite(intensite) ? Math.max(0, Math.min(1, intensite)) : 0;
  const v = Number.isFinite(volMusique) ? Math.max(0, Math.min(1, volMusique)) : 0;
  if (i < SEUIL_COUCHE || v <= 0.001) return 0;
  return GAIN_COUCHE * i * v;
}

/** Un coup de la couche : t et dur en temps (noires) depuis le début de la mesure. */
export interface CoupCouche { t: number; dur: number; midi: number; voix: 'pulse' | 'tom'; vel: number }

/**
 * Rythme d'une mesure de 4 temps.
 * Entrée discrète (deux battements graves) sous 0.25, puis basse pulsée en croches,
 * toms sur les contretemps dès 0.55, et un tom plein sur le premier temps dès 0.8.
 * Déterministe, sans hasard.
 * @param racine fondamentale MIDI du biome
 * @param mesure numéro de mesure, pour varier légèrement un tour sur deux
 */
export function rythmeAssaut(intensite: number, racine: number, mesure = 0): CoupCouche[] {
  const i = Number.isFinite(intensite) ? Math.max(0, Math.min(1, intensite)) : 0;
  const coups: CoupCouche[] = [];
  if (i < SEUIL_COUCHE) return coups;
  const base = racine - 12;
  if (i < 0.25) {
    coups.push({ t: 0, dur: 0.6, midi: base, voix: 'pulse', vel: 0.7 });
    coups.push({ t: 2, dur: 0.6, midi: base, voix: 'pulse', vel: 0.5 });
    return coups;
  }
  for (let k = 0; k < 8; k++) {
    const accent = k % 2 === 0;
    const quinte = mesure % 2 === 1 && k === 6;
    coups.push({ t: k * 0.5, dur: 0.4, midi: quinte ? base + 7 : base, voix: 'pulse', vel: accent ? 0.95 : 0.6 });
  }
  if (i >= 0.55) {
    for (const t of [1.5, 3.5]) coups.push({ t, dur: 0.3, midi: racine + 7, voix: 'tom', vel: 0.55 + 0.25 * i });
  }
  if (i >= 0.8) coups.push({ t: 0, dur: 0.35, midi: racine, voix: 'tom', vel: 0.9 });
  coups.sort((a, b) => a.t - b.t);
  return coups;
}
