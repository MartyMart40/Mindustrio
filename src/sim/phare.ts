/**
 * Tour-phare : fonctions pures partagées par la simulation, l'affichage et l'interface (voir BOSS.phare dans content.ts). Le pas de la tour lui-même
 * (marche, faisceau, canon-lampe, cycle) est dans combat.ts, comme celui des autres boss. Aucune part de hasard.
 *
 * Champs de Human utilisés : cd3 = phase (0 faisceau allumé, 1 lanterne surchauffée : faisceau éteint, 3 départ), cd2 = tics restants de la phase,
 * cdn = tics de combat restants avant le départ, cdp = tics avant le prochain tir du canon-lampe, al = tics avant le prochain changement de cible,
 * st = organe éclairé visé (0 : aucun), goal = fanal capté (0 : aucun), (sx, sy) = centre de la tache lumineuse, nac = [vie de la lanterne], hp0, bq = blindage.
 */
import { BOSS } from '../content/content';
import type { Human } from './types';

/** Vrai tant que la lanterne de la tour est debout. */
export function phareLanterneVive(h: { nac?: number[] }): boolean {
  return h.nac === undefined || h.nac.length === 0 || h.nac[0] > 0;
}

/** Vrai tant que le faisceau est allumé : lanterne debout, pas surchauffée, pas en départ. */
export function phareAllume(h: Pick<Human, 'cd3' | 'nac'>): boolean {
  return (h.cd3 ?? 0) === 0 && phareLanterneVive(h);
}

/** Vrai pendant la surchauffe : la lanterne est ouverte (faisceau éteint) et encaisse BOSS.phare.ouvert fois les coups. */
export function phareExposee(h: Pick<Human, 'cd3' | 'nac'>): boolean {
  return h.cd3 === 1 && phareLanterneVive(h);
}

/** Part de la vie maximale de la tour que vaut sa lanterne (pour normaliser sa jauge). */
export function phareLanterneMax(maxHp: number): number {
  return Math.round(maxHp * BOSS.phare.lanterne);
}
