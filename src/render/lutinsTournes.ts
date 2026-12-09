/**
 * Lutins pré-tournés par paliers de 22,5 degrés, pour les grosses foules en vue rapprochée.
 * Un drawImage tourné coûte cher sans GPU (rééchantillonnage de chaque lutin) ; une copie déjà tournée se pose
 * sans rotation, à pixel entier. Le cap est arrondi au palier le plus proche (erreur de 11 degrés au plus).
 * Les copies sont rangées par lutin source dans une WeakMap : elles disparaissent avec lui.
 */
export const PALIERS = 16;
const PAS = (Math.PI * 2) / PALIERS;
/** copies construites au plus par image d'écran */
export const BUILD_ROT_MAX = 24;
/** au-delà de ce côté (pixels), un lutin n'est pas pré-tourné */
const COTE_MAX = 150;

export interface Tourne { canvas: HTMLCanvasElement; w: number }

export class LutinsTournes {
  private cache = new WeakMap<HTMLCanvasElement, (Tourne | undefined)[]>();
  private built = 0;
  beginFrame(): void { this.built = 0; }

  /** palier de rotation (0 à PALIERS - 1) le plus proche du cap `th` (radians) */
  static palier(th: number): number {
    const k = Math.round(th / PAS) % PALIERS;
    return k < 0 ? k + PALIERS : k;
  }

  /**
   * Copie du carré `size` de `src` (coin source horizontal `sx`) tournée du palier `k`, ou null si elle n'existe pas encore
   * (il faut alors dessiner le lutin tourné au vol) ou si le lutin est trop grand. `img` distingue les images de la planche.
   */
  get(src: HTMLCanvasElement, sx: number, size: number, img: number, k: number): Tourne | null {
    if (size > COTE_MAX) return null;
    let l = this.cache.get(src);
    if (l === undefined) { l = []; this.cache.set(src, l); }
    const idx = (img < 0 ? 0 : img) * PALIERS + k;
    let t = l[idx];
    if (t === undefined) {
      if (this.built >= BUILD_ROT_MAX) return null;
      this.built++;
      const a = k * PAS, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      const w = Math.ceil(size * (c + s)) + 1;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = w;
      const g = cv.getContext('2d');
      if (g === null) return null;
      g.translate(w / 2, w / 2); g.rotate(a);
      g.drawImage(src, sx, 0, size, size, -size / 2, -size / 2, size, size);
      t = { canvas: cv, w };
      l[idx] = t;
    }
    return t;
  }
}
