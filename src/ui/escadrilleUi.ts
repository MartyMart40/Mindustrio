/** Interface de l'escadrille de l'Aérodrome : conseil donné à la première libellule irisée ou au premier scarabée-bombardier. Logique pure. */
import { ESCADRILLE } from '../content/content';
import { TPS } from '../sim/types';

/** Conseil donné quand la première bibitte de l'escadrille éclot. */
export function conseilEscadrille(): string {
  const B = ESCADRILLE.bombe;
  return 'Escadrille : les libellules irisées esquivent les tirs et marquent les humains (+' + Math.round(ESCADRILLE.marque.bonus * 100) + ' % de dégâts de ta meute contre eux). '
    + 'Le scarabée-bombardier lâche une bombe d’acide (flaque de ' + Math.round(B.flaque.ticks / TPS) + ' s), puis rentre se recharger : les tireurs antiaériens le visent d’abord, escorte-le.';
}
