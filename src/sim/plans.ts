/**
 * Plans à coller : copier un groupe d'organes du tapis, le coller ailleurs.
 * Tout est PUR ici : lecture seule de l'état (jamais d'écriture dans `state`), aucun
 * `rngNext`, aucun événement. L'interface envoie ensuite des commandes ordinaires
 * (`organe`, `regler`, `consigne`).
 */
import { MYCELIUM_SPACING, ORGANS } from '../content/content';
import { Budget } from './auto';
import type { AutoOpts, AutoPose } from './auto';
import { canPlaceOrgan } from './organs';
import type { Command, Cost, CreatureId, GameState, OrganId, PostureId } from './types';
import { tkey } from './types';

export const PLANS = {
  /** rayon de capture autour de l'organe touché (distance de Tchebychev) */
  rayon: 3,
  /** organes au plus dans un plan */
  maxItems: 12,
  /** plans gardés */
  maxPlans: 3,
};

/** Un organe du plan, en décalage depuis l'ancre (l'organe touché : dx = 0, dy = 0). */
export interface PlanItem {
  organ: OrganId; dx: number; dy: number;
  rate?: number; recipe?: number; hatch?: CreatureId; posture?: PostureId;
}
export interface PlanPose extends AutoPose { rate?: number; recipe?: number; hatch?: CreatureId; posture?: PostureId }
export interface CollePlan {
  /** poses payables, dans l'ordre où les envoyer */
  poses: PlanPose[];
  cout: Cost;
  /** emplacements valides, payables ou non */
  valides: number;
  /** organes du plan qui ne seront pas posés (emplacement refusé ou trop cher) */
  refus: AutoPose[];
  /** organes connus du plan (poses.length + refus.length) */
  total: number;
}

/** Le groupe d'organes du tapis autour de l'organe touché (lui en premier), avec leurs réglages. */
export function capturerPlan(state: GameState, organId: number): PlanItem[] {
  const a = state.organs.get(organId);
  if (!a || !ORGANS[a.type] || ORGANS[a.type].place === 'ligne') return [];
  const l: PlanItem[] = [];
  for (const o of state.organs.values()) {
    const def = ORGANS[o.type];
    if (!def || def.place === 'ligne') continue;
    const dx = o.x - a.x, dy = o.y - a.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > PLANS.rayon) continue;
    const it: PlanItem = { organ: o.type, dx, dy };
    if (o.rate !== undefined) it.rate = o.rate;
    if (o.recipe !== undefined) it.recipe = o.recipe;
    if (o.hatch !== undefined) it.hatch = o.hatch;
    if (o.posture !== undefined) it.posture = o.posture;
    l.push(it);
  }
  l.sort((p, q) => p.dx * p.dx + p.dy * p.dy - (q.dx * q.dx + q.dy * q.dy) || p.dy - q.dy || p.dx - q.dx);
  return l.slice(0, PLANS.maxItems);
}

/** Ce que coller le plan avec l'ancre en (x, y) poserait, sans rien écrire. */
export function planColler(state: GameState, items: PlanItem[], x: number, y: number, opts: AutoOpts = {}): CollePlan {
  const plan: CollePlan = { poses: [], cout: {}, valides: 0, refus: [], total: 0 };
  const max = opts.max ?? PLANS.maxItems;
  const budget = new Budget(state, opts.reserve ?? 0);
  for (const it of items) {
    const def = ORGANS[it.organ];
    if (!def) continue;
    const tx = x + it.dx, ty = y + it.dy;
    let ok = false;
    try { ok = canPlaceOrgan(state, it.organ, tx, ty, true).ok; } catch { ok = false; }
    if (ok && it.organ === 'mycelium') {
      for (const p of plan.poses) {
        if (p.organ === 'mycelium' && (p.x - tx) * (p.x - tx) + (p.y - ty) * (p.y - ty) < MYCELIUM_SPACING * MYCELIUM_SPACING) { ok = false; break; }
      }
    }
    if (!ok) { plan.refus.push({ organ: it.organ, x: tx, y: ty }); continue; }
    plan.valides++;
    if (plan.poses.length < max && budget.payable(def.cost)) {
      budget.retirer(def.cost, plan.cout);
      const pose: PlanPose = { organ: it.organ, x: tx, y: ty };
      if (it.rate !== undefined) pose.rate = it.rate;
      if (it.recipe !== undefined) pose.recipe = it.recipe;
      if (it.hatch !== undefined) pose.hatch = it.hatch;
      if (it.posture !== undefined) pose.posture = it.posture;
      plan.poses.push(pose);
    } else {
      plan.refus.push({ organ: it.organ, x: tx, y: ty });
    }
  }
  plan.total = plan.poses.length + plan.refus.length;
  return plan;
}

/** Commandes de réglage et de consigne à envoyer une fois les poses faites. */
export function reglagesDuPlan(state: GameState, poses: PlanPose[]): Command[] {
  const cmds: Command[] = [];
  for (const p of poses) {
    const id = state.organAt.get(tkey(p.x, p.y));
    const o = id === undefined ? undefined : state.organs.get(id);
    if (!o || o.type !== p.organ) continue;
    if (p.rate !== undefined || p.recipe !== undefined) cmds.push({ type: 'regler', id: o.id, rate: p.rate, recipe: p.recipe });
    if (p.hatch !== undefined || p.posture !== undefined) cmds.push({ type: 'consigne', id: o.id, hatch: p.hatch, posture: p.posture });
  }
  return cmds;
}
