/**
 * ORGANES : pose, pousse de l'organe, digesteurs, couveuses, dégâts.
 * (les tirs des organes de défense sont dans combat.ts ; la digestion en ligne
 * se fait dans tentacles.ts, au passage des paquets)
 */
import { ORGANS, STAGE_NAMES } from '../content/content';
import { spawnCreature } from './combat';
import { canAfford, pay } from './stock';
import { isBrainTile } from './tentacles';
import type { CmdResult, GameState, Organ, OrganId } from './types';
import { Terrain, TPS, tkey } from './types';
import { nodeAt, terrainAt } from './world';

/** Points de vie perdus par seconde par un organe coupé du réseau. */
const ORPHAN_DECAY_PER_SEC = 4;

/** Vérifie sans rien modifier : stade, coût, emplacement. */
export function canPlaceOrgan(state: GameState, organ: OrganId, x: number, y: number): CmdResult {
  const def = ORGANS[organ];
  if (!def) return { ok: false, reason: 'Organe inconnu.' };
  if (state.evo.stage < def.stage) {
    return { ok: false, reason: `Stade ${STAGE_NAMES[def.stage] ?? def.stage} requis.` };
  }
  if (!canAfford(state, def.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };

  const k = tkey(x, y);
  const seg = state.segments.get(k);
  if (state.organAt.has(k) || (seg !== undefined && seg.organ !== 0)) {
    return { ok: false, reason: 'Déjà un organe ici.' };
  }
  if (def.place === 'ligne') {
    if (!seg) return { ok: false, reason: 'Se greffe sur un tentacule.' };
    if (!seg.connected) return { ok: false, reason: 'Ce tentacule est coupé du cerveau.' };
    return { ok: true };
  }
  if (seg) return { ok: false, reason: 'Un tentacule occupe cette tuile.' };
  if (isBrainTile(state, x, y)) return { ok: false, reason: 'Le cerveau occupe cette tuile.' };
  if (!state.tapis.has(k)) return { ok: false, reason: 'Hors du tapis vivant.' };
  if (terrainAt(state, x, y) !== Terrain.Sol) return { ok: false, reason: 'Terrain impraticable.' };
  if (nodeAt(state, x, y) !== null) return { ok: false, reason: 'Une ressource occupe cette tuile.' };
  return { ok: true };
}

export function placeOrgan(state: GameState, organ: OrganId, x: number, y: number): CmdResult {
  const check = canPlaceOrgan(state, organ, x, y);
  if (!check.ok) return check;
  const def = ORGANS[organ];
  if (!pay(state, def.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };
  const maxHp = def.hp * state.evo.mods.organHp;
  const o: Organ = {
    id: state.nextId++, type: organ, x, y,
    hp: maxHp, maxHp, connected: true, cooldown: 0, building: def.buildTicks,
  };
  state.organs.set(o.id, o);
  const k = tkey(x, y);
  state.organAt.set(k, o.id);
  if (def.place === 'ligne') {
    const seg = state.segments.get(k);
    if (seg) seg.organ = o.id;
  }
  return { ok: true };
}

function removeOrgan(state: GameState, o: Organ): void {
  state.organs.delete(o.id);
  const k = tkey(o.x, o.y);
  if (state.organAt.get(k) === o.id) state.organAt.delete(k);
  const seg = state.segments.get(k);
  if (seg && seg.organ === o.id) seg.organ = 0;
  // organAt et Segment.organ sont tenus à jour ici : rien d'autre n'est dérivé d'un
  // organe, donc pas de dirty (une reconstruction complète coûterait cher en plein assaut).
}

/** Inflige des dégâts à un organe ; le retire s'il meurt. */
export function damageOrgan(state: GameState, id: number, dmg: number): void {
  const o = state.organs.get(id);
  if (!o) return;
  o.hp -= dmg;
  if (o.hp <= 0) removeOrgan(state, o);
}

/** Pousse des organes en construction, couveuses. */
export function tickOrgans(state: GameState): void {
  if (state.organs.size === 0) return;
  const decay = ORPHAN_DECAY_PER_SEC / TPS;
  let cap = 0;
  let broods: Organ[] | null = null;
  for (const o of state.organs.values()) {
    if (!o.connected) {
      o.hp -= decay;
      if (o.hp <= 0) removeOrgan(state, o);
      continue;
    }
    if (o.building > 0) { o.building--; continue; }
    const def = ORGANS[o.type];
    if (def.spawn !== undefined) {
      cap += def.brood ?? 0;
      (broods ??= []).push(o);
    }
  }
  if (broods === null) return;
  for (const o of broods) {
    if (o.cooldown > 0) { o.cooldown--; continue; }
    const def = ORGANS[o.type];
    if (def.spawn === undefined || state.creatures.size >= cap) continue;
    if (def.spawnCost && !pay(state, def.spawnCost)) continue;
    spawnCreature(state, def.spawn, o.x + 0.5, o.y + 0.5);
    o.cooldown = def.spawnTicks ?? 0;
  }
}
