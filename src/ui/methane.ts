/**
 * Coût réel en méthane d'une évolution : texte du panneau et conseil unique du stade 3.
 * Logique pure, sans DOM. Le sim fournit le budget (methaneBudget) ; ici on le met en mots.
 */

export interface BudgetMethane { direct: number; viaGel: number; besoin: number; stock: number; manque: number }

export interface LigneMethane { texte: string; conseil: string }

const n0 = (v: number): string => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Ligne courte du panneau d'évolution, ou null s'il n'y a pas de besoin de méthane ou rien à ajouter. */
export function ligneMethane(b: BudgetMethane): LigneMethane | null {
  if (b.besoin <= 0 || b.manque <= 0) return null;
  const detail = b.viaGel <= 0
    ? 'il en faut ' + n0(b.besoin)
    : b.direct <= 0
      ? 'il en faut environ ' + n0(b.besoin) + ' via le neurogel'
      : 'il en faut environ ' + n0(b.besoin) + ' (' + n0(b.direct) + ' directs + ' + n0(b.viaGel) + ' via le neurogel)';
  return {
    texte: 'Méthane : ' + detail + '. Il te manque ' + n0(b.manque) + '.',
    conseil: 'Ouvre plus d’évents de méthane ou coupe une glande de neurogel.',
  };
}

/** Message unique à l'arrivée au stade 3 quand le méthane est le facteur limitant du stade 4, sinon null. */
export function conseilStade3(b: BudgetMethane): string | null {
  if (b.besoin <= 0 || b.manque <= 0) return null;
  return 'Le stade Cortex demande environ ' + n0(b.besoin) + ' de méthane, neurogel compris. Ouvre plus d’évents de méthane.';
}
