/**
 * Aperçu d'un geste « Fais-le » en attente de confirmation : ce que le geste va dessiner sur la carte
 * (tentacules, organes à poser), sa boîte englobante, et le cadrage de la caméra pour qu'il soit visible.
 * Logique pure, sans DOM : le dessin réutilise celui des propositions de pousse et de pose (renderer.ts).
 */
import type { GrowthPlan, OrganId, Pt } from '../sim/types';
import { tkeyX, tkeyY } from '../sim/types';
import type { Geste } from './auto';
import type { Boite } from './photo';
import { boiteEnglobante } from './photo';
import { ZOOM_MAX, ZOOM_MIN } from '../render/camera';

/** Marge, en tuiles, gardée autour de l'aperçu à l'écran. */
export const MARGE_APERCU = 2;

export interface TracePrevu { plan: GrowthPlan; from: Pt; to: Pt }
export interface OrganePrevu { organ: OrganId; x: number; y: number; ok: boolean }
export interface ApercuGeste { traces: TracePrevu[]; organes: OrganePrevu[] }
export interface Vue { x: number; y: number; zoom: number }
export interface Zone { l: number; t: number; r: number; b: number }

/** Ce que le geste va dessiner : les tracés des tentacules et les fantômes des organes. */
export function apercuDuGeste(g: Geste): ApercuGeste {
  const traces: TracePrevu[] = [];
  if (g.pousse) traces.push({ plan: g.pousse.plan, from: g.pousse.from, to: g.pousse.to });
  if (g.rebranche) for (const p of g.rebranche.pousses) traces.push({ plan: p.plan, from: p.from, to: p.to });
  const organes: OrganePrevu[] = [];
  for (const p of g.plan.poses) organes.push({ organ: p.organ, x: p.x, y: p.y, ok: true });
  return { traces, organes };
}

/** Boîtes de chaque élément de l'aperçu (un tracé, un organe), dans l'ordre d'importance : tracés d'abord, puis organes. */
function boitesElements(a: ApercuGeste): Boite[] {
  const out: Boite[] = [];
  for (const t of a.traces) {
    if (t.plan.path.length === 0 && !t.plan.ok) continue;
    const pts: Pt[] = [t.from, ...t.plan.path];
    const j = (t.plan as { join?: number }).join;
    if (j !== undefined) pts.push({ x: tkeyX(j), y: tkeyY(j) });
    const b = boiteEnglobante(pts);
    if (b) out.push(b);
  }
  for (const o of a.organes) { const b = boiteEnglobante([o]); if (b) out.push(b); }
  return out;
}

/** Union de deux boîtes. */
function union(a: Boite, b: Boite): Boite {
  return { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) };
}

/** Boîte englobante (en tuiles, bords compris) de tout l'aperçu, ou null s'il est vide. Compte aussi le départ des tracés. */
export function boiteApercu(a: ApercuGeste): Boite | null {
  let b: Boite | null = null;
  for (const e of boitesElements(a)) b = b ? union(b, e) : e;
  return b;
}

/**
 * La boîte à cadrer : tout l'aperçu s'il tient dans la zone libre au zoom minimal ; sinon les premiers éléments
 * (les plus importants) qui tiennent, au moins le premier, pour que le zoom borné laisse voir l'essentiel.
 */
export function boiteCadrable(a: ApercuGeste, zone: Zone, marge = MARGE_APERCU, zoomMin = ZOOM_MIN): Boite | null {
  const els = boitesElements(a);
  if (els.length === 0) return null;
  const tient = (b: Boite): boolean => (b.maxX - b.minX + 2 * marge) * zoomMin <= zone.r - zone.l && (b.maxY - b.minY + 2 * marge) * zoomMin <= zone.b - zone.t;
  let acc = els[0];
  for (let i = 1; i < els.length; i++) {
    const u = union(acc, els[i]);
    if (!tient(u)) continue;
    acc = u;
  }
  return acc;
}

/** Vrai si la boîte, élargie de `marge` tuiles, tient entièrement dans la zone libre de l'écran pour cette vue. */
export function boiteVisible(boite: Boite, vue: Vue, w: number, h: number, zone: Zone, marge = MARGE_APERCU): boolean {
  const sx = (x: number): number => (x - vue.x) * vue.zoom + w / 2;
  const sy = (y: number): number => (y - vue.y) * vue.zoom + h / 2;
  const m = marge * vue.zoom;
  const e = 0.5;
  return sx(boite.minX) - m >= zone.l - e && sx(boite.maxX) + m <= zone.r + e && sy(boite.minY) - m >= zone.t - e && sy(boite.maxY) + m <= zone.b + e;
}

/**
 * La vue qui montre toute la boîte dans la zone libre : on dézoome si besoin (jamais au-delà des bornes de zoom,
 * jamais plus près que la vue actuelle), on recentre la boîte sur la zone libre. Null si la vue convient déjà.
 */
export function cadrerApercu(boite: Boite, vue: Vue, w: number, h: number, zone: Zone, marge = MARGE_APERCU, zoomMin = ZOOM_MIN, zoomMax = ZOOM_MAX): Vue | null {
  if (boiteVisible(boite, vue, w, h, zone, marge)) return null;
  const largeur = Math.max(1, boite.maxX - boite.minX + 2 * marge);
  const hauteur = Math.max(1, boite.maxY - boite.minY + 2 * marge);
  const ajuste = Math.min(Math.max(1, zone.r - zone.l) / largeur, Math.max(1, zone.b - zone.t) / hauteur);
  const zoom = Math.max(zoomMin, Math.min(zoomMax, vue.zoom, ajuste));
  const cx = (boite.minX + boite.maxX) / 2, cy = (boite.minY + boite.maxY) / 2;
  return { x: cx - ((zone.l + zone.r) / 2 - w / 2) / zoom, y: cy - ((zone.t + zone.b) / 2 - h / 2) / zoom, zoom };
}
