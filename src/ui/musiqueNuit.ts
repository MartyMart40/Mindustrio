/**
 * Variation nocturne de la musique : calcul pur (aucun DOM, aucun WebAudio), déterministe, sans hasard.
 * La nuit (noctule.ts : estNuit, éclipse comprise), la musique glisse en plusieurs secondes vers un mode plus sombre :
 * passe-bas qui se ferme, tempo un peu plus lent, tonalité qui s'assombrit (tierce, sixte et septième abaissées) et,
 * quand le joueur a des noctules, de petits motifs aigus épars. Une éclipse ajoute un bourdon grave et discret.
 * Les valeurs 0..1 avancent à vitesse bornée : tout est monotone entre deux états, aucun saut.
 */
import type { NoteCouche } from './musiqueMegas';

/** secondes pour passer du jour à la pleine nuit, et de la nuit au jour */
export const NUIT_MONTEE_S = 10;
export const NUIT_DESCENTE_S = 12;
/** secondes pour l'entrée et la sortie du bourdon d'éclipse */
export const BOURDON_MONTEE_S = 6;
export const BOURDON_DESCENTE_S = 8;
/** coupure du passe-bas de jour (au-dessus de l'audible utile : transparent) et de pleine nuit, en Hz */
export const COUPURE_JOUR = 18000;
export const COUPURE_NUIT = 2200;
/** ralentissement maximal du tempo en pleine nuit (part du tempo) */
export const RALENTI_NUIT = 0.07;
/** seuil de la nuit lissée à partir duquel la tonalité s'assombrit (une seule traversée : la valeur est monotone) */
export const SEUIL_MODE = 0.5;
/** note la plus aiguë d'un motif de noctule (MIDI 100, environ 2,6 kHz) : rien n'approche 4 kHz */
export const MIDI_MAX_NOCTULE = 100;
export const MIDI_MIN_NOCTULE = 76;

export interface EntreeNuit { nuit: boolean; noctules: number; eclipse: boolean }
export interface EtatNuit { nuit: number; eclipse: number }
export const etatNuitInitial = (): EtatNuit => ({ nuit: 0, eclipse: 0 });

const borne = (x: number, a: number, b: number): number => (Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : a);
/** marche douce 0..1 (dérivée nulle aux bords) */
export const lisse = (x: number): number => { const t = borne(x, 0, 1); return t * t * (3 - 2 * t); };

function approche(v: number, cible: number, dt: number, montee: number, descente: number): number {
  const d = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const c = borne(cible, 0, 1), cur = borne(v, 0, 1);
  return c > cur ? Math.min(c, cur + d / montee) : Math.max(c, cur - d / descente);
}

/** Fait avancer la nuit et l'éclipse (0..1) vers leur cible, à vitesse constante. */
export function avanceNuit(e: EtatNuit, entree: EntreeNuit, dt: number): EtatNuit {
  const nuit = entree.nuit || entree.eclipse;
  return {
    nuit: approche(e.nuit, nuit ? 1 : 0, dt, NUIT_MONTEE_S, NUIT_DESCENTE_S),
    eclipse: approche(e.eclipse, entree.eclipse ? 1 : 0, dt, BOURDON_MONTEE_S, BOURDON_DESCENTE_S),
  };
}

/** Coupure du passe-bas de la nuit (Hz), interpolée en échelle logarithmique : décroît avec la nuit. */
export function coupureNuit(nuit: number): number {
  return COUPURE_JOUR * Math.pow(COUPURE_NUIT / COUPURE_JOUR, lisse(nuit));
}

/** Multiplicateur du tempo (1 le jour, un peu moins la nuit). */
export function tempoNuit(nuit: number): number { return 1 - RALENTI_NUIT * lisse(nuit); }

/** Mode assombri : tierce, sixte et septième majeures abaissées d'un demi-ton (les autres degrés ne bougent pas). */
export function modeSombre(mode: readonly number[]): number[] {
  return mode.map((s, i) => ((i === 2 && s === 4) || (i === 5 && s === 9) || (i === 6 && s === 11) ? s - 1 : s));
}

/** Le mode à jouer : celui du biome le jour, sa version sombre une fois la nuit bien installée. */
export function modeNocturne(mode: number[], nuit: number): number[] {
  return Number.isFinite(nuit) && nuit >= SEUIL_MODE ? modeSombre(mode) : mode;
}

/** Niveau (0..1) de la voix des noctules : monte avec la nuit, nul sans noctule, un peu plus présent avec l'essaim. */
export function niveauNoctule(nuit: number, noctules: number): number {
  const n = Number.isFinite(noctules) ? Math.max(0, Math.floor(noctules)) : 0;
  if (n === 0) return 0;
  return lisse((borne(nuit, 0, 1) - 0.4) / 0.6) * (0.55 + 0.45 * borne((n - 1) / 7, 0, 1));
}

/** Niveau (0..1) du bourdon d'éclipse. */
export function niveauBourdon(eclipse: number): number { return lisse(eclipse); }

/** Gamme pentatonique mineure des motifs (demi-tons au-dessus de la classe de hauteur de la racine). */
export const GAMME_NOCTULE: readonly number[] = [0, 3, 5, 7, 10];

/** Entier déterministe pour une mesure (mélange de bits). */
function melange(m: number): number {
  let x = (Math.floor(Math.max(0, Number.isFinite(m) ? m : 0)) + 1) * 2654435761 >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
  return x >>> 0;
}

/** Période (en mesures) entre deux motifs : plus l'essaim est grand, plus ils se rapprochent. */
export function periodeNoctule(noctules: number): number {
  return noctules >= 8 ? 2 : noctules >= 3 ? 3 : 4;
}

/**
 * Petits motifs aigus et épars : deux ou trois notes qui retombent, une mesure sur 2 à 4 selon l'essaim.
 * Toutes les notes tiennent entre MIDI_MIN_NOCTULE et MIDI_MAX_NOCTULE. Vide s'il n'y a pas de noctule.
 */
export function notesNoctule(racine: number, mesure: number, noctules: number): NoteCouche[] {
  const n = Number.isFinite(noctules) ? Math.floor(noctules) : 0;
  if (n <= 0) return [];
  const m = Math.floor(Math.max(0, Number.isFinite(mesure) ? mesure : 0));
  const per = periodeNoctule(n);
  const h = melange(Math.floor(m / per));
  if (m % per !== h % per) return [];
  const pc = ((Math.round(racine) % 12) + 12) % 12;
  const depart = 3 + (h >>> 3) % 2; // degré de départ de la chute
  const t0 = 0.5 + ((h >>> 5) % 4) * 0.5;
  const nb = n >= 4 ? 3 : 2;
  const out: NoteCouche[] = [];
  for (let k = 0; k < nb; k++) {
    const d = GAMME_NOCTULE[Math.max(0, depart - k)];
    let midi = 84 + ((pc + d) % 12); // 84..95
    if (k === 0 && (h >>> 7) % 3 === 0) midi += 5; // pointe occasionnelle, bornée plus bas
    while (midi > MIDI_MAX_NOCTULE) midi -= 12;
    while (midi < MIDI_MIN_NOCTULE) midi += 12;
    out.push({ t: t0 + k * 0.25, dur: k === nb - 1 ? 1.4 : 0.6, midi, vel: k === 0 ? 0.5 : 0.35 - 0.05 * k, voix: 'noctule' });
  }
  return out;
}

/** Fréquence (MIDI) du bourdon d'éclipse : la tonique du biome, ramenée entre MIDI 33 et 44 pour rester audible et sourde. */
export function midiBourdon(racine: number): number {
  let m = Number.isFinite(racine) ? Math.round(racine) : 38;
  while (m > 44) m -= 12;
  while (m < 33) m += 12;
  return m;
}
