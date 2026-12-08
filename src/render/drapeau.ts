/**
 * Drapeau de ralliement (voir sim/ralliement.ts) : une hampe en os plantée dans une base de chair, une membrane
 * qui ondule au bout, à la couleur de la colonie (teinter : teinte du joueur, style et modes de couleurs suivent),
 * et un cercle pointillé du rayon d'effet. Dessiné en repère monde (une unité = une tuile). Rien ici ne touche la simulation.
 * Effets réduits (`calm`) : la membrane et le cercle sont figés. Qualité basse (`lowDetail`) : ni nervures ni voile du cercle.
 */
import type { CreatureId, Pt } from '../sim/types';
import { RAYON_RALLIEMENT } from '../sim/ralliement';
import { OUTLINE, drawCreature } from './shapes';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** hauteur de la hampe (tuiles) et dimensions de la membrane */
export const HAMPE = 1.45;
const LONGUEUR = 0.95, HAUTEUR = 0.58;
/** sous ce zoom (pixels par tuile) le drapeau se réduit à un fanion simple */
const ZOOM_DETAIL = 9;

export interface OptionsDrapeau {
  calm: boolean; lowDetail: boolean; zoom: number; time: number;
  /** 1 : posé ; moins : aperçu translucide */
  alpha: number;
  /** drapeau propre d'une couveuse : couleur de la membrane (celle de la créature qui éclot) */
  teinte?: string;
}

/** Décalage vertical (tuiles) de la membrane à l'abscisse relative u (0 à 1) : nul à la hampe, croît vers le bord libre ; nul en Effets réduits. */
export function ondulation(u: number, t: number, calm: boolean): number {
  return calm ? 0 : Math.sin(t * 3.2 - u * 4.2) * 0.11 * u;
}

/** Cercle du rayon d'effet autour de la tuile (cx, cy). */
export function dessinerCercleRalliement(g: Ctx, cx: number, cy: number, o: OptionsDrapeau): void {
  const px = 1 / Math.max(1, o.zoom);
  g.save();
  g.globalAlpha = o.alpha;
  if (!o.lowDetail) {
    g.fillStyle = tc('rgba(255,120,190,0.07)');
    g.beginPath(); g.arc(cx, cy, RAYON_RALLIEMENT, 0, TAU); g.fill();
  }
  g.lineCap = 'round';
  g.strokeStyle = OUTLINE; g.globalAlpha = o.alpha * 0.55; g.lineWidth = 4.2 * px;
  g.beginPath(); g.arc(cx, cy, RAYON_RALLIEMENT, 0, TAU); g.stroke();
  g.globalAlpha = o.alpha * 0.95;
  g.strokeStyle = tc('#ff9ccb'); g.lineWidth = 2.2 * px;
  if (!o.lowDetail) { g.setLineDash([10 * px, 7 * px]); if (!o.calm) g.lineDashOffset = -o.time * 14 * px; }
  g.beginPath(); g.arc(cx, cy, RAYON_RALLIEMENT, 0, TAU); g.stroke();
  g.restore();
}

/** Le drapeau lui-même, planté sur la tuile (cx, cy) (centre de tuile). */
export function dessinerDrapeau(g: Ctx, cx: number, cy: number, o: OptionsDrapeau): void {
  const foot = cy + 0.38, top = foot - HAMPE;
  const fin = o.zoom < ZOOM_DETAIL;
  g.save();
  g.globalAlpha = o.alpha;
  g.lineJoin = 'round'; g.lineCap = 'round';
  // ombre au sol
  g.fillStyle = 'rgba(10,4,12,0.35)';
  g.beginPath(); g.ellipse(cx + 0.05, foot + 0.04, 0.34, 0.12, 0, 0, TAU); g.fill();
  // base de chair
  g.fillStyle = tc('#8a2d5c'); g.strokeStyle = OUTLINE; g.lineWidth = 0.07;
  g.beginPath(); g.ellipse(cx, foot - 0.02, 0.27, 0.13, 0, 0, TAU); g.fill(); g.stroke();
  // hampe en os : contour, puis os clair
  g.strokeStyle = OUTLINE; g.lineWidth = fin ? 0.16 : 0.2;
  g.beginPath(); g.moveTo(cx, foot - 0.02); g.lineTo(cx, top); g.stroke();
  g.strokeStyle = '#efe4c8'; g.lineWidth = fin ? 0.09 : 0.12;
  g.beginPath(); g.moveTo(cx, foot - 0.02); g.lineTo(cx, top); g.stroke();
  if (!fin) {
    // nœuds de l'os et pointe
    g.fillStyle = '#efe4c8'; g.strokeStyle = OUTLINE; g.lineWidth = 0.04;
    for (const k of [0.3, 0.62]) { g.beginPath(); g.ellipse(cx, foot - HAMPE * k, 0.095, 0.05, 0, 0, TAU); g.fill(); g.stroke(); }
    g.beginPath(); g.arc(cx, top - 0.03, 0.075, 0, TAU); g.fill(); g.stroke();
  }
  // membrane : bord haut collé à la hampe sous la pointe, bord bas plus court, ondulation croissante vers le bord libre
  const n = fin || o.lowDetail ? 4 : 8;
  const y0 = top + 0.06;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = cx + 0.045 + u * LONGUEUR;
    const y = y0 + ondulation(u, o.time, o.calm) - u * 0.04;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const u = i / n;
    const x = cx + 0.045 + u * LONGUEUR * (1 - 0.1 * u);
    const y = y0 + HAUTEUR * (1 - 0.32 * u) + ondulation(u, o.time, o.calm) + u * 0.02;
    g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = o.teinte !== undefined ? o.teinte : tc('rgba(212,72,140,0.94)'); g.fill();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.055; g.stroke();
  if (!fin && !o.lowDetail) {
    // nervures de la membrane
    g.strokeStyle = tc('rgba(255,170,215,0.7)'); g.lineWidth = 0.025;
    for (const u of [0.25, 0.5, 0.75]) {
      g.beginPath();
      g.moveTo(cx + 0.05, y0 + HAUTEUR * 0.5 * u + 0.02);
      g.lineTo(cx + 0.045 + u * LONGUEUR * 0.95, y0 + HAUTEUR * (1 - 0.32 * u) * 0.5 + ondulation(u, o.time, o.calm));
      g.stroke();
    }
  }
  g.restore();
}

/** Aperçu ou drapeau posé : cercle puis drapeau. */
export function dessinerRalliement(g: Ctx, p: Pt, o: OptionsDrapeau): void {
  const cx = p.x + 0.5, cy = p.y + 0.5;
  dessinerCercleRalliement(g, cx, cy, o);
  dessinerDrapeau(g, cx, cy, o);
}

/** Échelle du drapeau propre d'une couveuse (plus petit que le général). */
const ECHELLE_PROPRE = 0.62;

export interface OptionsDrapeauPropre extends OptionsDrapeau {
  /** couveuse sélectionnée : un trait la relie au drapeau et le cercle d'effet apparaît */
  relie: { x: number; y: number } | null;
  creature: CreatureId;
  /** teinte de la créature qui éclot */
  couleur: string;
}

/**
 * Drapeau propre d'une couveuse, posé sur la tuile `p` : plus petit que le général, membrane et petite icône à la
 * teinte de la créature qui éclot. Sélectionnée, la couveuse (`o.relie`) lui est reliée par un trait discret.
 */
export function dessinerDrapeauPropre(g: Ctx, p: Pt, o: OptionsDrapeauPropre): void {
  const cx = p.x + 0.5, cy = p.y + 0.5;
  const px = 1 / Math.max(1, o.zoom);
  if (o.relie !== null) {
    g.save();
    g.globalAlpha = o.alpha * 0.55; g.lineCap = 'round';
    g.strokeStyle = OUTLINE; g.lineWidth = 3 * px;
    g.beginPath(); g.moveTo(o.relie.x, o.relie.y); g.lineTo(cx, cy); g.stroke();
    g.strokeStyle = o.couleur; g.lineWidth = 1.5 * px; g.globalAlpha = o.alpha * 0.9;
    g.setLineDash([6 * px, 6 * px]); if (!o.calm) g.lineDashOffset = -o.time * 10 * px;
    g.beginPath(); g.moveTo(o.relie.x, o.relie.y); g.lineTo(cx, cy); g.stroke();
    g.restore();
    dessinerCercleRalliement(g, cx, cy, { ...o, alpha: o.alpha * 0.55, lowDetail: true });
  }
  g.save();
  g.translate(cx, cy); g.scale(ECHELLE_PROPRE, ECHELLE_PROPRE);
  dessinerDrapeau(g, 0, 0, { ...o, zoom: o.zoom * ECHELLE_PROPRE, teinte: o.couleur });
  g.restore();
  // petite icône de la créature qui éclot, au pied de la hampe
  g.save();
  g.globalAlpha = o.alpha;
  drawCreature(g, o.creature, cx + 0.3, cy + 0.42, 0.32, 0, 0, o.couleur);
  g.restore();
}

/** Icône de la barre d'outils : hampe en os et fanion de chair, centrés sur (x, y), u pixels par unité. */
export function drawDrapeauIcon(g: Ctx, x: number, y: number, u: number): void {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.3 * u;
  g.beginPath(); g.moveTo(x - 0.22 * u, y + 0.42 * u); g.lineTo(x - 0.22 * u, y - 0.42 * u); g.stroke();
  g.strokeStyle = '#efe4c8'; g.lineWidth = 0.17 * u;
  g.beginPath(); g.moveTo(x - 0.22 * u, y + 0.42 * u); g.lineTo(x - 0.22 * u, y - 0.42 * u); g.stroke();
  g.beginPath();
  g.moveTo(x - 0.18 * u, y - 0.38 * u);
  g.quadraticCurveTo(x + 0.15 * u, y - 0.5 * u, x + 0.44 * u, y - 0.3 * u);
  g.quadraticCurveTo(x + 0.2 * u, y - 0.1 * u, x + 0.4 * u, y + 0.08 * u);
  g.quadraticCurveTo(x + 0.1 * u, y + 0.02 * u, x - 0.18 * u, y + 0.12 * u);
  g.closePath();
  g.fillStyle = tc('#d4488c'); g.fill();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * u; g.stroke();
}
