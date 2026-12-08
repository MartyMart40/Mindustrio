/**
 * Retrouver ses organes : inventaire par type (comptes et problèmes), ordre de visite (ceux qui ont un problème
 * d'abord, puis du plus proche du cerveau au plus loin), panneau « Mes organes » avec « Voir » et « Montrer ».
 * Logique pure en haut, panneau DOM en bas.
 */
import { ORGANS, ORGAN_ORDER } from '../content/content';
import { canAfford } from '../sim/stock';
import type { GameState, Organ, OrganId, Pt } from '../sim/types';
import { drawOrgan } from '../render/shapes';
import { h, setText } from './dom';
import { icon } from './widgets';

/** Durée de « Montrer » (temps réel), en ms. */
export const FOCUS_MS = 10000;
/** Opacité du voile sombre qui fait ressortir les organes montrés. */
export const FOCUS_VEIL = 0.5;
/** Rayon minimal, en pixels, de l'anneau d'un organe montré. */
export const FOCUS_RING_MIN_PX = 12;
/** Sous ce zoom, la prise d'un outil au doigt rapproche la vue. */
export const COMFORT_MIN = 18;
/** Zoom visé par le zoom de confort (une tuile fait alors 24 px). */
export const COMFORT_ZOOM = 24;
/** Sous ce zoom une tuile fait moins de 13 px : trop petit pour le doigt, même quand la cible est à l'écran. */
export const COMFORT_TOUCH_MIN = 13;
/** Un organe sous cette part de sa vie compte comme blessé. */
export const HURT_BELOW = 0.5;

/** Catégories d'organes, dans l'ordre de la barre d'outils. Un organe absent de toutes les listes va dans Récolte. */
export const ORGAN_CATS: { id: string; name: string; organs: OrganId[] }[] = [
  { id: 'recolte', name: 'Récolte', organs: ['nodule', 'mycelium', 'spawner', 'vortex', 'pont'] },
  { id: 'production', name: 'Digestion', organs: ['digesteur', 'glande', 'poche'] },
  { id: 'defense', name: 'Défense', organs: ['epine', 'paroi', 'cracheur', 'aiguillon', 'lanceciel', 'vessie', 'fanal', 'meduse', 'ouvrieres', 'nid'] },
  { id: 'attaque', name: 'Attaque', organs: ['couveuse', 'ruche', 'perchoir', 'terrier', 'matrice', 'cocon_royal', 'aerodrome', 'ruchevol', 'arche', 'abysse', 'bombarde'] },
];
{
  const known = new Set(ORGAN_CATS.flatMap((c) => c.organs));
  for (const o of ORGAN_ORDER) if (!known.has(o)) ORGAN_CATS[0].organs.push(o);
}

/** Identifiant de catégorie d'un organe. */
export function catOf(type: OrganId): string {
  for (const c of ORGAN_CATS) if (c.organs.includes(type)) return c.id;
  return ORGAN_CATS[0].id;
}

/** Ce qui ne va pas avec un organe posé : coupé du réseau, à sec (défense sans munition), blessé. */
export interface Problem { cut: boolean; dry: boolean; hurt: boolean }

export function problemOf(state: GameState, o: Organ, dryCache?: Map<string, boolean>): Problem {
  const def = ORGANS[o.type];
  const grown = o.building <= 0;
  const cut = grown && !o.connected;
  let dry = false;
  if (grown && o.connected && def.ammo && def.range) {
    let d = dryCache ? dryCache.get(o.type) : undefined;
    if (d === undefined) { d = !canAfford(state, def.ammo); if (dryCache) dryCache.set(o.type, d); }
    dry = d;
  }
  return { cut, dry, hurt: o.hp < o.maxHp * HURT_BELOW };
}

export interface InvRow { type: OrganId; cat: string; count: number; cut: number; dry: number; hurt: number; building: number }

/** Une ligne par type d'organe posé, groupée par catégorie (ordre de la barre d'outils). */
export function inventory(state: GameState): InvRow[] {
  const rows = new Map<string, InvRow>();
  const dryCache = new Map<string, boolean>();
  for (const o of state.organs.values()) {
    let r = rows.get(o.type);
    if (!r) { r = { type: o.type, cat: catOf(o.type), count: 0, cut: 0, dry: 0, hurt: 0, building: 0 }; rows.set(o.type, r); }
    r.count++;
    if (o.building > 0) { r.building++; continue; }
    const p = problemOf(state, o, dryCache);
    if (p.cut) r.cut++;
    if (p.dry) r.dry++;
    if (p.hurt) r.hurt++;
  }
  const out: InvRow[] = [];
  for (const c of ORGAN_CATS) for (const t of c.organs) { const r = rows.get(t); if (r) out.push(r); }
  return out;
}

/** Les organes d'un type dans l'ordre de visite : problèmes d'abord, puis distance croissante au cerveau, puis identifiant. */
export function orderedOrgans(state: GameState, type: string): number[] {
  const dryCache = new Map<string, boolean>();
  const bx = state.brain.x, by = state.brain.y;
  const list: { id: number; bad: number; d: number }[] = [];
  for (const o of state.organs.values()) {
    if (o.type !== type) continue;
    const p = problemOf(state, o, dryCache);
    list.push({ id: o.id, bad: p.cut || p.dry || p.hurt ? 0 : 1, d: Math.hypot(o.x - bx, o.y - by) });
  }
  list.sort((a, b) => a.bad - b.bad || a.d - b.d || a.id - b.id);
  return list.map((q) => q.id);
}

/** L'organe suivant du type après `afterId` (0 pour commencer) ; boucle à la fin ; 0 s'il n'y en a aucun. */
export function nextOrgan(state: GameState, type: string, afterId: number): number {
  const ids = orderedOrgans(state, type);
  if (!ids.length) return 0;
  const i = ids.indexOf(afterId);
  return ids[i < 0 ? 0 : (i + 1) % ids.length];
}

/** « 2 coupés, 1 à sec, 3 blessés », ou une chaîne vide quand tout va bien. */
export function problemText(r: { cut: number; dry: number; hurt: number }): string {
  const parts: string[] = [];
  if (r.cut) parts.push(r.cut + (r.cut > 1 ? ' coupés' : ' coupé'));
  if (r.dry) parts.push(r.dry + ' à sec');
  if (r.hurt) parts.push(r.hurt + (r.hurt > 1 ? ' blessés' : ' blessé'));
  return parts.join(', ');
}

/** Texte de la pastille « Montrer ». */
export function focusText(label: string, n: number): string { return 'Montre : ' + label + ' (' + n + ')'; }

/** Zoom de confort : le zoom visé, ou null quand la vue est déjà assez proche. */
export function comfortZoom(zoom: number): number | null { return zoom < COMFORT_MIN ? COMFORT_ZOOM : null; }

/** Vue (centre en tuiles, zoom en pixels par tuile, taille en pixels) et zone libre de l'écran. */
export interface VueConfort { cx: number; cy: number; zoom: number; w: number; h: number }
export interface ZoneLibre { l: number; t: number; r: number; b: number }

/**
 * Décision du zoom de confort quand on prend un outil de pose. null : on ne touche pas à la vue.
 * Sans cible visée (Voir, conseil), ou si elle est déjà hors de l'écran : le zoom de confort habituel, centré.
 * Cible à l'écran : on ne rezoome jamais assez pour la perdre. Si la vue est déjà assez grande pour le doigt
 * (COMFORT_TOUCH_MIN), on la garde telle quelle (elle venait peut-être d'être dézoomée par Voir) ; sinon on zoome
 * jusqu'à COMFORT_TOUCH_MIN en gardant la cible au même endroit de l'écran (`ancre`).
 */
export function decisionZoomConfort(vue: VueConfort, cible: Pt | null, libre: ZoneLibre): { zoom: number; ancre: Pt | null } | null {
  if (vue.zoom >= COMFORT_MIN) return null;
  if (!cible) return { zoom: COMFORT_ZOOM, ancre: null };
  const sx = vue.w / 2 + (cible.x + 0.5 - vue.cx) * vue.zoom, sy = vue.h / 2 + (cible.y + 0.5 - vue.cy) * vue.zoom;
  const m = 12;
  const visible = sx >= libre.l + m && sx <= libre.r - m && sy >= libre.t + m && sy <= libre.b - m;
  if (!visible) return { zoom: COMFORT_ZOOM, ancre: null };
  if (vue.zoom >= COMFORT_TOUCH_MIN) return null;
  return { zoom: COMFORT_TOUCH_MIN, ancre: cible };
}

/** Organes posés qui ont un problème, chacun compté une seule fois (coupé avant à sec avant blessé). */
export interface Soucis { total: number; cut: number; dry: number; hurt: number; ids: number[] }

export function soucis(state: GameState): Soucis {
  const dryCache = new Map<string, boolean>();
  const bx = state.brain.x, by = state.brain.y;
  const g: { id: number; d: number }[][] = [[], [], []];
  for (const o of state.organs.values()) {
    if (o.building > 0) continue;
    const p = problemOf(state, o, dryCache);
    const k = p.cut ? 0 : p.dry ? 1 : p.hurt ? 2 : -1;
    if (k >= 0) g[k].push({ id: o.id, d: Math.hypot(o.x - bx, o.y - by) });
  }
  for (const l of g) l.sort((a, b) => a.d - b.d || a.id - b.id);
  return {
    total: g[0].length + g[1].length + g[2].length,
    cut: g[0].length, dry: g[1].length, hurt: g[2].length,
    ids: g.flatMap((l) => l.map((q) => q.id)),
  };
}

/** '' si tout va bien ; sinon « 3 soucis : 2 coupés, 1 à sec » (« 1 souci : 1 blessé »). */
export function soucisTexte(s: Soucis): string {
  if (s.total <= 0) return '';
  return s.total + (s.total > 1 ? ' soucis : ' : ' souci : ') + problemText(s);
}

/** L'organe à visiter après `apres` (0 pour commencer) ; boucle ; 0 s'il n'y en a aucun. */
export function souciSuivant(s: Soucis, apres: number): number {
  if (!s.ids.length) return 0;
  const i = s.ids.indexOf(apres);
  return s.ids[i < 0 ? 0 : (i + 1) % s.ids.length];
}

export interface TrouverActions {
  /** ferme le panneau et mène la vue au prochain organe du type */
  see(type: OrganId): void;
  /** ferme le panneau et fait ressortir ces types sur la carte */
  show(types: OrganId[], label: string): void;
}

/** Le panneau « Mes organes » : contenu mis à jour tant qu'il est ouvert, sans reconstruire si rien n'a changé. */
export class Trouver {
  private body: HTMLElement;
  private key = '';
  private act: TrouverActions;

  constructor(panel: HTMLElement, act: TrouverActions) {
    this.act = act;
    this.body = h('div', 'vx-mo-body', undefined, panel);
  }

  update(state: GameState): void {
    const rows = inventory(state);
    const key = rows.map((r) => [r.type, r.count, r.cut, r.dry, r.hurt, r.building].join(',')).join(';');
    if (key === this.key) return;
    this.key = key;
    this.body.textContent = '';
    if (!rows.length) { h('p', 'vx-hint', 'Aucun organe posé. Ouvre Récolte et pose un nodule sur un tentacule.', this.body); return; }
    for (const c of ORGAN_CATS) {
      const mine = rows.filter((r) => r.cat === c.id);
      if (!mine.length) continue;
      const total = mine.reduce((a, r) => a + r.count, 0);
      const head = h('div', 'vx-mo-cat', undefined, this.body);
      h('h3', undefined, c.name + ' (' + total + ')', head);
      const all = h('button', 'vx-btn vx-mo-btn', 'Montrer', head);
      all.addEventListener('click', () => this.act.show(mine.map((r) => r.type), c.name));
      for (const r of mine) {
        const def = ORGANS[r.type];
        const row = h('div', 'vx-mo-row', undefined, this.body);
        const ic = icon((g, x, y, u) => drawOrgan(g, r.type, x, y, u, 0, def.color));
        row.appendChild(ic);
        const txt = h('div', 'vx-mo-txt', undefined, row);
        const line = h('div', 'vx-mo-name', undefined, txt);
        h('b', undefined, def.name, line);
        h('span', 'vx-mo-count', String(r.count), line);
        const pb = problemText(r);
        const st = h('div', 'vx-mo-state ' + (pb ? 'vx-bad' : 'vx-ok'), pb || 'tout va bien', txt);
        if (r.building) setText(st, (pb ? pb + ', ' : '') + r.building + ' en croissance' + (pb ? '' : ', le reste va bien'));
        const see = h('button', 'vx-btn vx-mo-btn', 'Voir', row);
        see.addEventListener('click', () => this.act.see(r.type));
        const show = h('button', 'vx-btn vx-mo-btn', 'Montrer', row);
        show.addEventListener('click', () => this.act.show([r.type], def.name));
      }
    }
  }
}
