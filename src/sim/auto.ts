/**
 * Planificateurs de l'automatisation au doigt.
 * Tout est PUR ici : lecture seule de l'état (jamais d'écriture dans `state`), aucun
 * `rngNext`, aucun événement. L'interface envoie ensuite des commandes ordinaires.
 */
import { ORGANS } from '../content/content';
import { canPlaceOrgan } from './organs';
import { assaultRoute } from './path';
import { brainRadius } from './tentacles';
import type { Cost, GameState, OrganId } from './types';
import type { Pt } from './types';
import { TPS, tkey, tkeyX, tkeyY } from './types';

export const AUTO = {
  /** organes posés au plus par un geste « Fais-le » */
  maxParGeste: 6,
  /** biomasse que la règle automatique ne dépense jamais */
  reserve: 120,
  /** organes posés au plus par passage de la règle automatique */
  maxRegle: 2,
  /** tics de jeu entre deux passages de la règle, et repos du bouton après un geste */
  regleTicks: 2 * TPS,
  reposTicks: 4 * TPS,
  /** renfort : nombre de tuiles de route sur le tapis examinées depuis l'entrée */
  front: 24,
  /** renfort : écart minimal (distance de Tchebychev) entre deux poses d'un même plan */
  ecart: 2,
};

export interface AutoPose { organ: OrganId; x: number; y: number }
export interface AutoPlan {
  /** poses payables, dans l'ordre où les envoyer */
  poses: AutoPose[];
  /** coût total des poses */
  cout: Cost;
  /** emplacements valides trouvés, payables ou non (toujours >= poses.length) */
  valides: number;
}
export interface AutoOpts { reserve?: number; max?: number }

/** Voisines en anneau (Tchebychev 1 puis 2), triées par distance, puis dy, puis dx. */
const ANNEAU: { dx: number; dy: number }[] = (() => {
  const l: { dx: number; dy: number }[] = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx !== 0 || dy !== 0) l.push({ dx, dy });
  const ring = (o: { dx: number; dy: number }): number => Math.max(Math.abs(o.dx), Math.abs(o.dy));
  l.sort((a, b) => ring(a) - ring(b) || a.dx * a.dx + a.dy * a.dy - (b.dx * b.dx + b.dy * b.dy) || a.dy - b.dy || a.dx - b.dx);
  return l;
})();

function vide(): AutoPlan { return { poses: [], cout: {}, valides: 0 }; }

/** Budget : copie du stock, la réserve ne protège que la biomasse. */
export class Budget {
  private readonly stock: Record<string, number>;
  constructor(state: GameState, private readonly reserve: number) { this.stock = { ...state.stock } as Record<string, number>; }
  payable(cost: Cost): boolean {
    for (const m of Object.keys(cost)) {
      const c = (cost as Record<string, number>)[m] ?? 0;
      if ((this.stock[m] ?? 0) - c < (m === 'biomasse' ? this.reserve : 0)) return false;
    }
    return true;
  }
  retirer(cost: Cost, total: Cost): void {
    for (const m of Object.keys(cost)) {
      const c = (cost as Record<string, number>)[m] ?? 0;
      this.stock[m] = (this.stock[m] ?? 0) - c;
      (total as Record<string, number>)[m] = ((total as Record<string, number>)[m] ?? 0) + c;
    }
  }
}

/** Reposer les organes détruits (cicatrices), de la plus récente à la plus ancienne. */
export function planRemplacer(state: GameState, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const max = opts.max ?? AUTO.maxParGeste;
  const budget = new Budget(state, opts.reserve ?? 0);
  for (let i = state.scars.length - 1; i >= 0; i--) {
    const c = state.scars[i];
    const def = ORGANS[c.type];
    if (!def) continue;
    let ok = false;
    try { ok = canPlaceOrgan(state, c.type, c.x, c.y, true).ok; } catch { ok = false; }
    if (!ok) continue;
    plan.valides++;
    if (plan.poses.length < max && budget.payable(def.cost)) {
      budget.retirer(def.cost, plan.cout);
      plan.poses.push({ organ: c.type, x: c.x, y: c.y });
    }
  }
  return plan;
}

/** Poser n organes de tir (épines, aiguillons) près de la route de l'assaut, sur le tapis. */
export function planRenfort(state: GameState, organ: OrganId, n: number, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const def = ORGANS[organ];
  if (n <= 0 || !def || def.range === undefined || def.damage === undefined || def.place === 'ligne') return plan;
  let pts: { x: number; y: number }[] = [];
  try { pts = assaultRoute(state); } catch { pts = []; }
  if (pts.length === 0) return plan;

  // route densifiée tuile par tuile (comme drawRoute du rendu)
  const surRoute = new Set<number>();
  const ordre: { x: number; y: number }[] = [];
  const vu = new Set<number>();
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], m = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let k = 0; k < m; k++) {
      const tx = Math.floor(a.x + ((b.x - a.x) * k) / m), ty = Math.floor(a.y + ((b.y - a.y) * k) / m);
      const key = tkey(tx, ty);
      surRoute.add(key);
      if (!vu.has(key)) { vu.add(key); ordre.push({ x: tx, y: ty }); }
    }
  }
  const R = brainRadius(state) + 1;
  const front: { x: number; y: number }[] = [];
  for (const t of ordre) {
    if (front.length >= AUTO.front) break;
    if (!state.tapis.has(tkey(t.x, t.y))) continue;
    if (Math.abs(t.x - state.brain.x) <= R && Math.abs(t.y - state.brain.y) <= R) continue;
    front.push(t);
  }

  const budget = new Budget(state, opts.reserve ?? 0);
  const cible = Math.min(n, opts.max ?? AUTO.maxParGeste);
  for (const t of front) {
    if (plan.poses.length >= cible) break;
    for (const o of ANNEAU) {
      const x = t.x + o.dx, y = t.y + o.dy;
      if (surRoute.has(tkey(x, y))) continue;
      let loin = true;
      for (const p of plan.poses) if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) < AUTO.ecart) { loin = false; break; }
      if (!loin) continue;
      let ok = false;
      try { ok = canPlaceOrgan(state, organ, x, y, true).ok; } catch { ok = false; }
      if (!ok) continue;
      plan.valides++;
      if (!budget.payable(def.cost)) return plan;
      budget.retirer(def.cost, plan.cout);
      plan.poses.push({ organ, x, y });
      break;
    }
  }
  return plan;
}

/**
 * Spawner de tapis pour atteindre une cible hors du tapis : la tuile de tapis valide la plus proche de la cible
 * (égalité : y puis x les plus petits). Plan vide si la cible est déjà sur le tapis, si aucune tuile ne convient
 * ou si elle reste hors de portée (plus de deux fois le rayon du tapis du spawner). Lecture seule.
 */
export function planSpawner(state: GameState, cible: Pt, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const def = ORGANS.spawner;
  if (!def || state.tapis.has(tkey(cible.x, cible.y))) return plan;
  const portee = 2 * (def.tapisRadius ?? 4);
  let best: Pt | null = null;
  let bestD = Infinity;
  for (const k of state.tapis) {
    const x = tkeyX(k), y = tkeyY(k);
    const d = (x - cible.x) ** 2 + (y - cible.y) ** 2;
    if (d > portee * portee || d > bestD) continue;
    if (d === bestD && best && (y > best.y || (y === best.y && x > best.x))) continue;
    let ok = false;
    try { ok = canPlaceOrgan(state, 'spawner', x, y, true).ok; } catch { ok = false; }
    if (!ok) continue;
    best = { x, y }; bestD = d;
  }
  if (!best) return plan;
  plan.valides = 1;
  const budget = new Budget(state, opts.reserve ?? 0);
  if (budget.payable(def.cost)) { budget.retirer(def.cost, plan.cout); plan.poses.push({ organ: 'spawner', x: best.x, y: best.y }); }
  return plan;
}

/**
 * Organes d'usine (glandes, digesteurs) sur le tapis, au plus près du cerveau : les tuiles les plus proches
 * d'abord (égalité : y puis x les plus petits), hors du cerveau, écartées de AUTO.ecart entre elles. Lecture seule.
 */
export function planUsine(state: GameState, organ: OrganId, n: number, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const def = ORGANS[organ];
  if (n <= 0 || !def || def.place !== 'tapis') return plan;
  const R = brainRadius(state) + 1;
  const bx = state.brain.x, by = state.brain.y;
  const cand: { x: number; y: number; d: number }[] = [];
  for (const k of state.tapis) {
    const x = tkeyX(k), y = tkeyY(k);
    if (Math.abs(x - bx) <= R && Math.abs(y - by) <= R) continue;
    cand.push({ x, y, d: (x - bx) ** 2 + (y - by) ** 2 });
  }
  cand.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  const budget = new Budget(state, opts.reserve ?? 0);
  const cible = Math.min(n, opts.max ?? AUTO.maxParGeste);
  for (const t of cand) {
    if (plan.poses.length >= cible) break;
    let loin = true;
    for (const p of plan.poses) if (Math.max(Math.abs(p.x - t.x), Math.abs(p.y - t.y)) < AUTO.ecart) { loin = false; break; }
    if (!loin) continue;
    let ok = false;
    try { ok = canPlaceOrgan(state, organ, t.x, t.y, true).ok; } catch { ok = false; }
    if (!ok) continue;
    plan.valides++;
    if (!budget.payable(def.cost)) return plan;
    budget.retirer(def.cost, plan.cout);
    plan.poses.push({ organ, x: t.x, y: t.y });
  }
  return plan;
}
