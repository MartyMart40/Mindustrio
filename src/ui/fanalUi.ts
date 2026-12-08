/**
 * Fanal côté interface : lignes de l'infobulle (fiche) et conseils. Logique pure et textes, sans DOM.
 */
import { FANAL, ORGANS, STAGE_NAMES } from '../content/content';
import { estNuit } from '../sim/noctule';
import { fanalRecharge } from '../sim/fanal';
import type { GameState, Organ } from '../sim/types';
import { TPS } from '../sim/types';

/** Lignes de l'infobulle d'un fanal posé : son état (inerte le jour, allumé, en recharge) et son rôle. */
export function lignesFanal(state: GameState, o: Organ): { t: string; cls?: string }[] {
  if (o.building > 0 || !o.connected) return [];
  const out: { t: string; cls?: string }[] = [];
  const s = fanalRecharge(state, o);
  if (s > 0) out.push({ t: 'En recharge : éteint encore ' + s + ' s, il n’attire plus personne', cls: 'vx-tip-bad' });
  else if (estNuit(state)) out.push({ t: 'Allumé : les humains à moins de ' + FANAL.rayon + ' tuiles viennent le frapper', cls: 'vx-tip-ok' });
  else out.push({ t: 'Inerte de jour : il s’allume à la nuit', cls: 'vx-tip-dim' });
  out.push({ t: 'Les noctules chassent mieux autour de lui. Touché fort, il s’éteint ' + Math.round(FANAL.calme / TPS) + ' s', cls: 'vx-tip-dim' });
  return out;
}

/** Conseil donné la première fois qu'un fanal s'allume. */
export function conseilFanal(): string {
  return 'Ton fanal s’est allumé : les humains à moins de ' + FANAL.rayon + ' tuiles le prennent pour cible. Pose des épines autour, ou un perchoir à côté : les noctules y chassent mieux.';
}

/** Conseil de stade : quand le fanal deviendra disponible. */
export function conseilStadeFanal(stage: number): string | null {
  const def = ORGANS.fanal;
  if (stage !== def.stage) return null;
  return 'Au stade ' + STAGE_NAMES[def.stage] + ', le Fanal peut s’allumer la nuit : il attire les humains loin de tes organes fragiles, vers tes pièges.';
}
