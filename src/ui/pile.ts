/**
 * Pile de pastilles à gauche : qui mérite une place. Logique pure, sans DOM.
 * Principe : une pastille secondaire n’occupe une ligne que si elle demande quelque chose au joueur
 * (Surrégime prêt ou actif, Adaptation à choisir, Soucis à régler) ; le reste se tait.
 */

export type EtatSurregimeVue = 'pret' | 'actif' | 'recupere' | 'refus';

/**
 * Surrégime reste visible quand on peut le lancer, quand il tourne, et pendant la récupération (le compte à rebours dit
 * quand il revient). Il se masque quand il est refusé faute de biomasse : rien à faire, et le prix se lit déjà dans les réserves ;
 * la pastille réapparaît d’elle-même, prête, dès que la biomasse suffit.
 */
export function surregimeVisible(etat: EtatSurregimeVue | undefined): boolean {
  return etat === 'pret' || etat === 'actif' || etat === 'recupere';
}

/** Nombre de pastilles secondaires qui demandent quelque chose en ce moment. */
export function pastillesActives(s: { surregime?: EtatSurregimeVue; adaptation: number; soucis: number; pulsion: boolean }): number {
  let n = 0;
  if (surregimeVisible(s.surregime)) n++;
  if (s.adaptation > 0) n++;
  if (s.soucis > 0) n++;
  if (s.pulsion) n++;
  return n;
}
