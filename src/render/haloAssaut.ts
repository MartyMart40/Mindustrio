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
  private coul = '255,90,70';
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
    this.coul = rgb(couleur);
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
    // repères de forme : des chevrons « < > ^ v » pointés vers le bord menacé, à contour sombre et clair. La lueur seule (rouge très pâle) se perd la nuit, chez un
    // daltonien, ou sur un fond rouge ; les chevrons se lisent sans la teinte. Fixes en Effets réduits (`calme`), ils battent un peu vers le bord sinon.
    const glisse = calme ? 0 : (0.5 + 0.5 * Math.sin(time * 3)) * 5;
    const base = Math.min(1, a0 / HALO_ALPHA);
    for (let i = 0; i < 4; i++) {
      const ca = Math.min(1, 0.5 + 0.6 * base) * p[i];
      if (ca < 0.12) continue;
      this.chevrons(g, i, w, h, d, ca, glisse, this.coul);
    }
  }

  /** Une rangée de chevrons sur le bord i (0 gauche, 1 droite, 2 haut, 3 bas), pointés vers l'extérieur. Opacité `a`, décalage `dec` vers le bord en pixels. */
  private chevrons(g: CanvasRenderingContext2D, i: number, w: number, h: number, d: number, a: number, dec: number, c: string): void {
    const horiz = i >= 2; // bord haut ou bas : la rangée court en x
    const L = horiz ? w : h;
    const n = Math.max(3, Math.min(9, Math.floor(L / 72)));
    const s = Math.max(10, Math.min(16, d * 0.14)); // demi-taille d'un chevron
    const dedans = Math.max(14, d * 0.22) - dec; // distance du bord à la pointe
    const sg = i === 0 || i === 2 ? -1 : 1; // sens vers l'extérieur sur l'axe du bord
    g.lineCap = 'round'; g.lineJoin = 'round';
    const trace = (): void => {
      g.beginPath();
      for (let j = 0; j < n; j++) {
        const m = ((j + 0.5) / n) * L;
        // pointe à `dedans` du bord, branches reculées vers l'intérieur
        const bord = i === 0 ? dedans : i === 1 ? w - dedans : i === 2 ? dedans : h - dedans;
        const arriere = bord - sg * s * 0.9; // retrait des branches, du côté de l'écran
        if (horiz) { g.moveTo(m - s, arriere); g.lineTo(m, bord); g.lineTo(m + s, arriere); }
        else { g.moveTo(arriere, m - s); g.lineTo(bord, m); g.lineTo(arriere, m + s); }
      }
    };
    g.globalAlpha = a * 0.75; g.strokeStyle = 'rgb(18,4,8)'; g.lineWidth = 9; trace(); g.stroke();
    g.globalAlpha = a; g.strokeStyle = 'rgb(' + c + ')'; g.lineWidth = 5.5; trace(); g.stroke();
    g.globalAlpha = a * 0.85; g.strokeStyle = 'rgb(255,236,226)'; g.lineWidth = 2; trace(); g.stroke();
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
