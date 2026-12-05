/**
 * Méduses-sentinelles : la cloche translucide qui flotte au-dessus de son nid (voir sim/meduse.ts).
 * Ombre au sol, cloche qui pulse, filaments qui ondulent ; couleurs de colonie (teinter) et modes de couleurs
 * (couleurAmi). Effets réduits (`calm`) : cloche et filaments figés, plus aucune ondulation. Rien ici ne touche la simulation.
 */
import { MEDUSE, ORGANS } from '../content/content';
import type { GameState, Meduse } from '../sim/types';
import { couleurAmi } from './couleurs';
import type { PaletteCouleurs } from './couleurs';
import { OUTLINE } from './shapes';
import { teinter as tc, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** hauteur (tuiles) de la cloche au-dessus de son ombre */
const LIFT = 0.8;
const BRINS = 7;
/** sous ce zoom (pixels par tuile) la méduse n'est qu'une pastille */
const ZOOM_DETAIL = 15;

export interface ReglagesMeduse {
  /** Effets réduits (ou prefers-reduced-motion) : rien ne bouge */
  calm: boolean;
  pal: PaletteCouleurs;
}

/** Part de croissance (0 à 1) du bourgeon que le nid couve pendant qu'il n'y a pas de méduse. */
export function croissanceMeduse(m: Meduse): number {
  const total = m.rb === true ? MEDUSE.respawn : MEDUSE.first;
  return Math.max(0, Math.min(1, 1 - m.re / total));
}

/** Ondulation latérale (tuiles) d'un point d'un filament : 0 en Effets réduits. */
export function ondulation(brin: number, k: number, t: number, calm: boolean): number {
  return calm ? 0 : Math.sin(t * 2.2 + brin * 1.3 + k * 0.9) * 0.045 * k;
}

/** Dessine une méduse (ou son bourgeon, échelle `s` < 1) dont l'ombre est en (x, y). */
export function dessinerMeduse(g: Ctx, x: number, y: number, t: number, col: string, s: number, zap: number, calm: boolean, detail: boolean): void {
  const tt = calm ? 0 : t;
  const bob = calm ? 0 : Math.sin(tt * 1.6 + x) * 0.05;
  const cy = y - LIFT * s + bob;
  const base = te(col);
  // ombre au sol, plus petite et plus claire quand la cloche s'élève
  g.fillStyle = 'rgba(8,3,12,0.26)';
  g.beginPath(); g.ellipse(x + 0.08, y + 0.1, 0.4 * s, 0.17 * s, 0, 0, TAU); g.fill();
  if (!detail) {
    g.fillStyle = base; g.globalAlpha = 0.8;
    g.beginPath(); g.arc(x, cy, 0.34 * s, 0, TAU); g.fill();
    g.globalAlpha = 1; g.strokeStyle = OUTLINE; g.lineWidth = 0.05; g.stroke();
    return;
  }
  const pulse = calm ? 0 : Math.sin(tt * 2.4);
  const rx = (0.42 + pulse * 0.035) * s, ry = (0.3 - pulse * 0.03) * s;
  const chaud = zap > 0;
  // filaments : sous la cloche, ils ondulent ; éclairés d'orange quand ils touchent
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < BRINS; i++) {
    const f = i / (BRINS - 1) * 2 - 1;
    const ox = x + f * rx * 0.86, oy = cy + ry * (0.35 - Math.abs(f) * 0.12);
    const len = (0.62 + (i % 3) * 0.1) * s;
    g.beginPath(); g.moveTo(ox, oy);
    for (let k = 1; k <= 4; k++) g.lineTo(ox + ondulation(i, k, tt, calm) + f * 0.03 * k, oy + (len * k) / 4);
    g.strokeStyle = OUTLINE; g.globalAlpha = 0.55; g.lineWidth = 0.062 * s; g.stroke();
    g.strokeStyle = chaud ? '#ffc27a' : tc('#e4c8ff'); g.globalAlpha = chaud ? 0.95 : 0.7; g.lineWidth = (chaud ? 0.04 : 0.028) * s; g.stroke();
  }
  g.globalAlpha = 1;
  // cloche : dôme translucide au bord festonné, cœur plus clair
  g.beginPath();
  g.moveTo(x - rx, cy);
  g.ellipse(x, cy, rx, ry * 1.25, 0, Math.PI, TAU);
  const fest = 5, w = (2 * rx) / fest;
  for (let i = 0; i < fest; i++) g.quadraticCurveTo(x + rx - (i + 0.5) * w, cy + ry * 0.55, x + rx - (i + 1) * w, cy);
  g.closePath();
  g.fillStyle = base; g.globalAlpha = 0.52; g.fill();
  g.globalAlpha = 1; g.strokeStyle = OUTLINE; g.lineWidth = 0.045 * s; g.stroke();
  g.fillStyle = tc('#f6eaff'); g.globalAlpha = 0.5 + (calm ? 0 : pulse * 0.1);
  g.beginPath(); g.ellipse(x - rx * 0.12, cy - ry * 0.35, rx * 0.5, ry * 0.5, 0, 0, TAU); g.fill();
  g.globalAlpha = 0.9; g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(x - rx * 0.42, cy - ry * 0.55, 0.035 * s, 0, TAU); g.fill();
  g.globalAlpha = 1; g.lineCap = 'butt';
}

/** Dessine toutes les méduses visibles : au-dessus des unités, sous les tirs. */
export function dessinerMeduses(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, rg: ReglagesMeduse): void {
  for (const o of state.organs.values()) {
    if (!ORGANS[o.type].sentinelle || o.med === undefined || o.building !== 0) continue;
    const m = o.med;
    if (o.x < x0 - 12 || o.x > x1 + 12 || o.y < y0 - 12 || o.y > y1 + 12) continue;
    const col = couleurAmi(rg.pal, 'meduse', ORGANS.meduse.color);
    const detail = zoom >= ZOOM_DETAIL;
    g.save();
    if (m.hp > 0) {
      dessinerMeduse(g, m.x, m.y, time + o.id, col, 1, m.zap, rg.calm, detail);
      if (m.hp < MEDUSE.hp - 0.5) {
        const w = 0.8, px = m.x - w / 2, py = m.y - LIFT - 0.55;
        g.fillStyle = 'rgba(10,4,16,0.7)'; g.fillRect(px, py, w, 0.1);
        g.fillStyle = '#9be8ff'; g.fillRect(px, py, w * Math.max(0, m.hp / MEDUSE.hp), 0.1);
      }
    } else if (o.connected && m.re > 0) {
      // bourgeon : le nid couve la suivante
      const k = 0.3 + 0.4 * croissanceMeduse(m);
      dessinerMeduse(g, o.x + 0.5, o.y + 0.5, time + o.id, col, k, 0, rg.calm, detail);
    }
    g.restore();
  }
}
