/**
 * Textes de l'Éclipse (fonctions pures : annonce, journal, conseil). app.ts les branche sur les événements de la simulation.
 */
import { ECLIPSE } from '../content/content';
import { TPS } from '../sim/types';

/** Groupe des messages de l'éclipse (niveau « combat », voir messages.ts). */
export const GROUPE_ECLIPSE = 'eclipse';

/** Notification d'annonce : courte. */
export function eclipseAnnonceTexte(): string {
  return 'Une éclipse approche';
}

/** Phrase longue gardée au journal. */
export function eclipseAnnonceJournal(n: number): string {
  return 'Une éclipse approche : dans ' + n + ' s, le soleil s’éteint pendant ' + Math.round(ECLIPSE.duree / TPS) + ' s. '
    + 'La lumière tombe comme la nuit : les noctules se réveillent et chassent, les humains allument leurs lumières et les lance-filets tirent leurs fusées éclairantes.';
}

export const ECLIPSE_DEBUT_TEXTE = 'L’éclipse commence : les noctules s’éveillent.';
export const ECLIPSE_FIN_TEXTE = 'L’éclipse est finie : le jour revient.';

/** Conseil donné la première fois. */
export const CONSEIL_ECLIPSE = 'Pendant une éclipse, c’est la nuit en plein jour : tes noctules chassent, mais les humains allument leurs projecteurs et tirent leurs fusées. Le jour revient au bout d’une minute.';
