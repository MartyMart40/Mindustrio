/**
 * PONT AÉRIEN : l'organe 'pont' (greffé sur un tentacule, au bord d'un obstacle) gonfle un ballon de chair qui porte une
 * liane. Le joueur désigne la tuile d'arrivée sur l'autre rive (commande 'pont') ; après PONT.fly tics de vol, une liane
 * de segments ordinaires (Segment.aerien) relie les deux rives : elle transporte, étale le tapis à l'arrivée et se
 * prolonge par de nouveaux tentacules comme n'importe quel segment. Elle est fragile (PONT.hp) et seuls les humains qui
 * touchent l'air la prennent pour cible (voir combat.ts). Aucune part de hasard : le tracé et le vol ne dépendent que de l'état.
 * Le vol vit dans Organ.pont (sauvegardé avec l'organe), les segments de liane dans la sauvegarde des segments.
 */
import { NODES, ORGANS, PONT } from '../content/content';
import { canAfford, gain, pay } from './stock';
import { denseOf } from './dense';
import { isBrainTile, rebuildDerived } from './tentacles';
import type { CmdResult, GameState, Organ, Pt, Segment } from './types';
import { NodeKind, Terrain, tkey } from './types';
import { nodeAt, terrainAt } from './world';

/** Ce que ferait un lancement : le tracé (tuiles de la liane, de la première à l'arrivée) et ce qu'il coûte. */
export interface PontPlan extends CmdResult {
  path: Pt[];
  /** tuiles de liane à créer (celles d'une liane précédente encore en place ne comptent pas) */
  neuves: number;
}

/** Vrai si la tuile bloque les tentacules (eau ou roche non franchissable), donc justifie un pont. */
export function obstacle(state: GameState, x: number, y: number): boolean {
  const t = terrainAt(state, x, y);
  return (t === Terrain.Eau && !state.evo.crossWater) || (t === Terrain.Roche && !state.evo.crossRock) || t === Terrain.Lave;
}

/**
 * Chemin en escalier (4 voisins) de (x0, y0), exclu, à (x1, y1), inclus : à chaque pas on avance sur l'axe le plus en retard
 * sur la droite idéale (entiers seulement, donc identique partout).
 */
export function pontPath(x0: number, y0: number, x1: number, y1: number): Pt[] {
  const dx = x1 - x0, dy = y1 - y0;
  const ax = Math.abs(dx), ay = Math.abs(dy), sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
  const out: Pt[] = [];
  let x = x0, y = y0, ix = 0, iy = 0;
  while (ix < ax || iy < ay) {
    if (ix < ax && (iy >= ay || (2 * ix + 1) * ay <= (2 * iy + 1) * ax)) { x += sx; ix++; } else { y += sy; iy++; }
    out.push({ x, y });
  }
  return out;
}

const isPont = (o: Organ | undefined): o is Organ => o !== undefined && ORGANS[o.type].pont === true;

/** Contrôle du tracé (hors coût et hors état du ballon) : tuiles libres, obstacle à franchir, arrivée sur du sol. */
function checkPath(state: GameState, o: Organ, tx: number, ty: number): PontPlan {
  const bad = (reason: string, path: Pt[] = [], neuves = 0): PontPlan => ({ ok: false, reason, path, neuves });
  const len = Math.abs(tx - o.x) + Math.abs(ty - o.y);
  if (len === 0) return bad('Choisis l’autre rive.');
  if (len > PONT.range) return bad(`Trop loin : ${PONT.range} tuiles au plus.`);
  const path = pontPath(o.x, o.y, tx, ty);
  let seen = false, neuves = 0;
  for (let i = 0; i < path.length; i++) {
    const { x, y } = path[i];
    const k = tkey(x, y);
    const last = i === path.length - 1;
    if (isBrainTile(state, x, y)) return bad('Le cerveau barre la liane.', path);
    if (state.organAt.has(k)) return bad('Un organe barre la liane.', path);
    const seg = state.segments.get(k);
    if (seg !== undefined && seg.aerien !== true) return bad('Un tentacule barre la liane.', path);
    if (seg === undefined) neuves++;
    if (obstacle(state, x, y)) {
      if (last) return bad('Pose l’arrivée sur du sol.', path);
      seen = true;
    }
  }
  if (!seen) return bad('Aucun obstacle à franchir ici : pousse un tentacule.', path);
  if (neuves === 0) return bad('La liane est déjà tendue.', path);
  return { ok: true, path, neuves };
}

/** Aperçu PUR d'un lancement du ballon de l'organe `id` vers (tx, ty) : tracé, coût, et raison d'un refus. */
export function planPont(state: GameState, id: number, tx: number, ty: number): PontPlan {
  const o = state.organs.get(id);
  const bad = (reason: string): PontPlan => ({ ok: false, reason, path: [], neuves: 0 });
  if (!isPont(o)) return bad('Ce n’est pas un Pont aérien.');
  if (o.building > 0) return bad('Le ballon gonfle encore.');
  if (!o.connected) return bad('Le ballon est coupé du réseau.');
  if (o.pont !== undefined) return bad('Le ballon est déjà en vol.');
  const origine = state.segments.get(tkey(o.x, o.y));
  if (origine === undefined || !origine.connected) return bad('Le tentacule du ballon est coupé.');
  const plan = checkPath(state, o, Math.floor(tx), Math.floor(ty));
  if (!plan.ok) return plan;
  if (!canAfford(state, PONT.perTile, plan.neuves * state.evo.mods.growthCost)) return { ...plan, ok: false, reason: 'Pas assez de biomasse.' };
  return plan;
}

/** Commande 'pont' : paie les tuiles neuves et lance le vol. */
export function lancerPont(state: GameState, id: number, tx: number, ty: number): CmdResult {
  const plan = planPont(state, id, tx, ty);
  if (!plan.ok) return { ok: false, reason: plan.reason };
  const o = state.organs.get(id) as Organ;
  pay(state, PONT.perTile, plan.neuves * state.evo.mods.growthCost);
  const x = Math.floor(tx), y = Math.floor(ty);
  o.pont = { tx: x, ty: y, t: PONT.fly, n: PONT.fly, p: plan.neuves };
  state.events.push({ type: 'pontVol', x: o.x, y: o.y, tx: x, ty: y });
  return { ok: true };
}

/** Le ballon est arrivé : la liane est tendue (les tuiles déjà en place sont gardées), ou le vol échoue et tout est remboursé. */
function arriver(state: GameState, o: Organ): void {
  const v = o.pont;
  if (v === undefined) return;
  delete o.pont;
  const refund = (): void => {
    gain(state, PONT.perTile, v.p * state.evo.mods.growthCost);
    state.events.push({ type: 'pontRate', x: v.tx, y: v.ty });
  };
  const origine = state.segments.get(tkey(o.x, o.y));
  if (origine === undefined || !origine.connected) { refund(); return; }
  const plan = checkPath(state, o, v.tx, v.ty);
  if (!plan.ok || plan.path.length === 0) { refund(); return; }
  const maxHp = PONT.hp * state.evo.mods.organHp;
  let parent = tkey(o.x, o.y);
  let creees = 0;
  for (let i = 0; i < plan.path.length; i++) {
    const { x, y } = plan.path[i];
    const k = tkey(x, y);
    if (!state.segments.has(k)) {
      const node = nodeAt(state, x, y);
      const seg: Segment = {
        x, y, parent, hp: maxHp, maxHp, flowed: 0, level: 1, item: null, progress: 0,
        // seule l'arrivée s'enracine sur un gisement (comme le bout d'une pousse)
        rooted: i === plan.path.length - 1 && node !== null && node.amount > 0 && NODES[node.kind] !== undefined && node.kind !== NodeKind.Aucun,
        absorbTimer: 0, connected: true, organ: 0, rr: 0, aerien: true,
      };
      denseOf(state.segments).put(k, seg);
      creees++;
    }
    parent = k;
  }
  state.stats.segmentsGrown += creees;
  state.dirty = true;
  rebuildDerived(state);
  state.events.push({ type: 'pontRelie', x: o.x, y: o.y, tx: v.tx, ty: v.ty, n: creees });
}

/** Un tic : les ballons en vol avancent (à l'arrêt si le ballon est coupé du réseau) et arrivent. */
export function tickPont(state: GameState): void {
  if (state.organs.size === 0) return;
  for (const o of state.organs.values()) {
    const v = o.pont;
    if (v === undefined || !o.connected || o.building > 0) continue;
    if (--v.t <= 0) arriver(state, o);
  }
}

/** Poids des ballons en vol dans l'entretien du cerveau (en créatures). */
export function pontCharge(state: GameState): number {
  let n = 0;
  for (const o of state.organs.values()) if (o.pont !== undefined) n++;
  return n * PONT.upkeep;
}

/** Avancement du vol de 0 à 1 (le rendu et la fiche), ou -1 si le ballon est au repos. */
export function pontAvance(o: Organ): number {
  const v = o.pont;
  return v === undefined ? -1 : Math.max(0, Math.min(1, 1 - v.t / Math.max(1, v.n)));
}
