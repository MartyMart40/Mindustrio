/**
 * Interface repliée : la flèche du coin replie le HUD (barre du haut, pastilles, vue, mini-carte, notifications)
 * pour voir la carte presque en plein écran. La barre d'outils de construction reste. Logique pure, sans DOM :
 * l'état est mémorisé avec les autres réglages de confort (voracine.confort.interface).
 */
export const CLE_REPLIE = 'voracine.confort.interface';
export const VAL_REPLIEE = 'repliee';
export const VAL_COMPLETE = 'complete';

type Lecture = Pick<Storage, 'getItem'> | null | undefined;
type Ecriture = Pick<Storage, 'getItem' | 'setItem'> | null | undefined;

/** Vrai si l'interface est repliée (par défaut : dépliée, aussi si le stockage est indisponible). */
export function lireReplie(st: Lecture): boolean {
  try { return !!st && st.getItem(CLE_REPLIE) === VAL_REPLIEE; } catch { return false; }
}

export function ecrireReplie(st: Ecriture, replie: boolean): void {
  try { if (st) st.setItem(CLE_REPLIE, replie ? VAL_REPLIEE : VAL_COMPLETE); } catch { /* stockage indisponible */ }
}

/** Inverse l'état mémorisé et renvoie le nouvel état. */
export function basculerReplie(st: Ecriture): boolean {
  const n = !lireReplie(st);
  ecrireReplie(st, n);
  return n;
}
