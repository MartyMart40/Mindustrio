/**
 * Ambiance : logique pure (sans Web Audio) des couches de météo et de nuit.
 * Ambiance (ambiance.ts) applique ces gains ; les tests vérifient ces fonctions.
 */
import type { MeteoId } from '../sim/types';

/** Les quatre voix de météo (bruit filtré, créées une seule fois). */
export interface GainsMeteo {
  /** rafales de vent sec (poussière) */
  vent: number;
  /** sable qui siffle (poussière) */
  sable: number;
  /** grondement sourd (cendres) */
  grondement: number;
  /** pluie : bruit passe-haut (crue) */
  pluie: number;
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Gains relatifs (0 à 1) des voix de météo selon le genre et la force de l'épisode. */
export function gainsMeteo(kind: MeteoId | undefined, force: number): GainsMeteo {
  const f = clamp01(force);
  const g: GainsMeteo = { vent: 0, sable: 0, grondement: 0, pluie: 0 };
  if (kind === undefined || f <= 0) return g;
  if (kind === 'poussiere') { g.vent = 0.9 * f; g.sable = 0.5 * f; }
  else if (kind === 'cendres') { g.grondement = 0.8 * f; }
  else if (kind === 'blizzard') { g.vent = 1; g.sable = 0.35 * f; }
  else if (kind === 'eruption') { g.grondement = 1 * f; g.sable = 0.25 * f; }
  else if (kind === 'miasmes') { g.grondement = 0.3 * f; g.vent = 0.25 * f; }
  else if (kind === 'orage') { g.pluie = 0.75 * f; g.grondement = 0.22 * f; }
  else { g.pluie = 0.4 * f; }
  return g;
}

/** Baisse maximale de l'ambiance de jour en pleine nuit (30 %). */
export const BAISSE_NUIT = 0.3;

/** Nuit effective : 0 si Jour et nuit est désactivé. */
export function nuitEffective(nuit: number, jourNuit: boolean): number {
  return jourNuit ? clamp01(nuit) : 0;
}

/** Facteur sur l'ambiance de biome : baisse un peu avec la nuit. */
export function gainJour(nuit: number, jourNuit: boolean): number {
  return 1 - BAISSE_NUIT * nuitEffective(nuit, jourNuit);
}

/** Niveau de la couche de nuit (grillons, bourdonnement) : suit la nuit, nul si désactivé. */
export function gainNuit(nuit: number, jourNuit: boolean): number {
  const n = nuitEffective(nuit, jourNuit);
  // silence tant que la nuit n'est pas franche
  return clamp01((n - 0.15) / 0.85);
}

export interface EntreeAmbiance { kind?: MeteoId; force: number; nuit: number; jourNuit: boolean; volume: number }
export interface SortieAmbiance extends GainsMeteo {
  jour: number;
  nuit: number;
  /** niveau du bus principal (curseur Ambiance fois le niveau maximal, 0 si coupé) */
  bus: number;
}

/** Tous les gains d'un coup. `volume` est le curseur Ambiance (0 à 1), déjà à 0 si muet ou en arrière-plan. */
export function gainsAmbiance(e: EntreeAmbiance, niveauMax: number): SortieAmbiance {
  return {
    ...gainsMeteo(e.kind, e.force),
    jour: gainJour(e.nuit, e.jourNuit),
    nuit: gainNuit(e.nuit, e.jourNuit),
    bus: clamp01(e.volume) * niveauMax,
  };
}

/** Cadence moyenne (événements par seconde) des sons ponctuels. */
export interface Cadence { goutte: number; clapot: number; crepit: number; grillon: number }
export function cadence(kind: MeteoId | undefined, force: number, nuit: number, jourNuit: boolean): Cadence {
  const f = clamp01(force);
  const gn = gainNuit(nuit, jourNuit);
  return {
    goutte: kind === 'crue' ? 9 * f : kind === 'orage' ? 16 * f : 0,
    clapot: kind === 'crue' ? 0.8 * f : 0,
    crepit: kind === 'cendres' ? 7 * f : 0,
    grillon: 2.2 * gn,
  };
}

/** Nombre d'événements à planifier sur `dt` secondes pour une cadence `taux`, avec un tirage `r` dans [0, 1). */
export function nombreEvenements(taux: number, dt: number, r: number, plafond = 6): number {
  if (!(taux > 0) || !(dt > 0)) return 0;
  const attendu = taux * dt;
  const base = Math.floor(attendu);
  const n = base + (clamp01(r) < attendu - base ? 1 : 0);
  return Math.min(plafond, n);
}

/** Écart minimal (ms) entre deux sons d'annonce de météo. */
export const ECART_ANNONCE_MS = 45000;
/** L'annonce peut-elle sonner ? Jamais deux fois de suite à moins de `ecart` ms. */
export function peutAnnoncer(maintenant: number, dernier: number, ecart = ECART_ANNONCE_MS): boolean {
  return maintenant - dernier >= ecart;
}

/** Délai du tonnerre (s) après l'éclair : le son met du temps à venir, selon la distance en tuiles à la caméra. */
export const VITESSE_SON = 14;
export function delaiTonnerre(dist: number): number {
  if (!Number.isFinite(dist)) return 3.5;
  return Math.max(0.15, Math.min(3.5, dist / VITESSE_SON));
}

/** Niveau (0 à 1) du tonnerre selon la distance : fort tout près, étouffé au loin, jamais muet. */
export function niveauTonnerre(dist: number): number {
  if (!Number.isFinite(dist)) return 0.25;
  return Math.max(0.25, Math.min(1, 1.1 - dist / 40));
}

