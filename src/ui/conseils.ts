/**
 * « Revoir les conseils » : oublie les conseils montrés « une seule fois » (bulles de découverte, explication du mode
 * Direct, encart « Pour commencer »). Ne touche ni à la sauvegarde, ni aux hauts faits, ni aux records.
 */
import type { Bulles } from './bulles';
import { ADN_KEYS } from './adnAide';
import { DIRECT_VU_KEY } from './tactile';

/** Clé localStorage : l'encart « Pour commencer » a été montré. */
export const INTRO_KEY = 'voracine.intro';
/** Les mémoires « vu une fois » effacées en plus des bulles. */
export const CONSEILS_KEYS: readonly string[] = [DIRECT_VU_KEY, INTRO_KEY, ...ADN_KEYS];
export const CONSEILS_REVUS = 'Les conseils réapparaîtront.';

export interface StockageConseils { removeItem?(k: string): void }

function stockageDefaut(): StockageConseils | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Réinitialise les bulles et les autres conseils mémorisés. */
export function reinitialiserConseils(bulles: Pick<Bulles, 'reinitialiser'>, st: StockageConseils | null = stockageDefaut()): void {
  bulles.reinitialiser();
  if (!st) return;
  for (const k of CONSEILS_KEYS) { try { if (st.removeItem) st.removeItem(k); } catch { /* stockage indisponible */ } }
}
