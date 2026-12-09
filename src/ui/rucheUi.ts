/**
 * Ruche flottante côté interface : libellé du bouton de la fiche, lignes de l'infobulle, texte de la barre de confirmation de la
 * visée, conseil. Logique pure et textes, sans DOM ; l'état (ruche en visée, tuile choisie) vit dans app.ts.
 */
import { gesteVerbe } from './geste';
import { ORGANS, RUCHE, STAGE_NAMES } from '../content/content';
import { planRuche } from '../sim/ruche';
import type { GameState, Organ, Pt } from '../sim/types';

/** Libellé du bouton de la fiche. */
export const LIBELLE_DEPLACER_RUCHE = 'Déplacer';

/** Bouton de la fiche : présent quand la ruche est en l'air, mobile et reliée. */
export function libelleRuche(o: Organ): string | undefined {
  if (ORGANS[o.type].ruchevol !== true || o.building > 0 || !o.connected || o.ruche === undefined || o.ruche.z < 1) return undefined;
  return LIBELLE_DEPLACER_RUCHE;
}

/** Lignes de l'infobulle d'une ruche flottante posée. */
export function lignesRuche(o: Organ): { t: string; cls?: string }[] {
  if (o.building > 0 || !o.connected) return [];
  const r = o.ruche;
  if (r === undefined || r.z < 1) return [{ t: 'La ruche s’élève…', cls: 'vx-tip-ok' }];
  const out: { t: string; cls?: string }[] = [];
  if (r.tx !== undefined && r.ty !== undefined) out.push({ t: 'En route, à ' + Math.round(Math.hypot(r.tx + 0.5 - r.x, r.ty + 0.5 - r.y)) + ' tuiles de sa destination', cls: 'vx-tip-ok' });
  else out.push({ t: 'Prête : ' + gesteVerbe() + ' « ' + LIBELLE_DEPLACER_RUCHE + ' » puis un point de la carte (' + RUCHE.range + ' tuiles au plus de la colonie)', cls: 'vx-tip-ok' });
  out.push({ t: 'Vie de la ruche : ' + Math.max(0, Math.ceil(r.hp)) + ' / ' + Math.ceil(RUCHE.hp), cls: 'vx-tip-dim' });
  return out;
}

/** La barre de confirmation de la visée : consigne tant qu'aucune tuile n'est choisie, puis raison d'un refus ou départ. */
export function barreRuche(state: GameState, id: number, to: Pt | null): { text: string; ok: boolean; action: string } {
  if (to === null) return { text: gesteVerbe(true) + ' un point de la carte (' + RUCHE.range + ' tuiles au plus de la colonie).', ok: false, action: LIBELLE_DEPLACER_RUCHE };
  const plan = planRuche(state, id, to.x, to.y);
  if (!plan.ok) return { text: plan.reason || 'Déplacement impossible.', ok: false, action: LIBELLE_DEPLACER_RUCHE };
  const o = state.organs.get(id);
  const d = o?.ruche === undefined ? 0 : Math.round(Math.hypot(to.x + 0.5 - o.ruche.x, to.y + 0.5 - o.ruche.y));
  const sec = Math.round(d / RUCHE.speed);
  return { text: 'La ruche dérive sur ' + d + ' tuiles, environ ' + sec + ' s. Aucun coût.', ok: true, action: LIBELLE_DEPLACER_RUCHE };
}

/** Conseil donné quand la ruche s'élève pour la première fois. */
export function conseilRuche(): string {
  return 'Ta ruche flotte : sélectionne-la et ' + gesteVerbe() + ' « ' + LIBELLE_DEPLACER_RUCHE + ' » pour la mener au-dessus d’un front. Elle lâche des dards, repère les humains et rallie tes frelons, mais les tireurs antiaériens l’abattent.';
}

/** Conseil de stade : quand la ruche deviendra disponible. */
export function conseilStadeRuche(stage: number): string | null {
  const def = ORGANS.ruchevol;
  if (stage !== def.stage) return null;
  return 'Au stade ' + STAGE_NAMES[def.stage] + ', la Ruche flottante peut s’élever et partir où tu veux, retenue par un fil de soie.';
}
