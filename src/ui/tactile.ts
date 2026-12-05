/** Geste tactile : logique pure, sans DOM. Le doigt aussi vif que la souris. */
import type { Pt } from '../sim/types';
import { pickOrigin } from './pousse';

export type ModeDoigt = 'direct' | 'confirmer';
/** Tolérance (tuiles) pour accrocher un départ quand le doigt commence à glisser près du réseau. */
export const TRACE_PICK_TILES = 1.3;
/** Vibration (ms) quand le tracé accroche. */
export const VIBRE_TRACE = 6;
/** Vibration (ms) d'une pousse directe, d'une annulation de pousse, d'un plan copié (courtes, comme sfx organe et retire). */
export const VIBRE_POUSSE = 8;
export const VIBRE_ANNULE = 8;
export const VIBRE_PLAN = 6;
/** Fin d'une peinture en série : deux brèves impulsions. */
export const VIBRE_LOT: number[] = [8, 30, 8];
/** Astuces tactiles contextuelles : une fois chacune (identifiants du carnet des conseils). */
export const ASTUCE_GLISSE_ID = 'astuce-glisse';
export const ASTUCE_PEINDRE_ID = 'astuce-peindre';
export const ASTUCE_GLISSE = 'Glisse depuis le réseau pour tracer, ou depuis un bouton pour poser ailleurs.';
export const ASTUCE_PEINDRE = 'Appuie puis glisse pour peindre plusieurs épines d’un coup.';
/** Clé localStorage : l'explication du mode Direct a été montrée une fois. */
export const DIRECT_VU_KEY = 'voracine.tactile.directVu';
export const DIRECT_BIENVENUE = 'Pose directe : un toucher agit. Annuler reste offert 20 s.';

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

/** L'astuce à montrer après une pose au doigt, ou null : la peinture d'abord si on pose une épine ou une paroi. */
export function astuceApresPose(dejaVues: string[], peignable: boolean): { id: string; texte: string } | null {
  if (peignable && !dejaVues.includes(ASTUCE_PEINDRE_ID)) return { id: ASTUCE_PEINDRE_ID, texte: ASTUCE_PEINDRE };
  if (!dejaVues.includes(ASTUCE_GLISSE_ID)) return { id: ASTUCE_GLISSE_ID, texte: ASTUCE_GLISSE };
  return null;
}

/** Zoom à un doigt : toucher, puis retoucher aussitôt au même endroit et glisser (vers le bas pour rapprocher). */
export const ZOOM_DOIGT = {
  /** délai maximal (ms) entre la fin du premier toucher et le second */
  delai: 300,
  /** écart maximal (px) entre les deux touchers */
  ecart: 40,
  /** sensibilité : facteur de zoom par pixel glissé */
  parPixel: 0.008,
};

/** Vrai si ce toucher suit d'assez près le précédent (même endroit, peu de temps) pour armer le zoom à un doigt. */
export function doubleToucher(prec: { x: number; y: number; t: number } | null, x: number, y: number, t: number): boolean {
  if (!prec) return false;
  return t - prec.t >= 0 && t - prec.t <= ZOOM_DOIGT.delai && Math.hypot(x - prec.x, y - prec.y) <= ZOOM_DOIGT.ecart;
}

/** Facteur de zoom pour un glissé vertical de dy pixels (vers le bas : rapproche), borné par geste d'image. */
export function facteurZoomDoigt(dy: number): number {
  return Math.exp(Math.max(-120, Math.min(120, dy)) * ZOOM_DOIGT.parPixel);
}
