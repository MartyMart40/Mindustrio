/** Petits éléments d'interface partagés : pastilles de coût, icônes dessinées. */
import { ITEMS, ITEM_ORDER } from '../content/content';
import type { Cost, ItemId } from '../sim/types';
import { fmt, h } from './dom';
import { messageLife } from './messages';
import { couleurMatiere, normMode, paletteCouleurs } from '../render/couleurs';
import { getPref } from './confort';

/** Couleur d'une matière selon la préférence Couleurs. */
function couleurItem(id: ItemId): string {
  const mode = normMode(getPref('couleurs'));
  return mode === 'daltonisme' ? couleurMatiere(paletteCouleurs(mode), id, ITEMS[id].color) : ITEMS[id].color;
}

/** Pastille de matière : suit la préférence Couleurs, y compris quand elle change en cours de partie. */
export function colorDot(dot: HTMLElement, id: ItemId): void {
  dot.dataset.item = id;
  dot.style.background = couleurItem(id);
}
try {
  window.addEventListener('voracine-confort', () => {
    for (const d of Array.from(document.querySelectorAll('i.vx-dot[data-item]')) as HTMLElement[]) d.style.background = couleurItem(d.dataset.item as ItemId);
  });
} catch { /* sans fenêtre */ }

/** Nombre court à la française : 0,05 ; 1,5 ; 12. */
export function num(n: number, digits = 2): string {
  const r = Math.round(n * Math.pow(10, digits)) / Math.pow(10, digits);
  return String(r).replace('.', ',');
}

/** Débit négatif : « -0,4 », ou « 0 » quand il est négligeable. */
export function neg(n: number, digits = 2): string {
  const t = num(n, digits);
  return t === '0' ? '0' : '-' + t;
}

/** Noms courts des matières, à côté des pastilles de coût. */
export const SHORT_ITEM: Partial<Record<ItemId, string>> = { minerai_fer: 'minerai de fer', minerai_or: 'minerai d’or' };

/** Nombre compact pour la barre de stock : 24 460 devient 24 k. */
export function fmtK(n: number): string {
  const v = Math.floor(n + 1e-6);
  if (v >= 1000000) return num(v / 1000000, 1) + ' M';
  if (v >= 10000) return Math.floor(v / 1000) + ' k';
  return fmt(v);
}

export function costChips(parent: HTMLElement, cost: Cost, exact = false): Map<ItemId, HTMLElement> {
  const map = new Map<ItemId, HTMLElement>();
  for (const id of ITEM_ORDER) {
    const n = cost[id];
    if (!n) continue;
    const c = h('span', 'vx-cost', undefined, parent);
    c.title = ITEMS[id].name;
    const dot = h('i', 'vx-dot', undefined, c);
    colorDot(dot, id);
    h('b', undefined, exact && n < 10 ? num(n) : fmt(Math.ceil(n)), c);
    h('small', 'vx-cost-name', SHORT_ITEM[id] || ITEMS[id].name.toLowerCase(), c);
    map.set(id, c);
  }
  return map;
}

/** Comme costChips, mais avec le nom de la matière en clair. */
export function costWords(cost: Cost): string {
  const parts: string[] = [];
  for (const id of ITEM_ORDER) {
    const n = cost[id];
    if (n) parts.push(num(n) + ' ' + ITEMS[id].name.toLowerCase());
  }
  return parts.join(' + ');
}

export function icon(draw: (g: CanvasRenderingContext2D, x: number, y: number, u: number) => void, size = 72): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size; c.height = size; c.className = 'vx-icon';
  const g = c.getContext('2d')!;
  draw(g, size / 2, size / 2, size * 0.86);
  return c;
}

/** Durée d'affichage d'une notification selon la longueur du texte (voir messages.ts : de 4,5 s à 9 s). */
export function toastLife(text: string): number {
  return messageLife(text.length);
}

/** Matières nommées par un message de refus faute de matière (« Pas assez de biomasse. »), pour faire trembler leur compteur. */
export function refusedMatters(text: string): ItemId[] {
  const t = text.toLowerCase();
  if (!/pas assez|manque|insuffisan/.test(t)) return [];
  const out: ItemId[] = [];
  const L = 'a-zàâäçéèêëîïôöùûüÿ';
  for (const id of ITEM_ORDER) {
    // « minerai de fer » ne fait pas trembler le compteur de fer, ni « minerai d'or » celui de l'or
    const hay = id === 'fer' || id === 'or' ? t.replace(/minerai d(e |.)(fer|or)/g, ' ') : t;
    const name = ITEMS[id].name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('(^|[^' + L + '])' + name + '($|[^' + L + '])').test(hay)) out.push(id);
  }
  return out;
}
