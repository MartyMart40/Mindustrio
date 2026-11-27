/**
 * Lutins des organes : chaque organe animé de façon périodique est pré-rendu, à la taille exacte
 * de l'écran, en N_PHASES images par période d'animation (une planche par type, couleur et taille).
 * À l'écran, une copie calée sur le pixel remplace des dizaines de tracés par organe.
 *
 * Seuls les types dont l'animation est périodique en t passent par ici (table PERIOD) ; les autres
 * (nid, cracheur, vortex), les organes en construction ou coupés sont dessinés en direct.
 * Une planche est faite image par image, à la demande (au plus BUILD_MAX images par image d'écran :
 * au-delà, l'organe est dessiné en direct, à l'identique). Une planche non servie depuis
 * PURGE_AFTER images est oubliée ; jamais plus de MAX_SHEETS planches. reset() vide tout.
 */
import type { OrganId } from '../sim/types';
import { drawOrgan } from './shapes';

const TAU = Math.PI * 2;
/** période de l'animation de chaque type (secondes), 0 pour un organe immobile */
const PERIOD: Record<string, number> = {
  epine: TAU / 1.6, nodule: TAU / 3.4, mycelium: TAU / 2.1, digesteur: TAU / 3, couveuse: TAU / 2,
  glande: TAU / 2.6, matrice: TAU / 1.8, paroi: 0, aiguillon: 0,
};
const N_PHASES = 48;
const COLS = 8;
/** demi-côté du lutin, en tuiles : les filaments du mycélium vont jusqu'à 0,75 tuile du centre */
const HALF = 0.8;
/** au-delà de cette taille (pixels par tuile), dessin direct : peu d'organes à l'écran, lutins trop gros */
const MAX_D = 48;
const BUILD_MAX = 24;
const MAX_SHEETS = 40;
const PURGE_AFTER = 120;

interface Sheet { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; size: number; d: number; done: Uint8Array; used: number }

export class OrganSprites {
  private sheets = new Map<string, Sheet>();
  private frame = 0;
  private built = 0;
  /** sortie de get() : planche, coin source et côté en pixels */
  canvas: HTMLCanvasElement | null = null;
  sx = 0;
  sy = 0;
  size = 0;

  reset(): void { this.sheets.clear(); }

  beginFrame(): void {
    this.frame++;
    this.built = 0;
    if (this.frame % 30 === 0 || this.sheets.size > MAX_SHEETS) {
      for (const [k, s] of this.sheets) if (this.frame - s.used > PURGE_AFTER) this.sheets.delete(k);
      while (this.sheets.size > MAX_SHEETS) {
        let oldK = '', old = Infinity;
        for (const [k, s] of this.sheets) if (s.used < old) { old = s.used; oldK = k; }
        this.sheets.delete(oldK);
      }
    }
  }

  /** Vrai si ce type d'organe peut passer par un lutin. */
  static handles(type: string): boolean { return PERIOD[type] !== undefined; }

  /**
   * Prépare le lutin de l'organe `type` (couleur col, temps d'animation t) pour d pixels réels par
   * tuile. Vrai si canvas, sx, sy et size sont prêts ; faux s'il faut dessiner en direct.
   */
  get(type: OrganId, col: string, t: number, d: number): boolean {
    const per = PERIOD[type as string];
    if (per === undefined || d > MAX_D || d < 4) return false;
    const dq = Math.round(d * 4) / 4;
    const key = type + col + dq;
    let s = this.sheets.get(key);
    if (!s) {
      if (this.built >= BUILD_MAX) return false;
      const size = Math.ceil(2 * HALF * dq) + 2;
      const canvas = document.createElement('canvas');
      canvas.width = size * COLS; canvas.height = size * Math.ceil(N_PHASES / COLS);
      s = { canvas, g: canvas.getContext('2d')!, size, d: dq, done: new Uint8Array(N_PHASES), used: 0 };
      this.sheets.set(key, s);
    }
    const ph = per > 0 ? Math.round((((t % per) + per) % per) / per * N_PHASES) % N_PHASES : 0;
    if (!s.done[ph]) {
      if (this.built >= BUILD_MAX) return false;
      this.built++;
      const g = s.g, size = s.size;
      const ox = (ph % COLS) * size, oy = Math.floor(ph / COLS) * size;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(ox, oy, size, size);
      // centre de l'organe au milieu exact du lutin, une unité = une tuile
      g.setTransform(s.d, 0, 0, s.d, ox + size / 2, oy + size / 2);
      drawOrgan(g, type, 0, 0, 1, (ph / N_PHASES) * per, col);
      s.done[ph] = 1;
    }
    s.used = this.frame;
    this.canvas = s.canvas; this.size = s.size;
    this.sx = (ph % COLS) * s.size; this.sy = Math.floor(ph / COLS) * s.size;
    return true;
  }
}
