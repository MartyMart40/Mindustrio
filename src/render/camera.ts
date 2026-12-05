/** Caméra libre : centre en tuiles, zoom en pixels par tuile. */
export const ZOOM_MIN = 6;
export const ZOOM_MAX = 44;

export class Camera {
  x = 0.5;
  y = 0.5;
  zoom = 22;
  /** bornes du zoom (le mode photo les élargit le temps de la prise de vue) */
  zoomMin = ZOOM_MIN;
  zoomMax = ZOOM_MAX;
  /** taille de la vue en pixels CSS */
  w = 1;
  h = 1;

  wx(sx: number): number { return this.x + (sx - this.w / 2) / this.zoom; }
  wy(sy: number): number { return this.y + (sy - this.h / 2) / this.zoom; }
  sx(wx: number): number { return (wx - this.x) * this.zoom + this.w / 2; }
  sy(wy: number): number { return (wy - this.y) * this.zoom + this.h / 2; }

  /** Zoom en gardant fixe le point du monde sous (sx, sy). */
  zoomAt(sx: number, sy: number, factor: number): void {
    const wx = this.wx(sx), wy = this.wy(sy);
    this.zoom = Math.max(this.zoomMin, Math.min(this.zoomMax, this.zoom * factor));
    this.x = wx - (sx - this.w / 2) / this.zoom;
    this.y = wy - (sy - this.h / 2) / this.zoom;
  }
}
