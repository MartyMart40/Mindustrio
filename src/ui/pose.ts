/**
 * Poser et retirer en deux temps : au doigt, le premier toucher MONTRE (fantôme ou surbrillance rouge,
 * texte dans la barre), puis « Poser » ou « Retirer » confirme. Logique pure et textes, sans DOM ;
 * l'état (fantôme, retrait proposé) vit dans app.ts.
 */
import { ITEMS, ITEM_ORDER } from '../content/content';
import type { CmdResult, Cost, ItemId, Pt } from '../sim/types';
import { retraitFrais, retraitPart, retraitPousse } from './annulation';

/** Recherche d'une tuile libre voisine quand la tuile touchée est invalide, en tuiles. */
export const GHOST_SNAP_TILES = 1.6;
/** Toucher le fantôme à moins de cette distance (en tuiles) confirme la pose. */
export const GHOST_CONFIRM_TILES = 0.9;
/** Organe en ligne : tolérance de la recherche du segment libre le plus proche, en tuiles. */
export const LINE_SNAP_TILES = 1.5;
/** Retrait : on vise large, la chose retirable la plus proche à moins de cette distance, en tuiles. */
export const REMOVE_SNAP_TILES = 1.5;

/** Ce que contient la barre : texte, faisabilité, libellé du bouton, bouton rouge pour un retrait. */
export interface BarreAction { text: string; ok: boolean; action: string; danger?: boolean; cancel?: string }

/** « 25 de biomasse » ou « 10 de fer et 5 de chitine ». */
export function costText(cost: Cost): string {
  const parts: string[] = [];
  for (const id of ITEM_ORDER) {
    const n = cost[id];
    if (n) parts.push(Math.ceil(n) + ' de ' + ITEMS[id].name.toLowerCase());
  }
  // une merveille coûte sept matières : la première, puis le compte des autres (le détail est dans la fiche)
  if (parts.length > 4) return parts[0] + ' et ' + (parts.length - 1) + ' autres matières';
  return parts.join(' et ');
}

/** Ce qui manque en stock pour payer ce coût : « 12 de biomasse », ou une chaîne vide si tout est là. */
export function lackText(cost: Cost, stock: Partial<Record<ItemId, number>>): string {
  const parts: string[] = [];
  for (const id of ITEM_ORDER) {
    const need = cost[id] || 0;
    const miss = Math.ceil(need - (stock[id] || 0) - 1e-6);
    if (need > 0 && miss > 0) parts.push(miss + ' de ' + ITEMS[id].name.toLowerCase());
  }
  if (parts.length > 4) return parts[0] + ' et ' + (parts.length - 1) + ' autres matières';
  return parts.join(' et ');
}

/** La barre d'une pose proposée. */
export function poseText(name: string, cost: Cost, check: CmdResult, stock: Partial<Record<ItemId, number>>): BarreAction {
  if (check.ok) return { text: name + ' ici : ' + costText(cost), ok: true, action: 'Poser' };
  const lack = check.reason === 'Ressources insuffisantes.' ? lackText(cost, stock) : '';
  if (lack) return { text: name + ' : il manque ' + lack + '.', ok: false, action: 'Poser' };
  return { text: check.reason || 'Pose impossible ici.', ok: false, action: 'Poser' };
}

/** Un retrait proposé : ce que c'est, et les comptes pour le texte. */
export interface Retrait {
  kind: 'organe' | 'segments' | 'cicatrice'; name: string; segments: number; organs: number;
  /** droit à l'erreur : 'frais' (organe rendu à 100 %), 'pousse' (annulerPousse), 'part' (retrait ordinaire d'un organe), avec secondes et rendu. */
  annul?: { genre: 'frais' | 'pousse' | 'part'; secondes: number; rendu: Cost };
}

/** « 1 segment », « 10 segments ». */
function segs(n: number): string { return n + (n > 1 ? ' segments' : ' segment'); }

/** Le texte de la barre d'un retrait. */
export function removalText(r: Retrait): BarreAction {
  let text: string;
  const a = r.annul;
  if (a && a.genre === 'pousse') {
    return { text: retraitPousse(a.rendu, a.secondes), ok: true, action: 'Annuler la pousse', danger: true, cancel: 'Garder' };
  }
  if (r.kind === 'cicatrice') text = 'Effacer cette cicatrice';
  else if (r.kind === 'organe') text = a && a.genre === 'frais' ? retraitFrais(r.name, a.secondes) : a && a.genre === 'part' ? retraitPart(r.name) : 'Retirer : ' + r.name;
  else if (r.segments <= 1) text = 'Retirer 1 segment';
  else text = 'Retirer ' + segs(r.segments) + (r.organs > 0 ? ' et ' + r.organs + (r.organs > 1 ? ' organes greffés' : ' organe greffé') : '');
  return { text, ok: true, action: r.kind === 'cicatrice' ? 'Effacer' : 'Retirer', danger: true };
}

/** Compte les segments d'un sous-arbre et les organes greffés dessus (segments dont `organ` n'est pas 0). */
export function countSubtree(segments: Map<number, { organ: number }>, keys: number[]): { segments: number; organs: number } {
  let n = 0, o = 0;
  for (const k of keys) {
    const s = segments.get(k);
    if (!s) continue;
    n++;
    if (s.organ !== 0) o++;
  }
  return { segments: n, organs: o };
}

/** Vrai si un toucher au point monde (wx, wy) est assez près du fantôme pour confirmer. */
export function isGhostConfirm(ghost: Pt, wx: number, wy: number): boolean {
  return Math.hypot(ghost.x + 0.5 - wx, ghost.y + 0.5 - wy) <= GHOST_CONFIRM_TILES;
}

/**
 * Tuile de pose retenue pour un toucher : la tuile touchée si elle convient, sinon la tuile libre la plus proche
 * du doigt à moins de GHOST_SNAP_TILES, sinon la tuile touchée (le fantôme la montrera en rouge).
 */
export function snapFree(t0: Pt, wx: number, wy: number, can: (q: Pt) => boolean): Pt {
  if (can(t0)) return t0;
  let best: Pt = t0, bd = GHOST_SNAP_TILES * GHOST_SNAP_TILES;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const q = { x: t0.x + dx, y: t0.y + dy };
    const dd = (q.x + 0.5 - wx) ** 2 + (q.y + 0.5 - wy) ** 2;
    if (dd < bd && can(q)) { bd = dd; best = q; }
  }
  return best;
}

/** La chose retirable visée : la tuile touchée si elle l'est, sinon la plus proche à moins de REMOVE_SNAP_TILES, ou -1. */
export function pickRemovable(has: (x: number, y: number) => boolean, t0: Pt, wx: number, wy: number): Pt | null {
  if (has(t0.x, t0.y)) return t0;
  let best: Pt | null = null, bd = REMOVE_SNAP_TILES * REMOVE_SNAP_TILES;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = t0.x + dx, y = t0.y + dy;
    if (!has(x, y)) continue;
    const d = (x + 0.5 - wx) ** 2 + (y + 0.5 - wy) ** 2;
    if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}
