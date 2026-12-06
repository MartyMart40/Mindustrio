/**
 * CONSIGNES (sim-06) : ce qu'une couveuse ou une matrice fait éclore, et la posture de ses
 * créatures. Les créatures lisent la posture de leur foyer à chaque décision : changer la
 * consigne agit tout de suite sur la meute vivante.
 */
import { CREATURES, ORGANS, POSTURES } from '../content/content';
import { serpentDebloque } from './serpent';
import type { CmdResult, CreatureId, GameState, Organ, PostureId } from './types';

/** Créature que cet organe fait éclore (Organ.hatch s'il est permis, sinon OrganDef.spawn). */
export function hatchOf(o: Organ): CreatureId | undefined {
  const def = ORGANS[o.type];
  if (o.hatch !== undefined && def.spawns !== undefined && def.spawns.includes(o.hatch)) return o.hatch;
  return def.spawn;
}

/** Posture de cet organe (absent = 'chasse'). */
export const postureOf = (o: Organ | undefined): PostureId => o?.posture ?? 'chasse';

/** Vérifie sans rien modifier qu'une consigne est valable. */
export function canOrder(state: GameState, id: number, hatch?: CreatureId, posture?: PostureId): CmdResult {
  const o = state.organs.get(id);
  if (!o) return { ok: false, reason: 'Organe introuvable.' };
  const def = ORGANS[o.type];
  if (def.spawn === undefined) return { ok: false, reason: 'Seules les couveuses et les matrices reçoivent une consigne.' };
  if (hatch === undefined && posture === undefined) return { ok: false, reason: 'Consigne vide.' };
  if (hatch !== undefined && !(def.spawns ?? [def.spawn]).includes(hatch)) return { ok: false, reason: `Cet organe ne fait pas éclore ce type de créature.` };
  if (hatch !== undefined && CREATURES[hatch].serpent === true && !serpentDebloque(state)) return { ok: false, reason: 'Le Serpent céleste se débloque après deux méga-bibittes différentes écloses.' };
  if (posture !== undefined && POSTURES[posture] === undefined) return { ok: false, reason: 'Consigne inconnue.' };
  return { ok: true };
}

/** Commande 'consigne'. Une valeur par défaut (OrganDef.spawn, 'chasse') efface le champ. */
export function setOrders(state: GameState, id: number, hatch?: CreatureId, posture?: PostureId): CmdResult {
  const check = canOrder(state, id, hatch, posture);
  if (!check.ok) return check;
  const o = state.organs.get(id) as Organ;
  if (hatch !== undefined) { if (hatch === ORGANS[o.type].spawn) delete o.hatch; else o.hatch = hatch; }
  if (posture !== undefined) { if (posture === 'chasse') delete o.posture; else o.posture = posture; }
  return { ok: true };
}
