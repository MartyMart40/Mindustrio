/**
 * Cosmétiques : formes de cerveau et motifs de tentacules débloqués par les hauts faits.
 * Purement visuels : rien ici ne touche la simulation. Le Classique est toujours disponible et
 * reproduit exactement le dessin d'origine. Un cosmétique verrouillé retombe sur le Classique,
 * même si la préférence l'a gardé (mémoire des hauts faits effacée, par exemple).
 *
 * Les préférences sont choisies dans le Menu (voir ui/confort.ts) ; le renderer lit l'état courant
 * ici et vide ses caches (tentacules, couches du sol) quand `setCosmetiques` annonce un changement.
 */
import { HAUTS_FAITS } from '../ui/hautsFaits';
import type { Memoire } from '../ui/hautsFaits';

export type FormeCerveauId = 'classique' | 'corail' | 'oursin' | 'meduse' | 'nebuleuse';
export type MotifId = 'classique' | 'annele' | 'epineux' | 'dore' | 'bio';

export interface DefCosmetique<T extends string> {
  id: T;
  label: string;
  /** haut fait qui la débloque ; absent pour le Classique */
  hautFait?: string;
  /** couleur de la pastille d'aperçu dans le Menu */
  pastille: string;
}

export const FORMES: FormeCerveauId[] = ['classique', 'corail', 'oursin', 'meduse', 'nebuleuse'];
export const MOTIFS: MotifId[] = ['classique', 'annele', 'epineux', 'dore', 'bio'];

export const DEF_FORMES: Record<FormeCerveauId, DefCosmetique<FormeCerveauId>> = {
  classique: { id: 'classique', label: 'Classique', pastille: '#c2457f' },
  corail: { id: 'corail', label: 'Corail', hautFait: 'segments-1000', pastille: '#ff7a6b' },
  oursin: { id: 'oursin', label: 'Oursin', hautFait: 'assaut-5', pastille: '#6b3fa0' },
  meduse: { id: 'meduse', label: 'Méduse', hautFait: 'boss-croiseur', pastille: '#b9a6ff' },
  nebuleuse: { id: 'nebuleuse', label: 'Nébuleuse', hautFait: 'arbre-monde', pastille: '#5b6cff' },
};

export const DEF_MOTIFS: Record<MotifId, DefCosmetique<MotifId>> = {
  classique: { id: 'classique', label: 'Classique', pastille: '#a8407f' },
  annele: { id: 'annele', label: 'Annelé', hautFait: 'stade-racine', pastille: '#7a2f6a' },
  epineux: { id: 'epineux', label: 'Épineux', hautFait: 'premiere-epine', pastille: '#d8679f' },
  dore: { id: 'dore', label: 'Veines dorées', hautFait: 'planete-conquise', pastille: '#f2c14e' },
  bio: { id: 'bio', label: 'Bioluminescent', hautFait: 'stade-cortex', pastille: '#5ff0ff' },
};

/** Nom du haut fait, ou chaîne vide s'il n'existe pas. */
export function nomHautFait(id: string | undefined): string {
  if (!id) return '';
  for (const hf of HAUTS_FAITS) if (hf.id === id) return hf.nom;
  return '';
}

/** Vrai si le cosmétique est utilisable : Classique toujours, sinon son haut fait doit être débloqué. */
export function debloque(def: DefCosmetique<string>, memoire: Memoire): boolean {
  return !def.hautFait || !!memoire[def.hautFait];
}

/** Texte « Débloqué par : <haut fait> », ou null si le cosmétique est disponible. */
export function texteVerrou(def: DefCosmetique<string>, memoire: Memoire): string | null {
  if (debloque(def, memoire)) return null;
  return 'Débloqué par : ' + (nomHautFait(def.hautFait) || def.hautFait);
}

/** Forme valide et débloquée, sinon Classique. */
export function normForme(v: string | null | undefined, memoire: Memoire): FormeCerveauId {
  const f = FORMES.find((x) => x === v);
  return f && debloque(DEF_FORMES[f], memoire) ? f : 'classique';
}

/** Motif valide et débloqué, sinon Classique. */
export function normMotif(v: string | null | undefined, memoire: Memoire): MotifId {
  const m = MOTIFS.find((x) => x === v);
  return m && debloque(DEF_MOTIFS[m], memoire) ? m : 'classique';
}

// ------------------------------------------------------------------ état courant

let forme: FormeCerveauId = 'classique';
let motif: MotifId = 'classique';

/** Fixe les cosmétiques en vigueur. Vrai si quelque chose a changé (les caches de rendu doivent alors être vidés). */
export function setCosmetiques(f: FormeCerveauId, m: MotifId): boolean {
  if (f === forme && m === motif) return false;
  forme = f; motif = m;
  return true;
}
export function formeCourante(): FormeCerveauId { return forme; }
export function motifCourant(): MotifId { return motif; }

/** Clé de cache des cosmétiques (change dès que l'un d'eux change). */
export function cleCosmetiques(): string { return forme + '|' + motif; }
