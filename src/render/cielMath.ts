/**
 * Ciel : courbes pures (sans canvas) de la météo visible et du cycle jour et nuit.
 * Ciel (ciel.ts) les dessine ; les tests vérifient ces fonctions.
 */
import { ECLIPSE } from '../content/content';
import type { MeteoId } from '../sim/types';

/** Durée du fondu d'entrée et de sortie d'un épisode, en tics (3 s à 30 tics par seconde). */
export const FONDU_TICS = 90;
/** Force maximale du signe avant-coureur pendant l'annonce (0 à 1). */
export const AVANT_MAX = 0.22;
/** Période du cycle jour et nuit, en tics de jeu (8 minutes). */
export const PERIODE_JOUR = 8 * 60 * 30;
/** Opacité maximale du voile de nuit (plein effet). */
export const NUIT_ALPHA = 0.26;

export interface EtatMeteo { until: number; next: number }
export interface ForceMeteo {
  /** 0 à 1 : l'épisode est en cours (fondu compris). */
  force: number;
  /** 0 à 1 : signe avant-coureur pendant l'annonce, 0 sinon. */
  avant: number;
}
const RIEN: ForceMeteo = { force: 0, avant: 0 };

/**
 * Intensité visible de la météo au tic `tick`. `duree` : durée d'un épisode en tics, `warn` : durée de
 * l'annonce en tics. Pendant un épisode `w.until` est sa fin ; pendant l'attente `w.next` est son début.
 */
export function forceMeteo(tick: number, w: EtatMeteo | undefined, duree: number, warn: number): ForceMeteo {
  if (w === undefined) return RIEN;
  if (tick < w.until) {
    const age = tick - (w.until - duree);
    const reste = w.until - tick;
    const f = Math.min(age / FONDU_TICS, reste / FONDU_TICS, 1);
    return { force: f <= 0 ? 0 : f * f * (3 - 2 * f), avant: 0 };
  }
  const avantDebut = w.next - tick;
  if (avantDebut > 0 && avantDebut <= warn) {
    const t = 1 - avantDebut / warn;
    return { force: 0, avant: AVANT_MAX * t * t };
  }
  return RIEN;
}

export interface TeinteCycle {
  /** 0 (plein jour) à 1 (pleine nuit). */
  nuit: number;
  /** 0 à 1 : chaleur du crépuscule et de l'aube. */
  chaud: number;
}

/** Teinte du cycle au tic `tick` : jour au départ, plateaux de jour et de nuit, transitions lentes. */
export function teinteCycle(tick: number, periode = PERIODE_JOUR): TeinteCycle {
  const p = periode > 0 ? (((tick % periode) + periode) % periode) / periode : 0;
  const c = 0.5 - 0.5 * Math.cos(p * 2 * Math.PI);
  const n = Math.max(0, Math.min(1, 1.5 * c - 0.25));
  return { nuit: n, chaud: 1 - Math.abs(2 * n - 1) };
}

/**
 * Cycle de l'affichage pendant une éclipse : la nuit monte jusqu'à ECLIPSE.profondeur selon `ombre` (0 à 1, voir forceEclipse), sans
 * jamais éclaircir la nuit déjà là ; la chaleur du crépuscule s'éteint. Sans éclipse (`ombre` nul) ou sans cycle (null), rend `cyc` tel quel.
 */
export function avecEclipse(cyc: TeinteCycle | null, ombre: number): TeinteCycle | null {
  if (cyc === null || !(ombre > 0)) return cyc;
  return { nuit: Math.max(cyc.nuit, ECLIPSE.profondeur * Math.min(1, ombre)), chaud: cyc.chaud * (1 - Math.min(1, ombre)) };
}

/** Heure du jour imposée à l'affichage (mode photo) : jamais écrite dans la simulation. */
export type HeureForcee = 'jour' | 'crepuscule' | 'nuit';

/** Teinte du cycle correspondant à une heure forcée. */
export function cycleForce(h: HeureForcee): TeinteCycle {
  if (h === 'nuit') return { nuit: 1, chaud: 0 };
  if (h === 'crepuscule') return { nuit: 0.5, chaud: 1 };
  return { nuit: 0, chaud: 0 };
}

/** Opacité du voile de nuit selon la teinte et la douceur voulue (Effets réduits : moitié moins). */
export function alphaNuit(nuit: number, doux: boolean): number {
  return NUIT_ALPHA * Math.max(0, Math.min(1, nuit)) * (doux ? 0.5 : 1);
}

/** Capacité de particules allouée une fois pour toutes. */
export const CIEL_CAP = 160;
const BASE: Record<MeteoId, number> = { poussiere: 36, cendres: 64, crue: 80, orage: 150, blizzard: 130, eruption: 120, miasmes: 70 };
/** Neige qui tombe en permanence sur la banquise (hors blizzard) : plafond de flocons, avant la réduction par niveau. */
export const NEIGE_BASE = 46;
/** Nombre de flocons de la neige ambiante : nul en Effets réduits, divisé selon le niveau, jamais au-delà du plafond. */
export function nombreFlocons(level: 0 | 1 | 2, calm: boolean): number {
  if (calm) return 0;
  const echelle = level === 0 ? 1 : level === 1 ? 0.5 : 0.25;
  return Math.min(CIEL_CAP, Math.round(NEIGE_BASE * echelle));
}

/**
 * Nombre de particules actives : nul si les effets sont réduits (voile fixe), divisé par deux au niveau 1
 * et par quatre au niveau 2, proportionnel à la force, jamais au-delà du plafond.
 */
export function nombreParticules(kind: MeteoId, level: 0 | 1 | 2, calm: boolean, force = 1): number {
  if (calm || !(force > 0)) return 0;
  const echelle = level === 0 ? 1 : level === 1 ? 0.5 : 0.25;
  return Math.min(CIEL_CAP, Math.max(0, Math.round(BASE[kind] * echelle * Math.min(1, force))));
}
