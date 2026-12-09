/**
 * Halo d'assaut : une lueur rouge très légère au bord de l'écran, du côté d'où arrive la masse des humains.
 * Plus la foule hors champ est nombreuse, plus la lueur est marquée (rien sous HALO_MIN humains, pleine vers HALO_PLEIN).
 *
 * Coût : un seul passage sur les humains (le calcul se fait en lisant leur position) et au plus quatre rectangles
 * remplis par un dégradé linéaire mis en cache (un par bord, refait seulement si la taille ou la couleur change).
 * Aucun tracé par unité. En Effets réduits, la lueur reste fixe (pas de pulsation).
 */
import type { Human } from '../sim/types';
import { estBoss } from './humains';

/** Humains hors champ en dessous desquels il n'y a aucun halo. */
export const HALO_MIN = 14;
/** Humains hors champ pour un halo plein. */
export const HALO_PLEIN = 150;
/** Opacité maximale du halo, au bord de l'écran. */
export const HALO_ALPHA = 0.4;

/** Intensité (0 à 1) du halo selon le poids de la foule hors champ. Pur. */
export function intensiteHalo(poidsHors: number): number {
  if (!(poidsHors > HALO_MIN)) return 0;
  const t = Math.min(1, (poidsHors - HALO_MIN) / (HALO_PLEIN - HALO_MIN));
  return Math.pow(t, 0.8);
}

/** Poids d'un humain dans la foule : un boss compte pour 6, les convois (ravitaillement, pas un assaut) pour 0. */
export function poidsHumain(h: Human): number {
  if (h.conv !== undefined) return 0;
  return estBoss(h.type) ? 6 : 1;
}

/** Part de chaque bord (gauche, droite, haut, bas) selon la direction moyenne (ux, uy) de la masse, de 0 à 1. Pur. */
export function partsBords(ux: number, uy: number, out: [number, number, number, number] = [0, 0, 0, 0]): [number, number, number, number] {
  const m = Math.min(1, Math.hypot(ux, uy));
  const ceinture = (1 - m) * 0.6; // masse tout autour : un peu de lueur de chaque côté
  out[0] = Math.min(1, Math.max(0, -ux) + ceinture);
  out[1] = Math.min(1, Math.max(0, ux) + ceinture);
  out[2] = Math.min(1, Math.max(0, -uy) + ceinture);
  out[3] = Math.min(1, Math.max(0, uy) + ceinture);
  return out;
}

/** « #rrggbb » en « r,g,b » (gris sombre si la couleur n'est pas de cette forme). */
function rgb(c: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  return m ? parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) : '255,90,70';
}

interface CamLike { x: number; y: number; zoom: number; w: number; h: number }

export class HaloAssaut {
  private k = 0;
  private ux = 0;
  private uy = 0;
  private t = -1;
  private cle = '';
  private grad: CanvasGradient[] = [];
  private depth = 0;
  private readonly parts: [number, number, number, number] = [0, 0, 0, 0];

  dessiner(g: CanvasRenderingContext2D, humans: ReadonlyMap<number, Human>, cam: CamLike, couleur: string, time: number, calme: boolean): void {
    const dt = this.t < 0 ? 1 : Math.min(0.25, Math.max(0, time - this.t));
    this.t = time;
    // lecture de la foule : poids hors champ et direction moyenne (vecteurs unitaires depuis le centre de l'écran)
    let poids = 0, sx = 0, sy = 0;
    if (humans.size >= HALO_MIN) {
      const hw = cam.w / 2 / cam.zoom, hh = cam.h / 2 / cam.zoom;
      const cx = cam.x, cy = cam.y;
      for (const h of humans.values()) {
        const dx = h.x - cx, dy = h.y - cy;
        if (Math.abs(dx) <= hw && Math.abs(dy) <= hh) continue; // dans le champ : on la voit
        const w = poidsHumain(h);
        if (w === 0) continue;
        const d = Math.hypot(dx, dy) || 1;
        poids += w; sx += w * dx / d; sy += w * dy / d;
      }
    }
    const cible = intensiteHalo(poids);
    const ease = 1 - Math.exp(-dt * (cible > this.k ? 2.5 : 1.2));
    if (this.k < 0.01 && cible > 0) { this.ux = sx / poids; this.uy = sy / poids; this.k = cible * 0.2; }
    else if (poids > 0) { this.ux += (sx / poids - this.ux) * ease; this.uy += (sy / poids - this.uy) * ease; }
    this.k += (cible - this.k) * ease;
    if (this.k < 0.01) return;
    const a0 = this.k * HALO_ALPHA * (calme ? 1 : 0.9 + 0.1 * Math.sin(time * 2.2));
    if (a0 < 0.015) return;
    this.preparer(g, cam.w, cam.h, couleur);
    const p = partsBords(this.ux, this.uy, this.parts);
    const w = cam.w, h = cam.h, d = this.depth, gr = this.grad;
    for (let i = 0; i < 4; i++) {
      const a = a0 * p[i];
      if (a < 0.012) continue;
      g.globalAlpha = a;
      g.fillStyle = gr[i];
      if (i === 0) g.fillRect(0, 0, d, h);
      else if (i === 1) g.fillRect(w - d, 0, d, h);
      else if (i === 2) g.fillRect(0, 0, w, d);
      else g.fillRect(0, h - d, w, d);
    }
    g.globalAlpha = 1;
  }

  /** Dégradés des quatre bords (en pixels CSS : le contexte est alors à l'échelle de l'écran), refaits si besoin. */
  private preparer(g: CanvasRenderingContext2D, w: number, h: number, couleur: string): void {
    const cle = w + 'x' + h + couleur;
    if (cle === this.cle) return;
    this.cle = cle;
    const d = this.depth = Math.max(48, Math.min(120, Math.min(w, h) * 0.2));
    const c = rgb(couleur), plein = 'rgba(' + c + ',1)', nul = 'rgba(' + c + ',0)';
    const mk = (x0: number, y0: number, x1: number, y1: number): CanvasGradient => {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, plein); gr.addColorStop(0.45, 'rgba(' + c + ',0.35)'); gr.addColorStop(1, nul);
      return gr;
    };
    this.grad = [mk(0, 0, d, 0), mk(w, 0, w - d, 0), mk(0, 0, 0, d), mk(0, h, 0, h - d)];
  }
}
