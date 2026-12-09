/**
 * Portique-largueur : fonctions pures partagées par la simulation, l'affichage et l'interface (voir BOSS.portique dans content.ts). Le pas du Portique lui-même (marche, cycle
 * chargé puis déchargé, largage des escouades, départ) est dans combat.ts, comme celui des autres boss. Aucune part de hasard.
 *
 * Champs de Human utilisés : cd3 = phase (0 chargé : il avance, blindé ; 1 déchargé : il est arrêté et exposé ; 3 départ), cd2 = tics restants de la phase, cdn = tics de combat
 * restants avant le départ, drops = largages déjà faits, (sx, sy) = son point de départ (le côté d'où vient l'assaut), pts = points de largage annoncés au sol (x0, y0, x1, y1...
 * ; absent hors des BOSS.portique.marque derniers tics de la charge), hp0 et bq = blindage.
 */
import { BOSS } from '../content/content';
import type { Human, HumanId } from './types';

const TAU = Math.PI * 2;

/** Vrai pendant la phase déchargée : le portique est vide, arrêté, et subit davantage de dégâts. */
export function portiqueDecharge(h: Pick<Human, 'cd3'>): boolean {
  return h.cd3 === 1;
}

/** Nombre de fronts du largage numéro `k` (0 pour le premier) : `fronts` d'abord, un de plus tous les `frontsPas` largages, au plus `frontsMax`. */
export function portiqueFronts(k: number): number {
  const P = BOSS.portique;
  return Math.min(P.frontsMax, P.fronts + Math.floor(Math.max(0, k) / P.frontsPas));
}

/**
 * Points de largage bruts du largage numéro `k` autour du cerveau (bx, by) : sur un cercle de `anneau` tuiles, répartis à égale distance, le premier décalé du côté d'où
 * vient le portique (sx, sy), et la répartition tournée d'un demi-pas à chaque largage impair (les fronts changent de place). Renvoie x0, y0, x1, y1... Pur.
 */
export function portiquePoints(bx: number, by: number, sx: number, sy: number, k: number): number[] {
  const P = BOSS.portique;
  const n = portiqueFronts(k);
  const base = Math.atan2(sy - by, sx - bx);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = base + TAU * (i + 0.5 + 0.5 * (k % 2)) / n;
    const r = P.anneau + (i % 2) * 2;
    out.push(bx + Math.cos(a) * r, by + Math.sin(a) * r);
  }
  return out;
}

/** Composition d'une escouade du largage numéro `k` : soldats, incinérateurs, et un marcheur dès le largage `marcheurDes`. */
export function portiqueEscouade(k: number): HumanId[] {
  const P = BOSS.portique;
  const out: HumanId[] = [];
  for (let i = 0; i < P.soldats; i++) out.push('soldat');
  for (let i = 0; i < P.incinerateurs; i++) out.push('incinerateur');
  if (k >= P.marcheurDes) out.push('marcheur');
  return out;
}

/** Secondes avant le prochain largage (phase chargée) ; 0 hors de la phase chargée. */
export function portiqueSecondes(h: Pick<Human, 'cd3' | 'cd2'>, tps: number): number {
  return h.cd3 === 0 ? Math.max(0, Math.ceil((h.cd2 ?? 0) / tps)) : 0;
}
