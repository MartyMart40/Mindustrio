/**
 * Ouvrières ailées : petites abeilles-fourmis qui portent une goutte de sève lumineuse (voir sim/ouvrieres.ts).
 * Ombre au sol, corps en trois parties, deux ailes de verre, goutte de sève sous l'abdomen ; un trait de soin les relie à
 * l'organe qu'elles réparent, au chantier qu'elles pressent ou à la coupure qu'elles referment. Couleurs de colonie (teinter)
 * et modes de couleurs (couleurAmi). Effets réduits (`calm`) : ailes repliées et figées, aucun battement, trait fixe.
 * Rien ici ne touche la simulation.
 */
import { ORGANS, OUVRIERES } from '../content/content';
import type { GameState, Ouvriere } from '../sim/types';
import { couleurAmi } from './couleurs';
import type { PaletteCouleurs } from './couleurs';
import { OUTLINE } from './shapes';
import { teinter as tc, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** hauteur (tuiles) de l'ouvrière au-dessus de son ombre */
const LIFT = 0.45;
/** sous ce zoom (pixels par tuile) l'ouvrière n'est qu'un point doré */
const ZOOM_DETAIL = 14;

export interface ReglagesOuvrieres {
  /** Effets réduits (ou prefers-reduced-motion) : rien ne bat */
  calm: boolean;
  pal: PaletteCouleurs;
}

/** Ouverture (radians) d'une aile : fixe, ailes repliées, en Effets réduits ; sinon elle bat vite. */
export function angleAile(t: number, calm: boolean): number {
  return calm ? 0.25 : 0.55 + Math.sin(t * 38) * 0.3;
}

/** Couleur du trait de soin selon la tâche (1 soin, 2 chantier, 3 coupure). */
export function couleurTrait(k: number): string {
  return k === 1 ? '#b8ff9a' : k === 2 ? '#ffd27a' : '#bff3ff';
}

/** Dessine une ouvrière dont l'ombre est en (x, y), tournée vers `face` (-1 gauche, 1 droite). */
export function dessinerOuvriere(g: Ctx, x: number, y: number, t: number, col: string, face: number, calm: boolean, detail: boolean): void {
  const bob = calm ? 0 : Math.sin(t * 5 + x * 1.7) * 0.03;
  const cy = y - LIFT + bob;
  const base = te(col);
  g.fillStyle = 'rgba(8,6,2,0.24)';
  g.beginPath(); g.ellipse(x + 0.04, y + 0.06, 0.17, 0.07, 0, 0, TAU); g.fill();
  if (!detail) {
    g.fillStyle = base;
    g.beginPath(); g.arc(x, cy, 0.14, 0, TAU); g.fill();
    g.fillStyle = tc('#ffe680'); g.beginPath(); g.arc(x, cy + 0.12, 0.06, 0, TAU); g.fill();
    return;
  }
  const f = face < 0 ? -1 : 1;
  // ailes : deux lames de verre posées sur le thorax
  const a = angleAile(t, calm);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.018; g.fillStyle = 'rgba(235,250,255,0.55)';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(x - f * 0.05, cy - 0.04, 0.17, 0.05, f * s * a, 0, TAU);
    g.fill(); g.stroke();
  }
  // abdomen rayé, thorax, tête
  g.strokeStyle = OUTLINE; g.lineWidth = 0.03;
  g.fillStyle = base;
  g.beginPath(); g.ellipse(x - f * 0.13, cy + 0.01, 0.12, 0.08, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = tc('#3a2208');
  g.fillRect(x - f * 0.13 - 0.012, cy - 0.06, 0.024, 0.14);
  g.fillStyle = base;
  g.beginPath(); g.ellipse(x, cy, 0.07, 0.06, 0, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.arc(x + f * 0.1, cy - 0.005, 0.05, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#1a0f05';
  g.beginPath(); g.arc(x + f * 0.115, cy - 0.015, 0.014, 0, TAU); g.fill();
  g.lineCap = 'round'; g.strokeStyle = OUTLINE; g.lineWidth = 0.014;
  g.beginPath(); g.moveTo(x + f * 0.13, cy - 0.04); g.lineTo(x + f * 0.19, cy - 0.1); g.stroke();
  // goutte de sève lumineuse sous l'abdomen
  const lueur = calm ? 0.8 : 0.7 + Math.sin(t * 4) * 0.2;
  g.fillStyle = `rgba(255,236,130,${lueur * 0.35})`;
  g.beginPath(); g.arc(x - f * 0.06, cy + 0.17, 0.11, 0, TAU); g.fill();
  g.fillStyle = tc('#ffe680'); g.globalAlpha = 0.95;
  g.beginPath(); g.arc(x - f * 0.06, cy + 0.17, 0.052, 0, TAU); g.fill();
  g.globalAlpha = 1; g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(x - f * 0.075, cy + 0.15, 0.016, 0, TAU); g.fill();
  g.lineCap = 'butt';
}

/** Où regarde l'ouvrière : vers sa cible, ou vers son nid quand elle rentre. */
function sens(w: Ouvriere, nx: number): number {
  return (w.m === 3 ? nx : w.m === 0 ? 1 : w.tx - w.x);
}

/** Dessine toutes les ouvrières visibles : au-dessus des unités, sous les tirs. */
export function dessinerOuvrieres(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, rg: ReglagesOuvrieres): void {
  for (const o of state.organs.values()) {
    if (ORGANS[o.type].ouvrieres !== true || o.ouv === undefined || o.building !== 0) continue;
    if (o.x < x0 - 14 || o.x > x1 + 14 || o.y < y0 - 14 || o.y > y1 + 14) continue;
    const col = couleurAmi(rg.pal, 'ouvrieres', ORGANS.ouvrieres.color);
    const detail = zoom >= ZOOM_DETAIL;
    g.save();
    for (let i = 0; i < o.ouv.length; i++) {
      const w = o.ouv[i];
      if (w.hp <= 0) continue;
      const t = time + o.id + i * 1.7;
      if (w.m === 2) {
        // trait de soin : de la goutte de sève à la cible (segment coupé, organe soigné ou en chantier)
        g.lineCap = 'round';
        const sx = w.x, sy = w.y - LIFT + 0.17;
        const pulse = rg.calm ? 0.8 : 0.65 + Math.sin(t * 9) * 0.25;
        g.strokeStyle = OUTLINE; g.globalAlpha = 0.5; g.lineWidth = 0.1;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(w.tx, w.ty); g.stroke();
        g.strokeStyle = tc(couleurTrait(w.k)); g.globalAlpha = pulse; g.lineWidth = 0.05;
        g.stroke();
        g.globalAlpha = 1; g.lineCap = 'butt';
      }
      const dx = sens(w, o.x + 0.5 - w.x);
      dessinerOuvriere(g, w.x, w.y, t, col, dx < 0 ? -1 : 1, rg.calm, detail);
      if (w.hp < OUVRIERES.hp - 0.5) {
        const bw = 0.4, px = w.x - bw / 2, py = w.y - LIFT - 0.3;
        g.fillStyle = 'rgba(10,6,2,0.7)'; g.fillRect(px, py, bw, 0.07);
        g.fillStyle = '#9be8ff'; g.fillRect(px, py, bw * Math.max(0, w.hp / OUVRIERES.hp), 0.07);
      }
    }
    g.restore();
  }
}
