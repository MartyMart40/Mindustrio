/**
 * Positions des unités avant le dernier tic, pour l'interpolation du rendu.
 * Table de hachage ouverte sur tableaux typés, réutilisés d'un tic à l'autre :
 * aucune allocation par tic, et remise à zéro en O(1) grâce à un numéro de génération.
 */
export interface LectureId {
  get(id: number): number | undefined;
}

export class PosPrecedentes {
  private cap = 1024;
  private mask = 1023;
  private cles = new Int32Array(1024);
  private gens = new Uint32Array(1024);
  private xs = new Float64Array(1024);
  private ys = new Float64Array(1024);
  private gen = 1;
  private n = 0;

  /** lecture des abscisses, même contrat que Map.get */
  readonly x: LectureId = { get: (id) => { const i = this.trouve(id); return i < 0 ? undefined : this.xs[i]; } };
  /** lecture des ordonnées */
  readonly y: LectureId = { get: (id) => { const i = this.trouve(id); return i < 0 ? undefined : this.ys[i]; } };

  /** oublie tout (O(1)) */
  clear(): void {
    this.n = 0;
    if (++this.gen === 0xffffffff) { this.gens.fill(0); this.gen = 1; }
  }

  set(id: number, x: number, y: number): void {
    if ((this.n + 1) * 2 > this.cap) this.agrandit();
    let i = Math.imul(id, 0x9e3779b1) >>> 0 & this.mask;
    for (;;) {
      if (this.gens[i] !== this.gen) { this.gens[i] = this.gen; this.cles[i] = id; this.n++; break; }
      if (this.cles[i] === id) break;
      i = (i + 1) & this.mask;
    }
    this.xs[i] = x; this.ys[i] = y;
  }

  private trouve(id: number): number {
    let i = Math.imul(id, 0x9e3779b1) >>> 0 & this.mask;
    for (;;) {
      if (this.gens[i] !== this.gen) return -1;
      if (this.cles[i] === id) return i;
      i = (i + 1) & this.mask;
    }
  }

  private agrandit(): void {
    const ok = this.cles, og = this.gens, ox = this.xs, oy = this.ys, g = this.gen, oc = this.cap;
    this.cap *= 2; this.mask = this.cap - 1;
    this.cles = new Int32Array(this.cap); this.gens = new Uint32Array(this.cap);
    this.xs = new Float64Array(this.cap); this.ys = new Float64Array(this.cap);
    this.gen = 1; this.n = 0;
    for (let k = 0; k < oc; k++) if (og[k] === g) this.set(ok[k], ox[k], oy[k]);
  }
}
