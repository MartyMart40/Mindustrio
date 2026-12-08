/**
 * Vessie-sentinelle (voir sim/vessie.ts) : un ballon de chair translucide gonflé de gaz chatoyant, qui respire, veiné de rose, avec
 * des filaments collants qui pendent et ondulent sous lui, une ombre qui suit au sol et un cordon vivant (où courent de petites
 * pulsations) jusqu'à la colonie. Quand elle crache, deux filaments se tendent jusqu'aux volants visés et les collent. Un anneau
 * pointillé et un balayage lent marquent sa portée de repérage, un chevron marque chaque humain repéré (le jeu n'a pas de brouillard).
 * La coque (fond puis veines et contour) est pré-rendue une fois en deux lutins, refaits seulement si la taille à l'écran, la couleur,
 * la teinte, le style ou le mode de couleurs changent : aucune allocation par image. Le gaz, les filaments et le cordon sont tracés en direct
 * (peu de traits). Couleurs de colonie (teinter), styles (Classique, Néon, Encre) et modes de couleurs (couleurAmi) respectés.
 * Qualité basse : gaz fixe et simple, ni balayage ni rognage, moins de filaments. Effets réduits (`calm`) : plus de respiration, de gaz, d'ondulation ni de balayage.
 * Rien ici ne touche la simulation.
 */
import { HUMANS, ORGANS, VESSIE } from '../content/content';
import { vessieEnVol } from '../sim/vessie';
import type { GameState, Organ, Vessie } from '../sim/types';
import { couleurAmi } from './couleurs';
import type { ModeCouleurs, PaletteCouleurs } from './couleurs';
import { OUTLINE } from './shapes';
import { teinter as tc, teinterRgba as ra, apparenceCourante, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** hauteur (tuiles) du centre du ballon au-dessus de son ombre, une fois envolée */
export const HAUTEUR_VESSIE = 2.1;
/** échelle du ballon (le collet est à 0,8 de son centre, avant échelle) */
const ECH = 1.5;
/** sous ce zoom (pixels par tuile) la vessie n'est qu'un ballon simple et un cordon */
const ZOOM_DETAIL = 11;
/** nombre de filaments qui pendent (qualité haute, basse) */
const FILS = 6;
const FILS_BAS = 3;
/** points de chaque filament */
const SEG_FIL = 7;

export interface ReglagesVessie {
  /** Effets réduits (ou prefers-reduced-motion) : rien ne bouge */
  calm: boolean;
  /** qualité basse : gaz fixe et simple, ni balayage ni rognage, moins de filaments */
  bas: boolean;
  pal: PaletteCouleurs;
  /** pixels réels par pixel CSS */
  dpr: number;
}

interface Coque { fond: HTMLCanvasElement; voile: HTMLCanvasElement; dq: number }
const coques = new Map<string, Coque>();

/** Hauteur (tuiles) au-dessus du sol pour un envol z (0 à 1) : montée douce. */
export function hauteurVessie(z: number): number {
  const k = Math.max(0, Math.min(1, z));
  return HAUTEUR_VESSIE * k * k * (3 - 2 * k);
}

/** Ballottement vertical (tuiles) : nul en Effets réduits. */
export function ballottementVessie(t: number, calm: boolean): number {
  return calm ? 0 : Math.sin(t * 1.1) * 0.07;
}

/** Respiration du ballon : facteurs d'échelle (largeur, hauteur), qui se compensent ; 1 et 1 en Effets réduits. */
export function respirationVessie(t: number, calm: boolean): { sx: number; sy: number } {
  if (calm) return { sx: 1, sy: 1 };
  const p = Math.sin(t * 1.7);
  return { sx: 1 + p * 0.04, sy: 1 - p * 0.03 };
}

/** Position d'un point du filament i (0 à SEG_FIL) relative au collet du ballon : il pend et ondule, plus au bout qu'à la base. */
export function pointFil(i: number, j: number, t: number, calm: boolean, nb: number): { x: number; y: number } {
  const ouv = nb <= 1 ? 0 : i / (nb - 1) - 0.5;
  const L = 1.0 + 0.3 * (i % 3);
  const f = j / SEG_FIL;
  const ph = calm ? 0 : t * 1.7 + i * 1.3 - j * 0.55;
  const ondul = Math.sin(ph) * 0.07 * f;
  return { x: ouv * 1.3 * (0.3 + f) + ondul + (calm ? 0 : Math.sin(t * 0.7 + i) * 0.03 * f), y: 0.04 + L * f };
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.ceil(w)); c.height = Math.max(2, Math.ceil(h));
  return c;
}

/** Contour de la vessie : une goutte renversée qui se pince en un collet en bas. Centre en (0, 0), demi-largeur 0,72, demi-hauteur 0,76. */
function forme(g: Ctx): void {
  g.beginPath();
  g.moveTo(0, -0.76);
  g.bezierCurveTo(0.46, -0.76, 0.76, -0.34, 0.7, 0.1);
  g.bezierCurveTo(0.66, 0.42, 0.2, 0.6, 0.07, 0.76);
  g.lineTo(-0.07, 0.76);
  g.bezierCurveTo(-0.2, 0.6, -0.66, 0.42, -0.7, 0.1);
  g.bezierCurveTo(-0.76, -0.34, -0.46, -0.76, 0, -0.76);
  g.closePath();
}

/** Lutin du fond : membrane translucide, dégradé de lumière et teinte de la colonie. Centre du lutin = centre du ballon. */
function dessinerFond(g: Ctx, dq: number, col: string): void {
  g.setTransform(dq, 0, 0, dq, 0.84 * dq, 0.86 * dq);
  g.lineJoin = 'round';
  const gr = g.createRadialGradient(-0.22, -0.28, 0.05, 0, 0.05, 0.9);
  gr.addColorStop(0, ra(236, 255, 250, 0.55));
  gr.addColorStop(0.55, ra(168, 240, 226, 0.3));
  gr.addColorStop(1, ra(255, 150, 205, 0.5));
  g.fillStyle = gr;
  forme(g); g.fill();
  g.fillStyle = col; g.globalAlpha = 0.18;
  forme(g); g.fill();
  g.globalAlpha = 1;
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/** Lutin du voile : veines roses ramifiées, reflet, contour et collet. Se pose par-dessus le gaz. */
function dessinerVoile(g: Ctx, dq: number): void {
  g.setTransform(dq, 0, 0, dq, 0.84 * dq, 0.86 * dq);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // veines : du collet vers le haut, chacune avec une courte branche
  g.strokeStyle = tc('rgba(194,69,127,0.62)');
  for (const k of [-3, -2, -1, 0, 1, 2, 3]) {
    const fin = 0.06 + (3 - Math.abs(k)) * 0.012;
    g.lineWidth = fin;
    g.beginPath(); g.moveTo(0, 0.68);
    g.quadraticCurveTo(k * 0.27, 0.12 - Math.abs(k) * 0.05, k * 0.19, -0.56 + Math.abs(k) * 0.07); g.stroke();
    if (k !== 0) {
      g.lineWidth = 0.028;
      g.beginPath(); g.moveTo(k * 0.23, -0.02);
      g.quadraticCurveTo(k * 0.42, -0.1, k * 0.5, -0.3 + Math.abs(k) * 0.06); g.stroke();
    }
  }
  // lueur interne du bord
  g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = 0.05;
  g.save(); g.scale(0.93, 0.93); forme(g); g.stroke(); g.restore();
  // reflets
  g.fillStyle = tc('#f6dcff'); g.globalAlpha = 0.5;
  g.beginPath(); g.ellipse(-0.27, -0.33, 0.17, 0.09, -0.65, 0, TAU); g.fill();
  g.globalAlpha = 0.9; g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(-0.36, -0.4, 0.035, 0, TAU); g.fill();
  g.globalAlpha = 0.28;
  g.beginPath(); g.ellipse(0.3, 0.3, 0.07, 0.15, -0.5, 0, TAU); g.fill();
  g.globalAlpha = 1;
  // contour de la membrane
  g.strokeStyle = OUTLINE; g.lineWidth = 0.055;
  forme(g); g.stroke();
  // collet : un petit nœud charnu d'où partent filaments et cordon
  g.fillStyle = tc('#c2457f'); g.strokeStyle = OUTLINE; g.lineWidth = 0.045;
  g.beginPath(); g.ellipse(0, 0.8, 0.12, 0.085, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = tc('#f4a7cd'); g.globalAlpha = 0.7;
  g.beginPath(); g.ellipse(-0.035, 0.78, 0.035, 0.02, -0.4, 0, TAU); g.fill();
  g.globalAlpha = 1;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineCap = 'butt';
}

/** Lutins de la coque pour d pixels réels par tuile (taille arrondie par paliers, pour ne pas refaire à chaque pas de zoom). */
function lutins(d: number, col: string, mode: ModeCouleurs): Coque {
  const dq = Math.max(8, Math.min(96, Math.round(d / 4) * 4));
  const key = dq + '|' + col + '|' + mode + '|' + apparenceCourante();
  let c = coques.get(key);
  if (c !== undefined) return c;
  if (coques.size > 8) coques.clear();
  const fond = canvas(1.68 * dq, 1.78 * dq), voile = canvas(1.68 * dq, 1.78 * dq);
  dessinerFond(fond.getContext('2d')!, dq, col);
  dessinerVoile(voile.getContext('2d')!, dq);
  c = { fond, voile, dq };
  coques.set(key, c);
  return c;
}

/** Couleur du gaz à la phase p : vert d'eau, bleu nuit clair, rose, qui se fondent en boucle. */
function couleurGaz(p: number): [number, number, number] {
  const pal: [number, number, number][] = [[60, 235, 190], [110, 165, 255], [235, 120, 255]];
  const k = ((p % 1) + 1) % 1 * 3, i = Math.floor(k), f = k - i;
  const a = pal[i % 3], b = pal[(i + 1) % 3];
  return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
}

/** Gaz chatoyant : quelques nappes qui tournent et changent de teinte, rognées par la membrane. Centre du ballon en (0, 0). */
function dessinerGaz(g: Ctx, t: number, calm: boolean): void {
  g.save();
  forme(g); g.clip();
  for (let i = 0; i < 4; i++) {
    const a = (calm ? 0 : t * (0.45 + i * 0.13)) + i * 1.57;
    const x = Math.cos(a) * (0.2 + 0.05 * i), y = -0.06 + Math.sin(a * 1.3) * 0.3;
    const r = 0.26 + 0.04 * i;
    const [cr, cg, cb] = couleurGaz((calm ? 0 : t * 0.08) + i * 0.27);
    g.fillStyle = ra(cr, cg, cb, 0.34);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = ra(cr, cg, cb, 0.42);
    g.beginPath(); g.arc(x, y, r * 0.55, 0, TAU); g.fill();
  }
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = ra(255, 255, 255, 0.22);
  g.beginPath(); g.arc(Math.cos(calm ? 0 : t * 0.9) * 0.15, -0.1 + Math.sin(calm ? 0 : t * 1.2) * 0.2, 0.12, 0, TAU); g.fill();
  g.restore();
}

/** Gaz en qualité basse : deux nappes fixes, sans rognage ni animation (assez petites pour rester dans la membrane). */
function dessinerGazSimple(g: Ctx): void {
  g.fillStyle = ra(60, 235, 190, 0.4);
  g.beginPath(); g.arc(-0.14, -0.12, 0.3, 0, TAU); g.fill();
  g.fillStyle = ra(150, 150, 255, 0.4);
  g.beginPath(); g.arc(0.16, 0.08, 0.27, 0, TAU); g.fill();
}

/** Ballon : fond, gaz, voile, avec la respiration. Centre en (x, y). */
function dessinerBallon(g: Ctx, c: Coque, x: number, y: number, t: number, calm: boolean, bas: boolean, serre: number): void {
  const k = 1 / c.dq, { sx, sy } = respirationVessie(t, calm);
  g.save();
  g.translate(x, y);
  g.scale(ECH * sx * (1 - 0.05 * serre), ECH * sy * (1 + 0.02 * serre));
  g.drawImage(c.fond, -0.84, -0.86, c.fond.width * k, c.fond.height * k);
  if (!bas) dessinerGaz(g, t, calm); else dessinerGazSimple(g);
  g.drawImage(c.voile, -0.84, -0.86, c.voile.width * k, c.voile.height * k);
  g.restore();
}

/** Un filament pendu du collet (cx, cy) : trait sombre puis trait clair, et une goutte collante au bout. */
function dessinerFil(g: Ctx, cx: number, cy: number, i: number, nb: number, t: number, calm: boolean): void {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.09;
  g.beginPath();
  for (let j = 0; j <= SEG_FIL; j++) { const p = pointFil(i, j, t, calm, nb); if (j === 0) g.moveTo(cx + p.x, cy + p.y); else g.lineTo(cx + p.x, cy + p.y); }
  g.stroke();
  g.strokeStyle = ra(205, 255, 238, 0.95); g.lineWidth = 0.045;
  g.beginPath();
  for (let j = 0; j <= SEG_FIL; j++) { const p = pointFil(i, j, t, calm, nb); if (j === 0) g.moveTo(cx + p.x, cy + p.y); else g.lineTo(cx + p.x, cy + p.y); }
  g.stroke();
  const e = pointFil(i, SEG_FIL, t, calm, nb);
  g.fillStyle = ra(170, 255, 230, 0.95); g.strokeStyle = OUTLINE; g.lineWidth = 0.025;
  g.beginPath(); g.arc(cx + e.x, cy + e.y, 0.07, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(cx + e.x - 0.02, cy + e.y - 0.02, 0.018, 0, TAU); g.fill();
  g.lineCap = 'butt';
}

/** Point de la courbe quadratique (a, c, b) au paramètre u. */
function bez(ax: number, ay: number, cx: number, cy: number, bx: number, by: number, u: number): { x: number; y: number } {
  const w = 1 - u;
  return { x: w * w * ax + 2 * w * u * cx + u * u * bx, y: w * w * ay + 2 * w * u * cy + u * u * by };
}

/** Cordon vivant : du point d'attache (ax, ay) au collet de la vessie en (bx, by), avec des pulsations qui montent vers elle. */
function dessinerCordon(g: Ctx, ax: number, ay: number, bx: number, by: number, t: number, calm: boolean): void {
  const mx = (ax + bx) / 2 + (calm ? 0 : Math.sin(t * 0.9) * 0.1), my = (ay + by) / 2 + 0.18 + Math.hypot(bx - ax, by - ay) * 0.02;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(8,3,12,0.26)'; g.lineWidth = 0.11;
  g.beginPath(); g.moveTo(ax + 0.08, ay + 0.1); g.quadraticCurveTo(mx + 0.08, my + 0.45, bx + 0.08, by + 0.5); g.stroke();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.1;
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
  g.strokeStyle = tc('#b5416f'); g.lineWidth = 0.058;
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
  g.strokeStyle = tc('rgba(255,170,205,0.7)'); g.lineWidth = 0.018;
  g.beginPath(); g.moveTo(ax - 0.012, ay - 0.012); g.quadraticCurveTo(mx - 0.012, my - 0.012, bx - 0.012, by - 0.012); g.stroke();
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.min(6, Math.round(d / 3)));
  g.fillStyle = ra(190, 255, 235, 0.9);
  for (let i = 0; i < n; i++) {
    const u = calm ? (i + 0.5) / n : ((t * 0.35 + i / n) % 1);
    const p = bez(ax, ay, mx, my, bx, by, u);
    g.beginPath(); g.arc(p.x, p.y, 0.045, 0, TAU); g.fill();
  }
  g.lineCap = 'butt';
}

/** Repérage : l'anneau pointillé de la portée, un balayage lent, et un chevron sur chaque humain repéré (un anneau de plus sur les volants). */
function dessinerVue(g: Ctx, state: GameState, v: Vessie, t: number, calm: boolean, bas: boolean): void {
  const R = VESSIE.sight;
  g.strokeStyle = tc('rgba(150,255,225,0.4)'); g.lineWidth = 0.07; g.setLineDash([0.5, 0.45]);
  if (!calm) g.lineDashOffset = -t * 0.5;
  g.beginPath(); g.arc(v.x, v.y, R, 0, TAU); g.stroke();
  g.setLineDash([]); g.lineDashOffset = 0;
  if (!calm && !bas) {
    const a = t * 0.55;
    g.fillStyle = ra(150, 255, 225, 0.07);
    g.beginPath(); g.moveTo(v.x, v.y); g.arc(v.x, v.y, R, a - 0.5, a); g.closePath(); g.fill();
    g.strokeStyle = ra(170, 255, 235, 0.45); g.lineWidth = 0.12;
    g.beginPath(); g.arc(v.x, v.y, R, a - 0.14, a); g.stroke();
  }
  const R2 = R * R;
  let n = 0;
  g.lineWidth = 0.05;
  for (const h of state.humans.values()) {
    if (h.hp <= 0) continue;
    const dx = h.x - v.x, dy = h.y - v.y;
    if (dx * dx + dy * dy > R2) continue;
    if (++n > 60) break;
    const fly = HUMANS[h.type].flying;
    const yy = h.y - (fly ? 0.7 : 0.25);
    g.strokeStyle = 'rgba(150,255,225,0.9)';
    g.beginPath(); g.moveTo(h.x - 0.16, yy - 0.2); g.lineTo(h.x, yy - 0.02); g.lineTo(h.x + 0.16, yy - 0.2); g.stroke();
    if (fly) { g.strokeStyle = 'rgba(255,150,180,0.9)'; g.beginPath(); g.arc(h.x, yy - 0.05, 0.3, 0, TAU); g.stroke(); }
  }
}

/** Filaments tendus vers les volants collés : ils s'allongent d'abord, puis restent collés à la cible, et pâlissent à la fin. */
function dessinerSalve(g: Ctx, state: GameState, v: Vessie, cx: number, cy: number, t: number, calm: boolean): void {
  const p = 1 - v.dt / VESSIE.filTics;
  const k = Math.min(1, p / 0.35), fade = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
  g.lineCap = 'round';
  for (let i = 0; i < v.tg.length; i++) {
    const h = state.humans.get(v.tg[i]);
    if (h === undefined) continue;
    const ex = h.x, ey = h.y - 0.6;
    const px = cx + (ex - cx) * k, py = cy + (ey - cy) * k;
    const mx = (cx + px) / 2 + (calm ? 0 : Math.sin(t * 9 + i * 2) * 0.12 * (1 - k)), my = (cy + py) / 2 + 0.35 * (1 - k * 0.6);
    g.globalAlpha = fade;
    g.strokeStyle = OUTLINE; g.lineWidth = 0.09;
    g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(mx, my, px, py); g.stroke();
    g.strokeStyle = ra(190, 255, 235, 0.95); g.lineWidth = 0.055;
    g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(mx, my, px, py); g.stroke();
    // gouttes collantes le long du brin
    g.fillStyle = ra(170, 255, 230, 0.95);
    for (let b = 1; b <= 3; b++) { const q = bez(cx, cy, mx, my, px, py, b / 4); g.beginPath(); g.arc(q.x, q.y, 0.05, 0, TAU); g.fill(); }
    if (k >= 1) {
      // toile collante sur la cible : trois brins en étoile et un anneau
      g.strokeStyle = ra(210, 255, 240, 0.9); g.lineWidth = 0.03;
      for (let a = 0; a < 3; a++) {
        const an = a * (TAU / 3) + 0.4;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(an) * 0.34, py + Math.sin(an) * 0.34); g.stroke();
      }
      g.beginPath(); g.arc(px, py, 0.2, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
  }
  g.lineCap = 'butt';
}

/** Les vessies visibles : au-dessus des unités, sous les tirs. */
export function dessinerVessies(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, rg: ReglagesVessie): void {
  for (const o of state.organs.values()) {
    const v = o.vessie;
    if (v === undefined || o.type !== 'vessie') continue;
    const vue = (px: number, py: number): boolean => px >= x0 - 3 && px <= x1 + 3 && py >= y0 - 5 && py <= y1 + 3;
    if (!vue(v.x, v.y) && !vue(o.x, o.y) && !vue(v.ax, v.ay)) continue;
    dessinerUne(g, state, o, v, time + o.id, zoom, rg);
  }
}

function dessinerUne(g: Ctx, state: GameState, o: Organ, v: Vessie, t: number, zoom: number, rg: ReglagesVessie): void {
  const col = te(couleurAmi(rg.pal, 'vessie', ORGANS.vessie.color));
  const H = hauteurVessie(v.z) + ballottementVessie(t, rg.calm) * Math.min(1, v.z);
  const bx = v.x, by = v.y - H - 0.95;
  const env = Math.max(0, Math.min(1, v.z));
  const enVol = vessieEnVol(o) !== null;
  g.save();
  // ombre au sol : plus petite et plus claire à mesure qu'elle monte
  g.fillStyle = 'rgba(8,3,12,0.22)';
  g.beginPath(); g.ellipse(v.x + 0.15, v.y + 0.1, 0.56 * (1 - 0.3 * env), 0.2 * (1 - 0.3 * env), 0, 0, TAU); g.fill();
  if (enVol && v.tx !== undefined && v.ty !== undefined) {
    // destination : un petit losange pointillé
    g.strokeStyle = tc('rgba(150,255,225,0.7)'); g.lineWidth = 0.05; g.setLineDash([0.12, 0.1]);
    const qx = v.tx + 0.5, qy = v.ty + 0.5, pr = rg.calm ? 0.3 : 0.28 + Math.sin(t * 4) * 0.04;
    g.beginPath(); g.moveTo(qx, qy - pr); g.lineTo(qx + pr, qy); g.lineTo(qx, qy + pr); g.lineTo(qx - pr, qy); g.closePath(); g.stroke();
    g.setLineDash([]);
  }
  if (enVol && zoom >= ZOOM_DETAIL * 0.7) dessinerVue(g, state, v, t, rg.calm, rg.bas);
  const cx = bx, cy = by + 0.8 * ECH;
  // cordon vivant, de l'élément relié le plus proche à la vessie (de la souche tant qu'elle monte)
  dessinerCordon(g, enVol ? v.ax : o.x + 0.5, enVol ? v.ay : o.y + 0.5, cx, cy, t, rg.calm);
  if (zoom < ZOOM_DETAIL) {
    g.fillStyle = tc('rgba(190,255,235,0.7)'); g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
    g.beginPath(); g.ellipse(bx, by, 0.75, 0.9, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = col;
    g.beginPath(); g.arc(bx, by + 0.1, 0.22, 0, TAU); g.fill();
  } else {
    const c = lutins(zoom * rg.dpr, col, rg.pal.mode);
    const nb = rg.bas ? FILS_BAS : FILS;
    for (let i = 0; i < nb; i++) dessinerFil(g, cx, cy, i, nb, t, rg.calm);
    dessinerBallon(g, c, bx, by, t, rg.calm, rg.bas, v.dt > 0 ? Math.min(1, v.dt / 6) : 0);
    if (v.dt > 0 && v.tg.length > 0) dessinerSalve(g, state, v, cx, cy, t, rg.calm);
  }
  if (v.hp < VESSIE.hp * state.evo.mods.organHp - 0.5) {
    const w = 1.0, px = bx - w / 2, py = by - 1.2;
    g.fillStyle = 'rgba(10,4,16,0.7)'; g.fillRect(px, py, w, 0.11);
    g.fillStyle = '#9be8ff'; g.fillRect(px, py, w * Math.max(0, v.hp / (VESSIE.hp * state.evo.mods.organHp)), 0.11);
  }
  g.restore();
}

/** Portrait du Codex : la vessie en vol, filaments pendus, sans ombre ni cordon. `u` : pixels par tuile ; le centre (cx, cy) est celui du dessin. */
export function portraitVessie(g: Ctx, cx: number, cy: number, u: number, t: number, calm: boolean, couleur: string, mode: ModeCouleurs, dpr: number): void {
  const col = te(couleur);
  const c = lutins(u * dpr, col, mode);
  g.save();
  g.translate(cx, cy - 0.7 * u);
  g.scale(u, u);
  const nb = FILS;
  for (let i = 0; i < nb; i++) dessinerFil(g, 0, 0.8 * ECH, i, nb, t, calm);
  dessinerBallon(g, c, 0, 0, t, calm, false, 0);
  g.restore();
}
