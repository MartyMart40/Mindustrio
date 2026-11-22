/** Petits éléments d'interface partagés : pastilles de coût, icônes dessinées. */
import { ITEMS, ITEM_ORDER } from '../content/content';
import type { Cost, ItemId } from '../sim/types';
import { fmt, h } from './dom';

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

export function costChips(parent: HTMLElement, cost: Cost, exact = false): Map<ItemId, HTMLElement> {
  const map = new Map<ItemId, HTMLElement>();
  for (const id of ITEM_ORDER) {
    const n = cost[id];
    if (!n) continue;
    const c = h('span', 'vx-cost', undefined, parent);
    c.title = ITEMS[id].name;
    const dot = h('i', 'vx-dot', undefined, c);
    dot.style.background = ITEMS[id].color;
    h('b', undefined, exact && n < 10 ? num(n) : fmt(Math.ceil(n)), c);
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
