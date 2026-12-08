/**
 * Régie-antenne : fonctions pures partagées par la simulation, l'affichage et l'interface (voir BOSS.regie dans content.ts). Le pas de la Régie elle-même
 * (marche, cycle de l'antenne, départ) est dans combat.ts, comme celui des autres boss ; le brouillage des créatures est dans brouilleur.ts. Aucune part de hasard.
 *
 * Champs de Human utilisés : cd3 = phase (0 antenne déployée : elle brouille, 1 antenne repliée pour recharger : fenêtre d'attaque, 3 départ), cd2 = tics restants de la
 * phase, cdn = tics de combat restants avant le départ, nac = [vie de l'antenne], hp0 et bq = blindage.
 */
import { BOSS } from '../content/content';
import type { Human } from './types';

/** Vrai tant que l'antenne de la Régie est debout. */
export function regieAntenneVive(h: { nac?: number[] }): boolean {
  return h.nac === undefined || h.nac.length === 0 || h.nac[0] > 0;
}

/** Vrai tant que l'antenne est déployée : elle brouille les phéromones et coordonne l'escorte (antenne debout, pas repliée, pas en départ). */
export function regieDeployee(h: Pick<Human, 'cd3' | 'nac'>): boolean {
  return (h.cd3 ?? 0) === 0 && regieAntenneVive(h);
}

/** Vrai pendant la recharge : l'antenne est repliée, le brouillage coupé, la Régie arrêtée et exposée. */
export function regieRepliee(h: Pick<Human, 'cd3' | 'nac'>): boolean {
  return h.cd3 === 1 && regieAntenneVive(h);
}

/** Vie maximale de l'antenne (pour normaliser sa jauge). */
export function regieAntenneMax(maxHp: number): number {
  return Math.round(maxHp * BOSS.regie.antenne);
}
