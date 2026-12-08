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

/**
 * Haut fait « Le calme dans la tempête » : survivre à un assaut entier avec l'interface repliée du début à la fin.
 * `suivreAssautReplie` est appelé à chaque observation (quelques fois par seconde) ; il rend vrai UNE fois, quand un assaut
 * observé dès son début vient de finir sans que l'interface ait été dépliée. Un assaut déjà en cours au chargement n'est pas compté.
 */
export interface SuiviAssaut { phase: 'calme' | 'assaut' | null; replie: boolean }
export const suiviAssautVide = (): SuiviAssaut => ({ phase: null, replie: false });
export function suivreAssautReplie(suivi: SuiviAssaut, phase: 'calme' | 'assaut', replie: boolean, perdu: boolean): boolean {
  const avant = suivi.phase;
  suivi.phase = phase;
  if (phase === 'assaut') {
    if (avant === 'calme') suivi.replie = replie; // début d'un assaut observé
    else if (avant === 'assaut') suivi.replie = suivi.replie && replie;
    else suivi.replie = false; // assaut déjà en cours au chargement : pas compté
    return false;
  }
  const gagne = avant === 'assaut' && suivi.replie && !perdu;
  suivi.replie = false;
  return gagne;
}
