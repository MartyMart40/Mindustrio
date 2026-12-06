/**
 * Index dense d'une Map indexée par tuile (clés tkey) : lecture par (x, y) dans un tableau, sans hachage.
 * Ce n'est qu'un miroir de lecture, hors de l'état : la Map reste la seule source de vérité.
 *  - Il se (re)construit tout seul, à la demande, quand la taille de la Map ne correspond plus à celle qu'il a vue
 *    (une écriture directe dans la Map, par un test par exemple, est ainsi rattrapée au prochain accès) ;
 *  - les écritures du simulateur passent par `put` / `drop`, qui gardent le miroir à jour sans reconstruction ;
 *  - une tuile hors de sa boîte englobante force une reconstruction ; au-delà de MAX_CELLS cases il se met en retrait
 *    et lit la Map directement. Les résultats sont donc toujours ceux de `Map.get`.
 */
import { tkey, tkeyX, tkeyY } from './types';

const MARGIN = 24;
const MAX_CELLS = 1 << 22;

export class DenseIndex<T> {
  private cells: (T | undefined)[] = [];
  private x0 = 0;
  private y0 = 0;
  private w = 0;
  private h = 0;
  /** taille de la Map quand le miroir était à jour ; -1 : à reconstruire. */
  private n = -1;
  private big = false;

  constructor(private readonly src: Map<number, T>) {}

  private rebuild(): void {
    const src = this.src;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of src.keys()) {
      const x = tkeyX(k), y = tkeyY(k);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (src.size === 0) { x0 = y0 = 0; x1 = y1 = 0; }
    x0 -= MARGIN; y0 -= MARGIN; x1 += MARGIN; y1 += MARGIN;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    this.n = src.size;
    if (w * h > MAX_CELLS) { this.big = true; this.cells = []; return; }
    this.big = false;
    this.x0 = x0; this.y0 = y0; this.w = w; this.h = h;
    const cells: (T | undefined)[] = new Array(w * h);
    for (const [k, v] of src) cells[(tkeyY(k) - y0) * w + (tkeyX(k) - x0)] = v;
    this.cells = cells;
  }

  /** Équivalent de `map.get(tkey(x, y))` pour une tuile entière. */
  get(x: number, y: number): T | undefined {
    if (this.big) return this.src.get(tkey(x, y));
    if (this.n !== this.src.size) { this.rebuild(); if (this.big) return this.src.get(tkey(x, y)); }
    const dx = x - this.x0, dy = y - this.y0;
    if (dx < 0 || dy < 0 || dx >= this.w || dy >= this.h) return undefined;
    return this.cells[dy * this.w + dx];
  }

  /** Équivalent de `map.set(k, v)` (k = tkey(x, y)) qui garde le miroir à jour. */
  put(k: number, v: T): void {
    const before = this.src.size;
    this.src.set(k, v);
    this.touch(k, v, before);
  }

  /** Équivalent de `map.delete(k)` qui garde le miroir à jour. */
  drop(k: number): boolean {
    const before = this.src.size;
    const had = this.src.delete(k);
    this.touch(k, undefined, before);
    return had;
  }

  /** Force la reconstruction au prochain accès (la Map vient d'être refaite hors des écritures suivies). */
  invalidate(): void { this.n = -1; }

  private touch(k: number, v: T | undefined, before: number): void {
    if (this.big) return;
    if (this.n !== before) { this.n = -1; return; } // déjà périmé (ou en retrait) : reconstruction au prochain accès
    const dx = tkeyX(k) - this.x0, dy = tkeyY(k) - this.y0;
    if (dx < 0 || dy < 0 || dx >= this.w || dy >= this.h) { this.n = -1; return; }
    this.cells[dy * this.w + dx] = v;
    this.n = this.src.size;
  }
}

const indexes = new WeakMap<Map<number, unknown>, DenseIndex<unknown>>();

/** L'index dense de la Map (un par Map, créé à la demande). */
export function denseOf<T>(map: Map<number, T>): DenseIndex<T> {
  let d = indexes.get(map);
  if (d === undefined) { d = new DenseIndex<unknown>(map); indexes.set(map, d); }
  return d as DenseIndex<T>;
}
