/**
 * Arche volante (voir sim/arche.ts) : une grande île de chair qui plane, masse de chair et de racines pendantes, petits organes
 * posés sur le dessus, deux ailes membraneuses géantes qui battent lentement, ombre portée au sol, cordon pulsant jusqu'au cerveau,
 * zone d'ancrage marquée au sol. Pendant le chantier, la même île grossit au sol, sans ailes, jusqu'à s'élever.
 * L'île et l'aile sont pré-rendues une fois en lutins (refaits seulement si la taille à l'écran, la couleur, la teinte, le style ou le
 * mode de couleurs changent) ; l'aile est tournée à chaque image autour de son épaule : aucune allocation par image.
 * Couleurs de colonie (teinter) et modes de couleurs (couleurAmi). Effets réduits (`calm`) : ailes, flottement, pulsations figés.
 * Rien ici ne touche la simulation.
 */
import { ARCHE, ORGANS } from '../content/content';
import { archeAncre } from '../sim/arche';
import type { ArcheEtat, GameState, Organ } from '../sim/types';
import { couleurAmi } from './couleurs';
import type { ModeCouleurs, PaletteCouleurs } from './couleurs';
import { OUTLINE } from './shapes';
import { teinter as tc, apparenceCourante, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** hauteur (tuiles) de l'île au-dessus de son ombre, une fois envolée */
export const HAUTEUR_ARCHE = 3.2;
/** sous ce zoom (pixels par tuile) l'Arche n'est qu'une masse et deux triangles */
const ZOOM_DETAIL = 6;
/** lutin de l'île : 8 x 5,4 tuiles, le milieu du dessus de l'île est en (4, 1,45) */
const IL_W = 8, IL_H = 5.4, IL_CX = 4, IL_CY = 1.45;
/** lutin d'une aile : 5,2 x 3,2 tuiles, l'épaule est en (0,25, 1,45) ; elle pointe vers la droite */
const AI_W = 5.2, AI_H = 3.2, AI_EX = 0.25, AI_EY = 1.45;
/** épaules (tuiles, relatives au milieu du dessus de l'île) */
const EPAULE_X = 3.0, EPAULE_Y = -0.1;
/** période (secondes) d'un battement, et amplitude des ailes (radians) */
const PERIODE = 4.4;

export interface ReglagesArche {
  /** Effets réduits (ou prefers-reduced-motion) : rien ne bouge */
  calm: boolean;
  pal: PaletteCouleurs;
  /** pixels réels par pixel CSS */
  dpr: number;
}

interface Lutins { ile: HTMLCanvasElement; aile: HTMLCanvasElement; dq: number }
const lutinsMemo = new Map<string, Lutins>();
const TIRETS = [0.3, 0.26];
const SANS_TIRET: number[] = [];

/** Hauteur (tuiles) au-dessus du sol pour un envol z (0 à 1) : montée douce. */
export function hauteurArche(z: number): number {
  const k = Math.max(0, Math.min(1, z));
  return HAUTEUR_ARCHE * k * k * (3 - 2 * k);
}

/** Flottement vertical (tuiles) : nul en Effets réduits. */
export function flottementArche(t: number, calm: boolean): number {
  return calm ? 0 : Math.sin(t * 0.9) * 0.09;
}

/** Angle (radians) des ailes au temps t : un battement lent ; plus vif pendant l'envol (`z` < 1). Constant en Effets réduits. */
export function angleAiles(t: number, z: number, calm: boolean): number {
  if (calm) return 0.28;
  const vif = z < 1 ? 1.9 : 1;
  return 0.3 + Math.sin((t * TAU * vif) / PERIODE) * 0.42;
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.ceil(w)); c.height = Math.max(2, Math.ceil(h));
  return c;
}

/** L'île : masse de chair, racines pendantes, organes posés dessus. */
function dessinerIle(g: Ctx, dq: number, col: string): void {
  g.setTransform(dq, 0, 0, dq, 0, 0);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // racines pendantes, derrière la masse : tronc sombre, âme claire, bulbe au bout
  const racines: [number, number, number, number][] = [
    [1.2, 2.6, 0.8, 1.7], [1.9, 3.0, 1.5, 2.1], [2.6, 3.3, 2.5, 1.5], [3.3, 3.5, 3.5, 1.9],
    [4.1, 3.55, 4.0, 1.4], [4.8, 3.5, 4.9, 2.0], [5.5, 3.3, 5.7, 1.6], [6.2, 3.0, 6.7, 2.0], [6.9, 2.5, 7.2, 1.4],
  ];
  for (const [x, y, dx, len] of racines) {
    const ex = x + (dx - 4) * 0.12 + (x < 4 ? -0.25 : 0.25), ey = y + len;
    g.strokeStyle = OUTLINE; g.lineWidth = 0.2;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (ex - x) * 0.2, y + len * 0.55, ex, ey); g.stroke();
    g.strokeStyle = tc('#7a3358'); g.lineWidth = 0.13;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (ex - x) * 0.2, y + len * 0.55, ex, ey); g.stroke();
    g.fillStyle = tc('#e7a7c9'); g.strokeStyle = OUTLINE; g.lineWidth = 0.04;
    g.beginPath(); g.arc(ex, ey, 0.1, 0, TAU); g.fill(); g.stroke();
  }
  // masse : dessous lourd et arrondi, dessus presque plat
  const corps = (): void => {
    g.beginPath();
    g.moveTo(0.7, 1.6);
    g.bezierCurveTo(1.0, 2.8, 2.4, 3.55, 4, 3.65);
    g.bezierCurveTo(5.6, 3.55, 7.0, 2.8, 7.3, 1.6);
    g.bezierCurveTo(6.4, 0.9, 5, 0.75, 4, 0.75);
    g.bezierCurveTo(3, 0.75, 1.6, 0.9, 0.7, 1.6);
    g.closePath();
  };
  const gr = g.createLinearGradient(0, 0.75, 0, 3.65);
  gr.addColorStop(0, tc('#e3a6c4')); gr.addColorStop(0.35, tc('#c25b88')); gr.addColorStop(1, tc('#5c2547'));
  g.fillStyle = gr; g.strokeStyle = OUTLINE; g.lineWidth = 0.075;
  corps(); g.fill(); g.stroke();
  // dessus : peau claire, veines
  g.save(); corps(); g.clip();
  g.fillStyle = tc('rgba(255,222,238,0.45)');
  g.beginPath(); g.ellipse(4, 1.25, 3.0, 0.5, 0, 0, TAU); g.fill();
  g.strokeStyle = tc('rgba(120,36,84,0.55)'); g.lineWidth = 0.04;
  for (const k of [-2.4, -1.4, -0.4, 0.7, 1.7, 2.6]) {
    g.beginPath(); g.moveTo(4 + k * 0.8, 1.0); g.quadraticCurveTo(4 + k * 1.1, 2.2, 4 + k * 0.7, 3.5); g.stroke();
  }
  g.strokeStyle = tc('rgba(255,210,232,0.28)'); g.lineWidth = 0.05;
  g.beginPath(); g.moveTo(1.4, 1.7); g.quadraticCurveTo(2.8, 2.5, 4.6, 2.55); g.stroke();
  g.restore();
  // petits organes posés sur le dessus : bulbes, épines, une tourelle, des spores
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
  const bulbes: [number, number, number, string][] = [[2.0, 1.0, 0.2, '#f2c14e'], [2.9, 0.84, 0.15, '#9be564'], [5.1, 0.84, 0.17, '#c77dff'], [6.0, 1.0, 0.21, '#f2c14e']];
  for (const [x, y, r, c] of bulbes) {
    g.fillStyle = tc(c);
    g.beginPath(); g.ellipse(x, y - r * 0.4, r, r * 1.15, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.arc(x - r * 0.3, y - r * 0.8, r * 0.28, 0, TAU); g.fill();
  }
  g.fillStyle = tc('#e86a8f');
  for (const x of [1.45, 3.55, 4.45, 6.55]) {
    g.beginPath(); g.moveTo(x - 0.1, 1.0); g.lineTo(x, 0.45 + (x % 2) * 0.12); g.lineTo(x + 0.1, 1.0); g.closePath(); g.fill(); g.stroke();
  }
  // tourelle centrale : tige et corolle
  g.fillStyle = tc('#a8416f');
  g.beginPath(); g.moveTo(3.82, 0.95); g.lineTo(3.9, 0.15); g.lineTo(4.1, 0.15); g.lineTo(4.18, 0.95); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = col;
  g.beginPath(); g.ellipse(4, 0.12, 0.3, 0.17, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.beginPath(); g.arc(3.9, 0.08, 0.05, 0, TAU); g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineCap = 'butt';
}

/** Une aile membraneuse, tournée vers la droite, l'épaule à gauche : membrane festonnée soutenue par des os. */
function dessinerAile(g: Ctx, dq: number): void {
  g.setTransform(dq, 0, 0, dq, 0, 0);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const bords: [number, number][] = [[4.1, 2.45], [3.0, 2.85], [1.85, 2.75], [0.85, 2.25]];
  g.beginPath();
  g.moveTo(AI_EX, AI_EY);
  g.bezierCurveTo(1.0, 0.35, 3.3, 0.0, 5.05, 0.95);
  g.quadraticCurveTo(5.0, 1.8, 4.1, 2.45);
  g.quadraticCurveTo(3.55, 2.1, 3.0, 2.85);
  g.quadraticCurveTo(2.4, 2.3, 1.85, 2.75);
  g.quadraticCurveTo(1.35, 2.2, 0.85, 2.25);
  g.quadraticCurveTo(0.5, 1.95, AI_EX, AI_EY);
  g.closePath();
  const gr = g.createLinearGradient(0, 0.2, 0, 2.9);
  gr.addColorStop(0, tc('rgba(250,214,236,0.82)')); gr.addColorStop(1, tc('rgba(196,116,170,0.5)'));
  g.fillStyle = gr; g.fill();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.06; g.stroke();
  g.strokeStyle = tc('rgba(116,38,86,0.8)'); g.lineWidth = 0.05;
  g.beginPath(); g.moveTo(AI_EX, AI_EY); g.bezierCurveTo(1.2, 0.55, 3.2, 0.3, 5.0, 0.95); g.stroke();
  g.lineWidth = 0.035;
  for (const [x, y] of bords) { g.beginPath(); g.moveTo(AI_EX, AI_EY); g.quadraticCurveTo((AI_EX + x) / 2, (AI_EY + y) / 2 - 0.35, x, y - 0.05); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.02;
  g.beginPath(); g.moveTo(0.9, 1.2); g.quadraticCurveTo(2.4, 0.7, 4.0, 1.05); g.stroke();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineCap = 'butt';
}

/** Lutins pour d pixels réels par tuile (taille arrondie par paliers, pour ne pas refaire à chaque pas de zoom). */
function lutins(d: number, col: string, mode: ModeCouleurs): Lutins {
  const dq = Math.max(6, Math.min(56, Math.round(d / 4) * 4));
  const key = dq + '|' + col + '|' + mode + '|' + apparenceCourante();
  let c = lutinsMemo.get(key);
  if (c !== undefined) return c;
  if (lutinsMemo.size > 6) lutinsMemo.clear();
  const ile = canvas(IL_W * dq, IL_H * dq), aile = canvas(AI_W * dq, AI_H * dq);
  dessinerIle(ile.getContext('2d')!, dq, col);
  dessinerAile(aile.getContext('2d')!, dq);
  c = { ile, aile, dq };
  lutinsMemo.set(key, c);
  return c;
}

/** Les deux ailes, tournées autour des épaules ; `s` : échelle (chantier), (cx, cy) : milieu du dessus de l'île. */
function dessinerAiles(g: Ctx, c: Lutins, cx: number, cy: number, ang: number, s: number, alpha: number): void {
  const k = 1 / c.dq;
  // foreshortening : l'aile qui monte se raccourcit un peu
  const ra = Math.cos(ang * 0.5);
  g.globalAlpha = alpha;
  for (let i = 0; i < 2; i++) {
    const sg = i === 0 ? -1 : 1;
    g.save();
    g.translate(cx + sg * EPAULE_X * s, cy + EPAULE_Y * s);
    g.scale(sg * s, s);
    g.rotate(-ang);
    g.scale(1, ra);
    g.drawImage(c.aile, 0, 0, c.aile.width, c.aile.height, -AI_EX, -AI_EY, c.aile.width * k, c.aile.height * k);
    g.restore();
  }
  g.globalAlpha = 1;
}

/** Île : milieu du dessus en (cx, cy), échelle s. */
function dessinerCorps(g: Ctx, c: Lutins, cx: number, cy: number, s: number, alpha: number): void {
  const k = 1 / c.dq * s;
  g.globalAlpha = alpha;
  g.drawImage(c.ile, 0, 0, c.ile.width, c.ile.height, cx - IL_CX * s, cy - IL_CY * s, c.ile.width * k, c.ile.height * k);
  g.globalAlpha = 1;
}

/** Lueurs vivantes sur l'île (pulsation douce) : quelques organes qui s'allument, le cœur de la corolle. */
function dessinerLueurs(g: Ctx, cx: number, cy: number, t: number, calm: boolean, col: string): void {
  const p = calm ? 0.6 : 0.5 + 0.5 * Math.sin(t * 2.1);
  g.fillStyle = col;
  g.globalAlpha = 0.25 + 0.35 * p;
  g.beginPath(); g.arc(cx, cy - 1.33, 0.38 + 0.06 * p, 0, TAU); g.fill();
  g.globalAlpha = 0.5 + 0.4 * p;
  g.beginPath(); g.arc(cx, cy - 1.33, 0.17, 0, TAU); g.fill();
  g.fillStyle = '#ffe9a6';
  for (let i = 0; i < 4; i++) {
    const x = i < 2 ? -2.0 + i * 0.9 : 1.1 + (i - 2) * 0.9, a = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.7);
    g.globalAlpha = 0.2 + 0.4 * a;
    g.beginPath(); g.arc(cx + x, cy - 0.42, 0.07, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}

/** Point (x ou y) à la fraction p de la courbe quadratique a, m, b. */
const bez = (a: number, m: number, b: number, p: number): number => (1 - p) * (1 - p) * a + 2 * (1 - p) * p * m + p * p * b;

/** Cordon aérien : de l'île au cerveau, qui s'affaisse sous son poids, avec des impulsions qui filent vers le cerveau. */
function dessinerCordon(g: Ctx, x0: number, y0: number, x1: number, y1: number, ax: number, ay: number, bx: number, by: number, t: number, calm: boolean, col: string): void {
  if (Math.max(ax, bx) < x0 - 2 || Math.min(ax, bx) > x1 + 2 || Math.max(ay, by) < y0 - 8 || Math.min(ay, by) > y1 + 8) return;
  const L = Math.hypot(bx - ax, by - ay);
  const mx = (ax + bx) / 2, my = (ay + by) / 2 + Math.min(7, 0.5 + L * 0.03);
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(8,3,12,0.3)'; g.lineWidth = 0.26;
  g.beginPath(); g.moveTo(ax + 0.1, ay + 0.1); g.quadraticCurveTo(mx + 0.1, my + 0.1, bx + 0.1, by + 0.1); g.stroke();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.22;
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
  g.strokeStyle = tc('#d870a4'); g.lineWidth = 0.13;
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
  // impulsions : points clairs qui filent vers le cerveau (espacés de ~9 tuiles, au plus 48), seulement celles à l'écran
  const n = Math.max(1, Math.min(48, Math.round(L / 9)));
  g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const p = calm ? (i + 0.5) / n : ((t * 0.12 + i / n) % 1);
    const px = bez(ax, mx, bx, p), py = bez(ay, my, by, p);
    if (px < x0 - 1 || px > x1 + 1 || py < y0 - 1 || py > y1 + 1) continue;
    g.globalAlpha = 0.55 + (calm ? 0.2 : 0.3 * Math.sin(t * 5 + i));
    g.beginPath(); g.arc(px, py, 0.15, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  g.lineCap = 'butt';
}

/** Zone d'ancrage au sol : le tapis de l'Arche, un anneau pointillé qui respire et un voile très léger. */
function dessinerZone(g: Ctx, a: ArcheEtat, t: number, calm: boolean): void {
  const cx = a.gx + 0.5, cy = a.gy + 0.5, R = ARCHE.rayon;
  g.fillStyle = tc('rgba(255,170,215,0.07)');
  g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
  g.strokeStyle = tc('rgba(255,190,225,0.5)'); g.lineWidth = 0.07;
  g.setLineDash(TIRETS);
  g.lineDashOffset = calm ? 0 : -t * 0.4;
  g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
  g.setLineDash(SANS_TIRET); g.lineDashOffset = 0;
  // le noyau : source de tentacules
  g.strokeStyle = tc('rgba(255,225,240,0.55)'); g.lineWidth = 0.05;
  const r = ARCHE.noyau + 0.5;
  g.strokeRect(cx - r, cy - r, 2 * r, 2 * r);
}

/** Dard : un trait fin de l'île à l'impact, puis un anneau de choc. */
function dessinerDard(g: Ctx, a: ArcheEtat, bx: number, by: number): void {
  const p = 1 - a.dt / ARCHE.dardTics;
  const k = Math.min(1, p / 0.6);
  const sx = bx + (a.dx - bx) * Math.max(0, k - 0.22), sy = by + (a.dy - by) * Math.max(0, k - 0.22);
  const ex = bx + (a.dx - bx) * k, ey = by + (a.dy - by) * k;
  g.lineCap = 'round';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.1;
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
  g.strokeStyle = '#ffb2d6'; g.lineWidth = 0.05;
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
  g.lineCap = 'butt';
  if (p > 0.6) {
    const q = (p - 0.6) / 0.4;
    g.globalAlpha = 1 - q; g.strokeStyle = '#ffb2d6'; g.lineWidth = 0.07;
    g.beginPath(); g.arc(a.dx, a.dy, ARCHE.splash * (0.3 + q * 0.7), 0, TAU); g.stroke();
    g.globalAlpha = 1;
  }
}

/** Marque de destination : un losange pointillé qui pulse. */
function dessinerDestination(g: Ctx, a: ArcheEtat, t: number, calm: boolean): void {
  if (a.tx === undefined || a.ty === undefined) return;
  g.strokeStyle = tc('rgba(255,200,230,0.8)'); g.lineWidth = 0.07; g.setLineDash(TIRETS);
  const qx = a.tx + 0.5, qy = a.ty + 0.5, pr = calm ? 0.45 : 0.42 + Math.sin(t * 4) * 0.05;
  g.beginPath(); g.moveTo(qx, qy - pr); g.lineTo(qx + pr, qy); g.lineTo(qx, qy + pr); g.lineTo(qx - pr, qy); g.closePath(); g.stroke();
  g.setLineDash(SANS_TIRET);
}

/** Vrai si le rectangle de l'île (avec ses ailes) touche la vue. */
const visible = (x: number, y: number, h: number, x0: number, y0: number, x1: number, y1: number): boolean =>
  x >= x0 - 11 && x <= x1 + 11 && y - h >= y0 - 9 && y - h <= y1 + 9;

/** L'Arche en l'air, et son chantier au sol : au-dessus des unités, sous les tirs. */
export function dessinerArche(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, rg: ReglagesArche): void {
  if (state.organs.size > 0) {
    for (const o of state.organs.values()) {
      if (o.type !== 'arche' || o.building <= 0) continue;
      if (!visible(o.x + 0.5, o.y + 0.5, 0, x0, y0, x1, y1)) continue;
      dessinerChantier(g, o, time, zoom, rg);
    }
  }
  const a = state.arche;
  if (a === undefined) return;
  const H = hauteurArche(a.z) + flottementArche(time, rg.calm) * Math.min(1, a.z);
  const ancree = archeAncre(state) !== null;
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  // le cordon peut traverser la vue même si l'île n'y est pas
  const ax = a.x, ay = a.y - H + 2.4;
  const col = te(couleurAmi(rg.pal, 'arche', ORGANS.arche.color));
  if (!visible(a.x, a.y, H, x0, y0, x1, y1) && !(ancree && !(Math.max(ax, bx) < x0 - 2 || Math.min(ax, bx) > x1 + 2 || Math.max(ay, by) < y0 - 8 || Math.min(ay, by) > y1 + 8))) return;
  const env = Math.max(0, Math.min(1, a.z));
  g.save();
  if (ancree) dessinerZone(g, a, time, rg.calm);
  // ombre au sol : plus petite et plus claire à mesure qu'elle monte
  g.fillStyle = 'rgba(8,3,12,0.26)';
  g.beginPath(); g.ellipse(a.x + 0.35, a.y + 0.45, 3.3 * (1 - 0.18 * env), 1.0 * (1 - 0.18 * env), 0, 0, TAU); g.fill();
  if (ancree) dessinerDestination(g, a, time, rg.calm);
  if (ancree) dessinerCordon(g, x0, y0, x1, y1, ax, ay, bx, by, time, rg.calm, col);
  const cx = a.x, cy = a.y - H - 1.3;
  if (zoom < ZOOM_DETAIL) {
    // de loin : une masse, deux ailes en triangle
    g.fillStyle = tc('rgba(250,214,236,0.7)'); g.strokeStyle = OUTLINE; g.lineWidth = 0.1;
    const ang = angleAiles(time, a.z, rg.calm);
    for (let i = 0; i < 2; i++) {
      const sg = i === 0 ? -1 : 1;
      g.beginPath(); g.moveTo(cx + sg * 3, cy); g.lineTo(cx + sg * 7.2, cy - 1.3 - ang * 1.4); g.lineTo(cx + sg * 6, cy + 1.7); g.closePath(); g.fill(); g.stroke();
    }
    g.fillStyle = tc('#c25b88');
    g.beginPath(); g.ellipse(cx, cy + 0.9, 3.5, 1.5, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = col; g.beginPath(); g.arc(cx, cy - 0.1, 0.4, 0, TAU); g.fill();
  } else {
    const c = lutins(zoom * rg.dpr, col, rg.pal.mode);
    dessinerAiles(g, c, cx, cy, angleAiles(time, a.z, rg.calm), 1, 1);
    dessinerCorps(g, c, cx, cy, 1, 1);
    dessinerLueurs(g, cx, cy, time, rg.calm, col);
  }
  if (a.dt > 0) dessinerDard(g, a, a.x, a.y - H + 1.4);
  if (a.hp < a.maxHp - 0.5) {
    const w = 3.2, px = cx - w / 2, py = cy - 1.75;
    g.fillStyle = 'rgba(10,4,16,0.7)'; g.fillRect(px, py, w, 0.17);
    g.fillStyle = '#9be8ff'; g.fillRect(px, py, w * Math.max(0, a.hp / a.maxHp), 0.17);
  }
  g.restore();
}

/**
 * Portrait du Codex : l'Arche en vol (île, ailes, lueurs), sans ombre ni cordon. (cx, cy) : centre du cadre en pixels,
 * `u` : pixels par tuile. Envergure d'environ 16 tuiles.
 */
export function portraitArche(g: Ctx, cx: number, cy: number, u: number, t: number, calm: boolean, couleur: string, mode: ModeCouleurs, dpr: number): void {
  const col = te(couleur);
  const c = lutins(u * dpr, col, mode);
  g.save();
  g.translate(cx, cy - 0.9 * u);
  g.scale(u, u);
  dessinerAiles(g, c, 0, 0, angleAiles(t, 1, calm), 1, 1);
  dessinerCorps(g, c, 0, 0, 1, 1);
  dessinerLueurs(g, 0, 0, t, calm, col);
  g.restore();
}

/** Chantier au sol : l'île grossit à mesure qu'il avance, les ailes ne viennent qu'à la fin. */
function dessinerChantier(g: Ctx, o: Organ, t: number, zoom: number, rg: ReglagesArche): void {
  const def = ORGANS.arche;
  const prog = 1 - Math.max(0, Math.min(1, o.building / (def.buildTicks || 1)));
  const s = 0.16 + 0.84 * prog;
  const x = o.x + 0.5, y = o.y + 0.5;
  g.save();
  g.fillStyle = 'rgba(8,3,12,0.22)';
  g.beginPath(); g.ellipse(x + 0.3 * s, y + 0.3, 3.3 * s, 0.95 * s, 0, 0, TAU); g.fill();
  const col = te(couleurAmi(rg.pal, 'arche', def.color));
  if (zoom < ZOOM_DETAIL) {
    g.fillStyle = tc('#c25b88'); g.strokeStyle = OUTLINE; g.lineWidth = 0.08;
    g.beginPath(); g.ellipse(x, y - 0.6 * s, 3.5 * s, 1.5 * s, 0, 0, TAU); g.fill(); g.stroke();
  } else {
    const c = lutins(zoom * rg.dpr, col, rg.pal.mode);
    const cy = y + 0.4 - (IL_H - IL_CY) * s;
    if (prog > 0.8) dessinerAiles(g, c, x, cy, 0.9 - 0.6 * ((prog - 0.8) / 0.2), s, (prog - 0.8) / 0.2);
    dessinerCorps(g, c, x, cy, s, 0.55 + 0.45 * prog);
    if (prog > 0.5) dessinerLueurs(g, x, cy, t, rg.calm, col);
  }
  const w = 2.4, px = x - w / 2, py = y + 0.9;
  g.fillStyle = 'rgba(10,4,16,0.7)'; g.fillRect(px, py, w, 0.16);
  g.fillStyle = '#ffb2d6'; g.fillRect(px, py, w * prog, 0.16);
  g.restore();
}

/** Visée en cours : la tuile survolée (ou null) et ce que dirait le plan. */
export interface ViseArche { to: { x: number; y: number } | null; ok: boolean }

/** Trajectoire directe vers la tuile visée (vert si l'Arche peut y aller, rouge sinon), avec la zone d'ancrage d'arrivée. */
export function dessinerViseeArche(g: Ctx, state: GameState, v: ViseArche, time: number, calm: boolean): void {
  const a = state.arche;
  if (a === undefined || v.to === null) return;
  const t = calm ? 0 : time;
  const col = v.ok ? 'rgba(150,255,170,0.95)' : 'rgba(255,110,90,0.95)';
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = col; g.lineWidth = 0.1; g.setLineDash(TIRETS);
  if (!calm) g.lineDashOffset = -t * 0.8;
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(v.to.x + 0.5, v.to.y + 0.5); g.stroke();
  g.setLineDash(SANS_TIRET); g.lineDashOffset = 0;
  const q = v.to;
  g.lineWidth = 0.08;
  g.beginPath(); g.arc(q.x + 0.5, q.y + 0.5, ARCHE.rayon, 0, TAU); g.stroke();
  g.beginPath(); g.arc(q.x + 0.5, q.y + 0.5, 0.5 + (calm ? 0 : Math.sin(t * 5) * 0.04), 0, TAU); g.stroke();
  if (!v.ok) { g.beginPath(); g.moveTo(q.x + 0.2, q.y + 0.2); g.lineTo(q.x + 0.8, q.y + 0.8); g.moveTo(q.x + 0.8, q.y + 0.2); g.lineTo(q.x + 0.2, q.y + 0.8); g.stroke(); }
  g.restore();
}
