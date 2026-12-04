/** Geste tactile : logique pure, sans DOM. Le doigt aussi vif que la souris. */
import type { Pt } from '../sim/types';
import { pickOrigin } from './pousse';

export type ModeDoigt = 'direct' | 'confirmer';
/** Tolérance (tuiles) pour accrocher un départ quand le doigt commence à glisser près du réseau. */
export const TRACE_PICK_TILES = 1.3;
/** Vibration (ms) quand le tracé accroche. */
export const VIBRE_TRACE = 6;
/** Clé localStorage : l'explication du mode Direct a été montrée une fois. */
export const DIRECT_VU_KEY = 'voracine.tactile.directVu';
export const DIRECT_BIENVENUE = 'Pose directe : un toucher agit. Annuler reste offert 20 s. Menu, Confort pour revenir à Confirmer.';

/** 'confirmer' seulement si la préférence le dit ; toute autre valeur vaut 'direct'. */
export function modeDoigt(pref: string): ModeDoigt {
  return pref === 'confirmer' ? 'confirmer' : 'direct';
}

/** Le départ accroché par un doigt posé en (wx, wy) : le candidat le plus proche à moins de TRACE_PICK_TILES, ou null. */
export function departGlisser(cands: Pt[], wx: number, wy: number): Pt | null {
  return pickOrigin(cands, wx, wy, TRACE_PICK_TILES);
}

/** Ce que devient un appui qui commence à bouger. */
export function gesteAuMouvement(o: { touch: boolean; mode: ModeDoigt; from: boolean; armed: boolean; consumed: boolean }): 'trace' | 'vue' {
  if (!o.from || o.consumed) return 'vue';
  if (!o.touch) return 'trace';
  if (o.mode === 'direct') return 'trace';
  return o.armed ? 'trace' : 'vue';
}

/** Vrai si un toucher sur une tuile valide pose tout de suite (sans fantôme à confirmer). */
export function poseDirecte(touch: boolean, mode: ModeDoigt, serie: boolean): boolean {
  return !touch || serie || mode === 'direct';
}

/** Libellé du bouton d'annulation du dernier organe. */
export function boutonAnnulerOrgane(nom: string): string {
  return 'Annuler : ' + nom + ' (rend tout)';
}
