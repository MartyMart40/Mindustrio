/**
 * Vessie-sentinelle côté interface : libellé du bouton de la fiche, lignes de l'infobulle, texte de la barre de confirmation de la
 * visée, conseils. Logique pure et textes, sans DOM ; l'état (vessie en visée, tuile choisie) est tenu par app.ts avec celui de la ruche.
 */
import { gesteVerbe } from './geste';
import { ORGANS, STAGE_NAMES, VESSIE } from '../content/content';
import { planVessie } from '../sim/vessie';
import type { GameState, Organ, Pt } from '../sim/types';

/** Libellé du bouton de la fiche. */
export const LIBELLE_DEPLACER_VESSIE = 'Déplacer';

/** Bouton de la fiche : présent quand la vessie est en l’air, mobile et reliée. */
export function libelleVessie(o: Organ): string | undefined {
  if (ORGANS[o.type].vessie !== true || o.building > 0 || !o.connected || o.vessie === undefined || o.vessie.z < 1) return undefined;
  return LIBELLE_DEPLACER_VESSIE;
}

/** Lignes de l'infobulle d'une vessie-sentinelle posée. */
export function lignesVessie(o: Organ): { t: string; cls?: string }[] {
  if (o.building > 0 || !o.connected) return [];
  const v = o.vessie;
  if (v === undefined || v.z < 1) return [{ t: 'La vessie se gonfle…', cls: 'vx-tip-ok' }];
  const out: { t: string; cls?: string }[] = [];
  if (v.tx !== undefined && v.ty !== undefined) out.push({ t: 'En route, à ' + Math.round(Math.hypot(v.tx + 0.5 - v.x, v.ty + 0.5 - v.y)) + ' tuiles de sa destination', cls: 'vx-tip-ok' });
  else out.push({ t: 'Prête : ' + gesteVerbe() + ' « ' + LIBELLE_DEPLACER_VESSIE + ' » puis un point de la carte (' + VESSIE.range + ' tuiles au plus de la colonie)', cls: 'vx-tip-ok' });
  out.push({ t: 'Filaments sur les volants seulement, repère les humains à ' + VESSIE.sight + ' tuiles', cls: 'vx-tip-dim' });
  out.push({ t: 'Vie de la vessie : ' + Math.max(0, Math.ceil(v.hp)) + ' / ' + Math.ceil(VESSIE.hp), cls: 'vx-tip-dim' });
  return out;
}

/** La barre de confirmation de la visée : consigne tant qu'aucune tuile n'est choisie, puis raison d'un refus ou départ. */
export function barreVessie(state: GameState, id: number, to: Pt | null): { text: string; ok: boolean; action: string } {
  if (to === null) return { text: gesteVerbe(true) + ' un point de la carte (' + VESSIE.range + ' tuiles au plus de la colonie).', ok: false, action: LIBELLE_DEPLACER_VESSIE };
  const plan = planVessie(state, id, to.x, to.y);
  if (!plan.ok) return { text: plan.reason || 'Déplacement impossible.', ok: false, action: LIBELLE_DEPLACER_VESSIE };
  const o = state.organs.get(id);
  const d = o?.vessie === undefined ? 0 : Math.round(Math.hypot(to.x + 0.5 - o.vessie.x, to.y + 0.5 - o.vessie.y));
  const sec = Math.round(d / VESSIE.speed);
  return { text: 'La vessie flotte sur ' + d + ' tuiles, environ ' + sec + ' s. Aucun coût.', ok: true, action: LIBELLE_DEPLACER_VESSIE };
}

/** Conseil donné quand la vessie s'élève pour la première fois. */
export function conseilVessie(): string {
  return 'Ta vessie flotte : sélectionne-la et ' + gesteVerbe() + ' « ' + LIBELLE_DEPLACER_VESSIE + ' » pour la placer près d’un front aérien. Elle crache des filaments collants sur les volants (ils ralentissent et saignent) et repère les humains de loin, mais les tireurs antiaériens l’abattent.';
}

/** Conseil de stade : quand la vessie deviendra disponible. */
export function conseilStadeVessie(stage: number): string | null {
  const def = ORGANS.vessie;
  if (stage !== def.stage) return null;
  return 'Au stade ' + STAGE_NAMES[def.stage] + ', la Vessie-sentinelle peut flotter au-dessus de la colonie : elle ralentit et blesse les volants humains, et complète le Lance-ciel.';
}
