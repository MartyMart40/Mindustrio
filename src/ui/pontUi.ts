/**
 * Pont aérien côté interface : conseil quand on pousse vers une rive inaccessible, lignes de l'infobulle et libellés de la
 * fiche, texte de la barre de confirmation. Logique pure et textes, sans DOM ; l'état (organe en visée, tuile choisie) vit dans app.ts.
 */
import { gesteVerbe } from './geste';
import { ORGANS, PONT, STAGE_NAMES } from '../content/content';
import { obstacle, planPont, pontAvance } from '../sim/pont';
import type { GameState, Organ, Pt } from '../sim/types';
import { Terrain } from '../sim/types';
import { terrainAt } from '../sim/world';
import { costText } from './pose';

/** Libellé du bouton de la fiche. */
export const LIBELLE_LANCER_PONT = 'Lancer le pont';

/** Ce que bloque la tuile visée : l'eau, la roche, ou rien (sol, ou franchissable grâce à une évolution). */
export function obstacleVise(state: GameState, to: Pt): 'eau' | 'roche' | null {
  if (!obstacle(state, to.x, to.y)) return null;
  return terrainAt(state, to.x, to.y) === Terrain.Eau ? 'eau' : 'roche';
}

/**
 * Conseil donné quand le joueur pousse un tentacule vers une tuile que rien ne laisse franchir (eau, roche) :
 * un Pont aérien le peut, et l'évolution qui ouvre le terrain existe aussi. Null si la tuile n'est pas un obstacle.
 */
export function conseilPont(state: GameState, to: Pt): string | null {
  const ob = obstacleVise(state, to);
  if (ob === null) return null;
  const quoi = ob === 'eau' ? 'l’eau' : 'la roche';
  const evo = ob === 'eau' ? 'Racines noyées' : 'Acide lithophage';
  if (state.evo.stage < ORGANS.pont.stage) {
    return 'Au stade ' + STAGE_NAMES[ORGANS.pont.stage] + ', un Pont aérien pourra franchir ' + quoi + ' (ou l’évolution ' + evo + ').';
  }
  return 'Un Pont aérien peut franchir ' + quoi + ' : greffe-le sur le dernier tentacule, au bord, puis désigne l’autre rive. L’évolution ' + evo + ' ouvre tout le terrain, plus cher.';
}

/** Phrase de l'infobulle d'une tuile bloquante : ce qui la franchit. */
export function indiceTerrain(state: GameState, t: Terrain): string {
  const nom = t === Terrain.Eau ? 'Eau' : 'Roche';
  const evo = t === Terrain.Eau ? 'Racines noyées' : 'Acide lithophage';
  if (state.evo.stage < ORGANS.pont.stage) return nom + ' : infranchissable pour l’instant (Pont aérien au stade ' + STAGE_NAMES[ORGANS.pont.stage] + ', ou ' + evo + ')';
  return nom + ' : infranchissable, sauf par un Pont aérien ou ' + evo;
}

/** Lignes de l'infobulle d'un Pont aérien posé. */
export function lignesPont(state: GameState, o: Organ): { t: string; cls?: string }[] {
  if (o.building > 0 || !o.connected) return [];
  const f = pontAvance(o);
  if (f >= 0) return [{ t: 'Ballon en vol : ' + Math.round(f * 100) + ' %', cls: 'vx-tip-ok' }];
  const out: { t: string; cls?: string }[] = [{ t: 'Prêt : désigne une tuile de sol sur l’autre rive (' + PONT.range + ' tuiles au plus)', cls: 'vx-tip-ok' }];
  let liane = 0;
  for (const s of state.segments.values()) if (s.aerien === true) liane++;
  if (liane > 0) out.push({ t: 'Lianes aériennes : ' + liane + (liane > 1 ? ' segments' : ' segment'), cls: 'vx-tip-dim' });
  return out;
}

/** Bouton de la fiche : présent quand le ballon est gonflé, relié et au repos. */
export function libellePont(o: Organ): string | undefined {
  if (ORGANS[o.type].pont !== true || o.building > 0 || !o.connected || o.pont !== undefined) return undefined;
  return LIBELLE_LANCER_PONT;
}

/** La barre de confirmation de la visée : consigne tant qu'aucune tuile n'est choisie, puis coût et raison d'un refus. */
export function barrePont(state: GameState, id: number, to: Pt | null): { text: string; ok: boolean; action: string } {
  if (to === null) return { text: gesteVerbe(true) + ' une tuile de sol sur l’autre rive (' + PONT.range + ' tuiles au plus).', ok: false, action: LIBELLE_LANCER_PONT };
  const plan = planPont(state, id, to.x, to.y);
  if (!plan.ok) return { text: plan.reason || 'Lancement impossible.', ok: false, action: LIBELLE_LANCER_PONT };
  const cost = { biomasse: (PONT.perTile.biomasse ?? 0) * plan.neuves * state.evo.mods.growthCost };
  return { text: 'Liane de ' + plan.path.length + (plan.path.length > 1 ? ' tuiles' : ' tuile') + ' : ' + costText(cost), ok: true, action: LIBELLE_LANCER_PONT };
}
