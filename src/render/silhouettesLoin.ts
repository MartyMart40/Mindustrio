/**
 * Silhouettes de la vue éloignée en lutins : au lieu de tracer (contour puis remplissage) un polygone par humain
 * et par image, on pré-rend une fois chaque silhouette (type, couleur, taille écran) et on la pose avec un drawImage
 * aligné sur le pixel. Même dessin que le tracé direct (même polygone, même contour, même liseré nocturne), mais
 * un coup de pinceau par unité au lieu d'un parcours de contour : c'est ce qui coûte le plus dans une grosse foule.
 */
import type { HumanId } from '../sim/types';
import { contourLointain } from './humains';

interface Silhouette { canvas: HTMLCanvasElement; w: number; h: number; cx: number; cy: number; used: number }

const MAX_SIL = 96;
const PURGE_APRES = 240;
/** pixels réels par tuile servis par les silhouettes (hors de cet intervalle : tracé direct) */
const D_MIN = 3, D_MAX = 60;

export class SilhouettesLoin {
  private readonly m = new Map<string, Silhouette>();
  private frame = 0;
  /** dernière silhouette préparée par get : canvas, dimensions (pixels), ancre (pixels) et échelle de fabrication (pixels par tuile) */
  canvas: HTMLCanvasElement | null = null;
  w = 0; h = 0; cx = 0; cy = 0; dq = 1;

  reset(): void { this.m.clear(); }

  beginFrame(): void {
    this.frame++;
    if (this.frame % 120 === 0 || this.m.size > MAX_SIL) {
      for (const [k, s] of this.m) if (this.frame - s.used > PURGE_APRES) this.m.delete(k);
      if (this.m.size > MAX_SIL) this.m.clear();
    }
  }

  /**
   * Prépare la silhouette du type `type`, couleur `col`, de rayon `r` (tuiles) pour `d` pixels réels par tuile.
   * `ce` : couleur du contour imposée (contraste élevé), sinon encre sombre. `rime` : liseré clair de nuit, `zoom` : pixels CSS par tuile.
   * Faux si la taille sort de la plage servie (il faut alors tracer directement).
   */
  get(type: HumanId, col: string, ce: string | null, rime: boolean, r: number, d: number, zoom: number): boolean {
    if (!(d >= D_MIN && d <= D_MAX)) return false;
    const dq = Math.round(d * 2) / 2;
    const key = type + col + (ce ?? '') + (rime ? 'n' : 'j') + dq + ':' + Math.round(r * dq); // le rayon en pixels entre dans la clé (il change avec le zoom et la taille minimale à l'écran)
    let s = this.m.get(key);
    if (s === undefined) {
      const pts = contourLointain(type);
      let ext = 0;
      for (let k = 0; k < pts.length; k += 2) ext = Math.max(ext, Math.hypot(pts[k], pts[k + 1]));
      const lw = (ce ? 0.16 : 0.09) + (rime ? 1.5 / zoom : 0);
      const demi = ext * r + lw;
      const w = Math.ceil(2 * demi * dq) + 4, h = w;
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const g = canvas.getContext('2d');
      if (g === null) return false;
      const cx = w / 2, cy = h / 2;
      g.setTransform(dq, 0, 0, dq, cx, cy);
      g.beginPath();
      for (let k = 0; k < pts.length; k += 2) { if (k === 0) g.moveTo(pts[0] * r, pts[1] * r); else g.lineTo(pts[k] * r, pts[k + 1] * r); }
      g.closePath();
      if (rime) { g.lineJoin = 'round'; g.strokeStyle = 'rgba(236,224,255,0.62)'; g.lineWidth = (ce ? 0.16 : 0.09) + 1.5 / zoom; g.stroke(); g.lineJoin = 'miter'; }
      g.strokeStyle = ce ?? '#0a0a10'; g.lineWidth = ce ? 0.16 : 0.09;
      g.fillStyle = col;
      g.stroke(); g.fill();
      s = { canvas, w, h, cx, cy, used: 0 };
      this.m.set(key, s);
    }
    s.used = this.frame;
    this.canvas = s.canvas; this.w = s.w; this.h = s.h; this.cx = s.cx; this.cy = s.cy; this.dq = dq;
    return true;
  }
}
