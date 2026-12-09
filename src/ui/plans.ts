/**
 * Plans à coller : carnet (localStorage) et textes, sans DOM.
 * Le carnet garde au plus 3 plans en décalages relatifs, d'une partie à l'autre.
 */
import { gesteVerbe } from './geste';
import { ORGANS, ORGAN_ORDER } from '../content/content';
import { PLANS } from '../sim/plans';
import type { CollePlan, PlanItem } from '../sim/plans';
import type { OrganId } from '../sim/types';
import { costText } from './pose';
import type { BarreAction } from './pose';

export const PLANS_KEY = 'voracine.plans.v1';
export interface Carnet { plans: PlanItem[][]; courant: number }

let memoire: Carnet = { plans: [], courant: 0 };

function entier(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= PLANS.rayon;
}

function validerPlan(raw: unknown): PlanItem[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanItem[] = [];
  const vus = new Set<string>();
  for (const r of raw) {
    if (out.length >= PLANS.maxItems) break;
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (typeof o.organ !== 'string' || !Object.prototype.hasOwnProperty.call(ORGANS, o.organ)) continue;
    const organ = o.organ as OrganId;
    if (ORGANS[organ].place === 'ligne') continue;
    if (!entier(o.dx) || !entier(o.dy)) continue;
    const k = o.dx + ',' + o.dy;
    if (vus.has(k)) continue;
    vus.add(k);
    const it: PlanItem = { organ, dx: o.dx, dy: o.dy };
    if (typeof o.rate === 'number' && Number.isFinite(o.rate)) it.rate = o.rate;
    if (typeof o.recipe === 'number' && Number.isFinite(o.recipe)) it.recipe = o.recipe;
    if (typeof o.hatch === 'string') it.hatch = o.hatch as PlanItem['hatch'];
    if (typeof o.posture === 'string') it.posture = o.posture as PlanItem['posture'];
    out.push(it);
  }
  return out;
}

/** Nettoie une valeur lue (JSON inconnu) : jamais d'exception, toujours un carnet valide. */
export function validerCarnet(raw: unknown): Carnet {
  try {
    if (!raw || typeof raw !== 'object') return { plans: [], courant: 0 };
    const r = raw as Record<string, unknown>;
    if (!Array.isArray(r.plans)) return { plans: [], courant: 0 };
    const plans: PlanItem[][] = [];
    for (const p of r.plans) {
      const v = validerPlan(p);
      if (v.length > 0) plans.push(v);
      if (plans.length >= PLANS.maxPlans) break;
    }
    let courant = typeof r.courant === 'number' && Number.isFinite(r.courant) ? Math.floor(r.courant) : 0;
    courant = Math.max(0, Math.min(plans.length - 1, courant));
    if (plans.length === 0) courant = 0;
    return { plans, courant };
  } catch {
    return { plans: [], courant: 0 };
  }
}

export function lireCarnet(): Carnet {
  let s: string | null;
  try { s = window.localStorage.getItem(PLANS_KEY); } catch { return memoire; }
  if (s === null) return { plans: [], courant: 0 };
  try { return validerCarnet(JSON.parse(s)); } catch { return { plans: [], courant: 0 }; }
}

export function ecrireCarnet(c: Carnet): void {
  memoire = c;
  try { window.localStorage.setItem(PLANS_KEY, JSON.stringify(c)); } catch { /* sans stockage, le carnet reste en mémoire */ }
}

/** Nouveau carnet (l'ancien n'est pas modifié) : plan en tête, courant = 0. */
export function ajouterPlan(c: Carnet, items: PlanItem[]): Carnet {
  const cle = JSON.stringify(items);
  const autres = c.plans.filter((p) => JSON.stringify(p) !== cle);
  return { plans: [items, ...autres].slice(0, PLANS.maxPlans), courant: 0 };
}

/** Nouveau carnet avec le plan suivant comme plan courant (retour au premier après le dernier). */
export function planSuivant(c: Carnet): Carnet {
  if (c.plans.length === 0) return { plans: [], courant: 0 };
  return { plans: c.plans, courant: (c.courant + 1) % c.plans.length };
}

export function planCourant(c: Carnet): PlanItem[] | null {
  return c.plans[c.courant] ?? null;
}

export function resumePlan(items: PlanItem[]): string {
  const n = new Map<OrganId, number>();
  for (const it of items) n.set(it.organ, (n.get(it.organ) ?? 0) + 1);
  const parts: string[] = [];
  for (const id of ORGAN_ORDER) {
    const k = n.get(id);
    if (k) parts.push(k + ' ' + ORGANS[id].name.toLowerCase() + (k > 1 ? 's' : ''));
  }
  if (parts.length <= 3) return parts.join(', ');
  const reste = parts.slice(3).reduce((s, p) => s + parseInt(p, 10), 0);
  return parts.slice(0, 3).join(', ') + ' et ' + reste + (reste > 1 ? ' autres' : ' autre');
}

export function libelleCopier(n: number): string {
  return 'Copier le groupe (' + n + ')';
}

export function libelleColler(c: Carnet): string {
  const p = planCourant(c);
  return p ? 'Coller : ' + resumePlan(p) : '';
}

export function texteColle(p: CollePlan | null): BarreAction {
  const base = { action: 'Poser', cancel: 'Fini' };
  if (!p) return { ...base, text: 'Plan en main : ' + gesteVerbe() + ' où le coller.', ok: false };
  const n = p.poses.length;
  if (n > 0) {
    const partiel = n < p.total ? ' (' + n + ' sur ' + p.total + ')' : '';
    return { ...base, text: 'Coller ' + n + (n > 1 ? ' organes' : ' organe') + ' : ' + costText(p.cout) + partiel, ok: true };
  }
  if (p.valides === 0) return { ...base, text: 'Rien ne tient ici : il faut du tapis libre.', ok: false };
  return { ...base, text: 'Pas assez de ressources pour ce plan.', ok: false };
}

export function bilanColle(n: number, total: number): string {
  if (n <= 0) return 'Rien n’a pu être posé.';
  if (n < total) return n + (n > 1 ? ' organes collés sur ' : ' organe collé sur ') + total + '.';
  return n + (n > 1 ? ' organes collés.' : ' organe collé.');
}
