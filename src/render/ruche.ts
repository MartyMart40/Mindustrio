/**
 * Ruche flottante (voir sim/ruche.ts) : une ruche organique suspendue sous un ballon de chair translucide qui pulse, deux ailes
 * membraneuses qui battent, des abeilles-bibittes qui tournent autour, une ombre qui suit au sol et un fil de soie jusqu'à la colonie.
 * Les pièces lourdes (ballon, ruche et cordes, ailes en quatre positions) sont pré-rendues une fois en lutins, refaits seulement si la
 * taille à l'écran, la couleur, la teinte ou le mode de couleurs changent : aucune allocation par image. Les humains repérés à moins
 * de RUCHE.sight tuiles sont marqués (le jeu n'a pas de brouillard). Couleurs de colonie (teinter) et modes de couleurs (couleurAmi).
 * Effets réduits (`calm`) : ballon, ailes, abeilles et ballottement figés. Rien ici ne touche la simulation.
 */
import { HUMANS, ORGANS, RUCHE } from '../content/content';
import { rucheEnVol } from '../sim/ruche';
import type { GameState, Organ, Ruche } from '../sim/types';
import { couleurAmi } from './couleurs';
import type { ModeCouleurs, PaletteCouleurs } from './couleurs';
import { OUTLINE } from './shapes';
import { teinter as tc, apparenceCourante, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** hauteur (tuiles) de la ruche au-dessus de son ombre, une fois envolée */
export const HAUTEUR = 1.75;
/** sous ce zoom (pixels par tuile) la ruche n'est qu'un ballon et un point doré */
const ZOOM_DETAIL = 11;
const BEES = 5;
const FRAMES_AILES = 4;
/** angles (radians) d'une aile aux quatre positions du battement */
const ANGLES_AILE = [-0.12, 0.35, 0.8, 0.35];

export interface ReglagesRuche {
  /** Effets réduits (ou prefers-reduced-motion) : rien ne bouge */
  calm: boolean;
  pal: PaletteCouleurs;
  /** pixels réels par pixel CSS */
  dpr: number;
}

interface Corps { balloon: HTMLCanvasElement; ruche: HTMLCanvasElement; ailes: HTMLCanvasElement; dq: number }
const corps = new Map<string, Corps>();

/** Hauteur (tuiles) au-dessus du sol pour un envol z (0 à 1) : montée douce. */
export function hauteurEnvol(z: number): number {
  const k = Math.max(0, Math.min(1, z));
  return HAUTEUR * k * k * (3 - 2 * k);
}

/** Ballottement vertical (tuiles) : nul en Effets réduits. */
export function ballottement(t: number, calm: boolean): number {
  return calm ? 0 : Math.sin(t * 1.3) * 0.06;
}

/** Position (tuiles, relative au centre de la ruche) de l'abeille i au temps t : orbite penchée. */
export function positionAbeille(i: number, t: number, calm: boolean): { x: number; y: number; devant: boolean } {
  const a = (calm ? 0 : t * (1.1 + (i % 3) * 0.25)) + (i * TAU) / BEES;
  return { x: Math.cos(a) * (1.05 + (i % 2) * 0.22), y: -0.35 + Math.sin(a) * 0.42 + (i % 3) * 0.12, devant: Math.sin(a) > 0 };
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.ceil(w)); c.height = Math.max(2, Math.ceil(h));
  return c;
}

/** Ballon de chair : dôme translucide veiné, bord sombre, reflet. Centre au milieu du lutin (1,4 x 1,24 tuile). */
function dessinerBallon(g: Ctx, dq: number, col: string): void {
  g.setTransform(dq, 0, 0, dq, 0.7 * dq, 0.62 * dq);
  g.lineJoin = 'round';
  g.fillStyle = tc('rgba(255,170,215,0.5)');
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
  g.beginPath(); g.ellipse(0, 0, 0.62, 0.52, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = col; g.globalAlpha = 0.22;
  g.beginPath(); g.ellipse(0, 0.06, 0.5, 0.4, 0, 0, TAU); g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = tc('rgba(194,69,127,0.6)'); g.lineWidth = 0.035;
  for (const k of [-0.62, -0.3, 0, 0.3, 0.62]) {
    g.beginPath(); g.moveTo(0, -0.5);
    g.quadraticCurveTo(k * 0.95, 0, k * 0.28, 0.5); g.stroke();
  }
  g.fillStyle = tc('#f6dcff'); g.globalAlpha = 0.5;
  g.beginPath(); g.ellipse(-0.22, -0.2, 0.17, 0.1, -0.6, 0, TAU); g.fill();
  g.globalAlpha = 0.85; g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(-0.3, -0.25, 0.035, 0, TAU); g.fill();
  g.globalAlpha = 1;
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/** Ruche pendue : cordes depuis le haut, nid doré à bandes et alvéoles, entrée sombre, dard. Point d'attache en haut au centre. */
function dessinerRuche(g: Ctx, dq: number, col: string): void {
  g.setTransform(dq, 0, 0, dq, 0.5 * dq, 0.7 * dq);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
  for (const [a, b] of [[-0.3, -0.14], [-0.1, -0.05], [0.1, 0.05], [0.3, 0.14]]) {
    g.beginPath(); g.moveTo(a, -0.7); g.lineTo(b, 0.05); g.stroke();
  }
  g.strokeStyle = 'rgba(245,238,255,0.8)'; g.lineWidth = 0.022;
  for (const [a, b] of [[-0.3, -0.14], [-0.1, -0.05], [0.1, 0.05], [0.3, 0.14]]) {
    g.beginPath(); g.moveTo(a, -0.7); g.lineTo(b, 0.05); g.stroke();
  }
  // dard, sous le nid
  g.fillStyle = '#3a2316'; g.strokeStyle = OUTLINE; g.lineWidth = 0.04;
  g.beginPath(); g.moveTo(-0.07, 0.68); g.lineTo(0.07, 0.68); g.lineTo(0, 0.82); g.closePath(); g.fill(); g.stroke();
  // nid : goutte dorée
  g.fillStyle = col; g.strokeStyle = OUTLINE; g.lineWidth = 0.055;
  g.beginPath(); g.ellipse(0, 0.36, 0.34, 0.37, 0, 0, TAU); g.fill(); g.stroke();
  // bandes ombrées
  g.strokeStyle = 'rgba(60,28,10,0.55)'; g.lineWidth = 0.035;
  for (const y of [0.18, 0.34, 0.5]) {
    const w = Math.sqrt(Math.max(0, 1 - ((y - 0.36) / 0.37) ** 2)) * 0.34;
    g.beginPath(); g.moveTo(-w, y); g.quadraticCurveTo(0, y + 0.07, w, y); g.stroke();
  }
  // alvéoles qui luisent
  g.fillStyle = tc('#fff0b0'); g.globalAlpha = 0.55;
  for (const [x, y] of [[-0.12, 0.26], [0.1, 0.24], [-0.02, 0.42]]) {
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * TAU) / 6; const px = x + Math.cos(a) * 0.05, py = y + Math.sin(a) * 0.05; if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
  // entrée sombre
  g.fillStyle = '#1b0d0a';
  g.beginPath(); g.ellipse(0, 0.58, 0.1, 0.07, 0, 0, TAU); g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineCap = 'butt';
}

/** Les deux ailes membraneuses, pour une position du battement (cellule de 2,1 x 1 tuile, racine à 0,25 du centre). */
function dessinerAiles(g: Ctx, dq: number, f: number): void {
  const cw = 2.1 * dq;
  g.setTransform(dq, 0, 0, dq, f * cw + 1.05 * dq, 0.75 * dq);
  const ang = ANGLES_AILE[f];
  g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s * 0.25, 0);
    g.scale(s, 1);
    g.rotate(-ang);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(0.2, -0.2, 0.62, -0.2, 0.74, 0.0);
    g.bezierCurveTo(0.6, 0.16, 0.2, 0.12, 0, 0);
    g.closePath();
    g.fillStyle = 'rgba(214,240,255,0.5)'; g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = 0.035; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.02;
    g.beginPath(); g.moveTo(0.02, 0); g.quadraticCurveTo(0.35, -0.08, 0.68, 0); g.stroke();
    g.restore();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/** Lutins de la ruche pour d pixels réels par tuile (taille arrondie par paliers, pour ne pas refaire à chaque pas de zoom). */
function lutins(d: number, col: string, mode: ModeCouleurs): Corps {
  const dq = Math.max(8, Math.min(96, Math.round(d / 4) * 4));
  const key = dq + '|' + col + '|' + mode + '|' + apparenceCourante();
  let c = corps.get(key);
  if (c !== undefined) return c;
  if (corps.size > 8) corps.clear();
  const balloon = canvas(1.4 * dq, 1.24 * dq), ruche = canvas(1.0 * dq, 1.55 * dq), ailes = canvas(2.1 * dq * FRAMES_AILES, 1.0 * dq);
  dessinerBallon(balloon.getContext('2d')!, dq, col);
  dessinerRuche(ruche.getContext('2d')!, dq, col);
  const ga = ailes.getContext('2d')!;
  for (let f = 0; f < FRAMES_AILES; f++) dessinerAiles(ga, dq, f);
  c = { balloon, ruche, ailes, dq };
  corps.set(key, c);
  return c;
}

/** Dessine une ruche dont le point d'attache de la ruche (sous le ballon) est en (x, y) ; `e` : envol 0..1, `p` : pulsation -1..1. */
function dessinerCorps(g: Ctx, c: Corps, x: number, y: number, t: number, calm: boolean, alpha: number): void {
  const k = 1 / c.dq;
  g.globalAlpha = alpha;
  // ailes : quatre positions du battement, rapide
  const f = calm ? 1 : Math.floor(t * 22) % FRAMES_AILES;
  g.drawImage(c.ailes, f * 2.1 * c.dq, 0, 2.1 * c.dq, 1.0 * c.dq, x - 1.05, y + 0.12 - 0.75, 2.1, 1.0);
  g.drawImage(c.ruche, 0, 0, c.ruche.width, c.ruche.height, x - 0.5, y - 0.7, c.ruche.width * k, c.ruche.height * k);
  // ballon : il pulse, large puis haut
  const pul = calm ? 0 : Math.sin(t * 2.2);
  const w = 1.4 * (1 + pul * 0.035), h = 1.24 * (1 - pul * 0.03);
  g.drawImage(c.balloon, x - w / 2, y - 1.05 - h / 2, w, h);
  g.globalAlpha = 1;
}

/** Fil de soie : du point d'attache (ax, ay) à la ruche en (bx, by), qui s'affaisse sous son poids. */
function dessinerFil(g: Ctx, ax: number, ay: number, bx: number, by: number, t: number, calm: boolean): void {
  const mx = (ax + bx) / 2 + (calm ? 0 : Math.sin(t * 1.1) * 0.12), my = (ay + by) / 2 + 0.3 + Math.hypot(bx - ax, by - ay) * 0.025;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(8,3,12,0.28)'; g.lineWidth = 0.1;
  g.beginPath(); g.moveTo(ax + 0.08, ay + 0.1); g.quadraticCurveTo(mx + 0.08, my + 0.5, bx + 0.08, by + 0.5); g.stroke();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.075;
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
  g.strokeStyle = 'rgba(246,238,255,0.9)'; g.lineWidth = 0.035;
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
  g.lineCap = 'butt';
}

/** Abeille : corps doré rayé, deux ailes de verre qui battent. */
function dessinerAbeille(g: Ctx, x: number, y: number, t: number, calm: boolean, i: number): void {
  const bat = calm ? 0.5 : Math.abs(Math.sin(t * 40 + i * 2));
  g.fillStyle = 'rgba(235,248,255,0.75)';
  g.beginPath(); g.ellipse(x - 0.02, y - 0.065, 0.05, 0.015 + bat * 0.055, -0.5, 0, TAU); g.fill();
  g.fillStyle = te('#f2c14e'); g.strokeStyle = OUTLINE; g.lineWidth = 0.02;
  g.beginPath(); g.ellipse(x, y, 0.09, 0.058, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#2a170c';
  g.fillRect(x - 0.015, y - 0.05, 0.026, 0.1);
}

/** Marques de détection : un anneau à peine visible de la portée de vue, et un repère doré sur chaque humain repéré. */
function dessinerVue(g: Ctx, state: GameState, r: Ruche, t: number, calm: boolean): void {
  const R = RUCHE.sight;
  g.strokeStyle = tc('rgba(255,224,130,0.32)'); g.lineWidth = 0.07; g.setLineDash([0.5, 0.45]);
  if (!calm) g.lineDashOffset = -t * 0.5;
  g.beginPath(); g.arc(r.x, r.y, R, 0, TAU); g.stroke();
  g.setLineDash([]); g.lineDashOffset = 0;
  const R2 = R * R;
  let n = 0;
  g.strokeStyle = 'rgba(255,224,130,0.85)'; g.lineWidth = 0.05;
  for (const h of state.humans.values()) {
    if (h.hp <= 0) continue;
    const dx = h.x - r.x, dy = h.y - r.y;
    if (dx * dx + dy * dy > R2) continue;
    if (++n > 60) break;
    const fly = HUMANS[h.type].flying;
    const yy = h.y - (fly ? 0.7 : 0.25);
    g.beginPath(); g.moveTo(h.x - 0.16, yy - 0.2); g.lineTo(h.x, yy - 0.02); g.lineTo(h.x + 0.16, yy - 0.2); g.stroke();
  }
}

/** Dard en chute : un trait fin de la ruche à l'impact, puis un anneau de choc. */
function dessinerDard(g: Ctx, r: Ruche, bx: number, by: number): void {
  const p = 1 - r.dt / RUCHE.dardTics;
  const k = Math.min(1, p / 0.6);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.07;
  const sx = bx + (r.dx - bx) * Math.max(0, k - 0.22), sy = by + (r.dy - by) * Math.max(0, k - 0.22);
  const ex = bx + (r.dx - bx) * k, ey = by + (r.dy - by) * k;
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
  g.strokeStyle = '#ffd86a'; g.lineWidth = 0.035;
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
  if (p > 0.6) {
    const q = (p - 0.6) / 0.4;
    g.globalAlpha = 1 - q; g.strokeStyle = '#ffd86a'; g.lineWidth = 0.06;
    g.beginPath(); g.arc(r.dx, r.dy, RUCHE.splash * (0.3 + q * 0.7), 0, TAU); g.stroke();
    g.globalAlpha = 1;
  }
}

/** Les ruches visibles : au-dessus des unités, sous les tirs. */
export function dessinerRuches(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, rg: ReglagesRuche): void {
  for (const o of state.organs.values()) {
    const r = o.ruche;
    if (r === undefined || o.type !== 'ruchevol') continue;
    const vue = (px: number, py: number): boolean => px >= x0 - 3 && px <= x1 + 3 && py >= y0 - 5 && py <= y1 + 3;
    if (!vue(r.x, r.y) && !vue(o.x, o.y) && !vue(r.ax, r.ay)) continue;
    dessinerUne(g, state, o, r, time + o.id, zoom, rg);
  }
}

function dessinerUne(g: Ctx, state: GameState, o: Organ, r: Ruche, t: number, zoom: number, rg: ReglagesRuche): void {
  const col = te(couleurAmi(rg.pal, 'ruchevol', ORGANS.ruchevol.color));
  const H = hauteurEnvol(r.z) + ballottement(t, rg.calm) * Math.min(1, r.z);
  const bx = r.x, by = r.y - H;
  const env = Math.max(0, Math.min(1, r.z));
  const enVol = rucheEnVol(o) !== null;
  g.save();
  // ombre au sol : plus petite et plus claire à mesure qu'elle monte
  g.fillStyle = 'rgba(8,3,12,0.24)';
  g.beginPath(); g.ellipse(r.x + 0.15, r.y + 0.1, 0.6 * (1 - 0.3 * env), 0.21 * (1 - 0.3 * env), 0, 0, TAU); g.fill();
  if (enVol && r.tx !== undefined && r.ty !== undefined) {
    // destination : un petit losange pointillé
    g.strokeStyle = tc('rgba(255,224,130,0.7)'); g.lineWidth = 0.05; g.setLineDash([0.12, 0.1]);
    const qx = r.tx + 0.5, qy = r.ty + 0.5, pr = rg.calm ? 0.3 : 0.28 + Math.sin(t * 4) * 0.04;
    g.beginPath(); g.moveTo(qx, qy - pr); g.lineTo(qx + pr, qy); g.lineTo(qx, qy + pr); g.lineTo(qx - pr, qy); g.closePath(); g.stroke();
    g.setLineDash([]);
  }
  if (enVol && zoom >= ZOOM_DETAIL * 0.7) dessinerVue(g, state, r, t, rg.calm);
  // fil de soie, de l'élément relié le plus proche à la ruche (de la souche tant qu'elle monte)
  dessinerFil(g, enVol ? r.ax : o.x + 0.5, enVol ? r.ay : o.y + 0.5, bx, by + 0.8, t, rg.calm);
  const detail = zoom >= ZOOM_DETAIL;
  if (!detail) {
    g.fillStyle = tc('rgba(255,190,225,0.7)'); g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
    g.beginPath(); g.arc(bx, by - 1.0, 0.5, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = col;
    g.beginPath(); g.arc(bx, by + 0.3, 0.34, 0, TAU); g.fill(); g.stroke();
  } else {
    const c = lutins(zoom * rg.dpr, col, rg.pal.mode);
    // abeilles derrière puis devant : orbite penchée autour de la ruche
    for (let i = 0; i < BEES; i++) { const a = positionAbeille(i, t, rg.calm); if (!a.devant) dessinerAbeille(g, bx + a.x, by + 0.1 + a.y, t, rg.calm, i); }
    dessinerCorps(g, c, bx, by, t, rg.calm, 1);
    for (let i = 0; i < BEES; i++) { const a = positionAbeille(i, t, rg.calm); if (a.devant) dessinerAbeille(g, bx + a.x, by + 0.1 + a.y, t, rg.calm, i); }
  }
  if (r.dt > 0) dessinerDard(g, r, bx, by + 0.75);
  if (r.hp < RUCHE.hp * state.evo.mods.organHp - 0.5) {
    const w = 1.0, px = bx - w / 2, py = by - 1.95;
    g.fillStyle = 'rgba(10,4,16,0.7)'; g.fillRect(px, py, w, 0.11);
    g.fillStyle = '#9be8ff'; g.fillRect(px, py, w * Math.max(0, r.hp / (RUCHE.hp * state.evo.mods.organHp)), 0.11);
  }
  g.restore();
}

/** Visée en cours : la ruche de l'organe `id`, la tuile survolée (ou null) et ce que dirait le plan. */
export interface ViseRuche { id: number; to: { x: number; y: number } | null; ok: boolean }

/** Trajectoire directe vers la tuile visée (vert si elle peut y aller, rouge sinon) ; la portée se lit dans le refus. */
export function dessinerViseeRuche(g: Ctx, state: GameState, v: ViseRuche, time: number, calm: boolean): void {
  const o = state.organs.get(v.id);
  const r = o?.ruche ?? o?.vessie;
  if (o === undefined || r === undefined || v.to === null) return;
  const t = calm ? 0 : time;
  const col = v.ok ? 'rgba(150,255,170,0.95)' : 'rgba(255,110,90,0.95)';
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = col; g.lineWidth = 0.08; g.setLineDash([0.22, 0.16]);
  if (!calm) g.lineDashOffset = -t * 0.8;
  g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(v.to.x + 0.5, v.to.y + 0.5); g.stroke();
  g.setLineDash([]); g.lineDashOffset = 0;
  const q = v.to, pr = 0.42 + (calm ? 0 : Math.sin(t * 5) * 0.03);
  g.lineWidth = 0.07;
  g.beginPath(); g.arc(q.x + 0.5, q.y + 0.5, pr, 0, TAU); g.stroke();
  if (!v.ok) { g.beginPath(); g.moveTo(q.x + 0.25, q.y + 0.25); g.lineTo(q.x + 0.75, q.y + 0.75); g.moveTo(q.x + 0.75, q.y + 0.25); g.lineTo(q.x + 0.25, q.y + 0.75); g.stroke(); }
  g.restore();
}
