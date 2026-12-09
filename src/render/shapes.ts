/**
 * Formes dessinées par code : organes, nœuds, unités.
 * Toutes prennent un centre (x, y) et une unité u (taille d'une tuile),
 * ce qui permet de les réutiliser pour les icônes de l'interface.
 */
import { NodeKind } from '../sim/types';
import type { AnimalId, CreatureId, HumanId, OrganId } from '../sim/types';
import { teinter as tc, teinterRgba as ra, teinterEtre as te } from './teintes';
import { drawSerpent } from './serpentDessin';
import { dessinerIconeKraken } from './krakenDessin';
import { drawTempete } from './tempeteDessin';
import { drawNueeMere } from './nueeMereDessin';
import type { EtatNuee } from './nueeMereDessin';
import { drawMeduseCeleste } from './meduseCeleste';
import type { EtatCeleste } from './meduseCeleste';
import { drawNoctule, RAYON_NOCTULE } from './noctuleDessin';
import { dessinerFanal } from './fanalDessin';
import { BALISE } from './brouillage';
import type { EtatNoctule } from './noctuleDessin';
import type { EtatTempete } from './tempeteDessin';
import type { EtatSerpent } from './serpentDessin';
import { dessinerZeppelin } from './zeppelinDessin';
import { dessinerRouleau } from './rouleauDessin';
import { dessinerMoissonneuse } from './moissonneuseDessin';
import { dessinerPhare } from './phareDessin';
import { dessinerPompe } from './pompeDessin';
import { dessinerRegie } from './regieDessin';
import { dessinerPortique } from './portiqueDessin';
import { dessinerExcavatrice } from './excavatriceDessin';
import { dessinerGyrodyne } from './gyrodyneDessin';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const OUTLINE = '#170a18';

function disc(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
}
function poly(g: Ctx, x: number, y: number, pts: number[], u: number, rot = 0): void {
  const c = Math.cos(rot), s = Math.sin(rot);
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i] * u, py = pts[i + 1] * u;
    const X = x + px * c - py * s, Y = y + px * s + py * c;
    if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
  }
  g.closePath();
}

/** teintes déjà calculées : shade est appelé des centaines de fois par image avec les mêmes couleurs */
const shadeMemo = new Map<string, string>();

/** éclaircit ou assombrit une couleur #rrggbb (résultat mémorisé, k arrondi au millième) */
export function shade(hex: string, k: number): string {
  const key = hex + (Math.round(k * 1000));
  let v = shadeMemo.get(key);
  if (v === undefined) {
    if (shadeMemo.size > 600) shadeMemo.clear();
    v = shadeRaw(hex, Math.round(k * 1000) / 1000);
    shadeMemo.set(key, v);
  }
  return v;
}

function shadeRaw(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, gr = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; gr += (255 - gr) * k; b += (255 - b) * k; }
  else { r *= 1 + k; gr *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${gr | 0},${b | 0})`;
}

// ------------------------------------------------------------------ organes
/** Organes qui ont une forme dédiée dans drawOrgan : les autres reçoivent la pastille de repli. */
export const ORGAN_SHAPES = new Set<string>(['mycelium', 'nid', 'nodule', 'epine', 'digesteur', 'paroi', 'couveuse', 'cracheur', 'aiguillon', 'glande', 'matrice', 'vortex', 'poche', 'spawner', 'bombarde', 'ruche', 'perchoir', 'fanal', 'terrier', 'cocon_royal', 'aerodrome', 'meduse', 'ouvrieres', 'pont', 'ruchevol', 'vessie', 'arbremonde', 'arche', 'abysse', 'lanceciel']);

/** Nid : creux sombre et grappe d'oeufs (`fige` : oeufs sans respiration, pour le lutin figé). */
function nidCorps(g: Ctx, x: number, y: number, u: number, t: number, col: string, fige: boolean): void {
  g.fillStyle = '#2a1a12';
  disc(g, x, y, 0.45 * u); g.fill(); g.stroke();
  for (const [ex, ey, er] of [[-0.14, -0.1, 0.15], [0.13, -0.13, 0.14], [0, 0.1, 0.17], [-0.2, 0.14, 0.11], [0.21, 0.1, 0.12]] as const) {
    const p = fige ? 1 : 1 + Math.sin(t * 2.2 + ex * 20) * 0.05;
    g.fillStyle = col;
    g.beginPath(); g.ellipse(x + ex * u, y + ey * u, er * u * p, er * u * 0.82 * p, ex * 3, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = shade(col, 0.6);
    disc(g, x + (ex - 0.04) * u, y + (ey - 0.04) * u, er * 0.28 * u); g.fill();
  }
}

/** Nid : les trois larves qui tournent autour. */
function nidLarves(g: Ctx, x: number, y: number, u: number, t: number): void {
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = t * (0.9 + i * 0.25) + i * 2.1, r = (0.36 + Math.sin(t * 1.7 + i) * 0.06) * u;
    const lx = x + Math.cos(a) * r, ly = y + Math.sin(a) * r;
    const tx = -Math.sin(a), ty = Math.cos(a), w = Math.sin(t * 9 + i * 2) * 0.03 * u;
    g.strokeStyle = OUTLINE; g.lineWidth = 0.1 * u;
    g.beginPath(); g.moveTo(lx - tx * 0.07 * u, ly - ty * 0.07 * u); g.quadraticCurveTo(lx + Math.cos(a) * w, ly + Math.sin(a) * w, lx + tx * 0.07 * u, ly + ty * 0.07 * u); g.stroke();
    g.strokeStyle = '#fff3c4'; g.lineWidth = 0.055 * u;
    g.stroke();
  }
  g.lineCap = 'butt';
}

/** Cracheur : disque sombre et anneau de la couleur de l'organe (rien n'y bouge). */
function cracheurCorps(g: Ctx, x: number, y: number, u: number, col: string): void {
  g.fillStyle = '#28340f';
  disc(g, x, y, 0.44 * u); g.fill(); g.stroke();
  g.strokeStyle = col; g.lineWidth = 0.12 * u;
  disc(g, x, y, 0.28 * u); g.stroke();
}

/** Cracheur : noyau qui pulse et trois points qui tournent sur l'anneau. */
function cracheurAnime(g: Ctx, x: number, y: number, u: number, t: number, col: string): void {
  g.fillStyle = shade(col, 0.45);
  disc(g, x, y, (0.14 + Math.sin(t * 2.4) * 0.02) * u); g.fill();
  g.fillStyle = OUTLINE;
  for (let i = 0; i < 3; i++) {
    const a = t * 0.3 + (i * TAU) / 3;
    disc(g, x + Math.cos(a) * 0.28 * u, y + Math.sin(a) * 0.28 * u, 0.045 * u); g.fill();
  }
}

/** Vrai si le corps de ce type d'organe peut être posé par un lutin figé (voir drawOrganFixe), le reste étant animé en direct. */
export function aCorpsFige(type: string): boolean { return type === 'nid' || type === 'cracheur'; }

/** Corps figé (sans animation) d'un organe de aCorpsFige : tracé une fois dans un lutin. */
export function drawOrganFixe(g: Ctx, type: OrganId, x: number, y: number, u: number, col: string): void {
  col = te(col);
  g.lineJoin = 'round';
  g.lineWidth = 0.055 * u;
  g.strokeStyle = OUTLINE;
  if (type === 'nid') nidCorps(g, x, y, u, 0, col, true);
  else cracheurCorps(g, x, y, u, col);
}

/** Partie animée d'un organe de aCorpsFige, tracée en direct par-dessus son lutin. */
export function drawOrganAnime(g: Ctx, type: OrganId, x: number, y: number, u: number, t: number, col: string): void {
  col = te(col);
  g.lineJoin = 'round';
  g.lineWidth = 0.055 * u;
  g.strokeStyle = OUTLINE;
  if (type === 'nid') nidLarves(g, x, y, u, t);
  else cracheurAnime(g, x, y, u, t, col);
}

/**
 * Lance-ciel : `t` est l'angle de visée (radians) ; `kick` < 0 : bulbe qui se contracte (-1 = serré), > 0 : recul.
 * `kick` (0 à 1, facultatif) : recul au tir, utilisé par la bombarde dont le canon rentre dans son affût ; pour le pont, > 0 veut dire « ballon parti ».
 */
export function drawOrgan(g: Ctx, type: OrganId, x: number, y: number, u: number, t: number, col: string, kick = 0): void {
  col = te(col);
  g.lineJoin = 'round';
  g.lineWidth = 0.055 * u;
  g.strokeStyle = OUTLINE;
  switch (type as string) {
    default: {
      // organe sans forme dédiée : une pastille de sa couleur avec son initiale, toujours bien visible
      g.fillStyle = OUTLINE;
      disc(g, x, y, 0.46 * u); g.fill();
      g.fillStyle = col;
      disc(g, x, y, 0.39 * u); g.fill();
      g.strokeStyle = shade(col, 0.5); g.lineWidth = 0.05 * u;
      disc(g, x, y, (0.3 + Math.sin(t * 3) * 0.02) * u); g.stroke();
      g.fillStyle = OUTLINE;
      g.font = `700 ${Math.max(6, 0.5 * u)}px Figtree, system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(type).charAt(0).toUpperCase(), x, y + 0.03 * u);
      break;
    }
    case 'mycelium': {
      // filaments qui s'étalent sur le tapis, puis une touffe de champignons qui respire en produisant
      g.lineCap = 'round';
      const beat = 0.5 + Math.sin(t * 2.1) * 0.5;
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7 + 0.3, len = (0.5 + (i % 3) * 0.09) * u;
        const mx = x + Math.cos(a + 0.5) * len * 0.55, my = y + Math.sin(a + 0.5) * len * 0.55;
        const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
        g.strokeStyle = OUTLINE; g.lineWidth = 0.075 * u;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
        g.strokeStyle = shade(col, -0.15 + beat * 0.2); g.lineWidth = 0.04 * u;
        g.stroke();
        g.fillStyle = shade(col, 0.35);
        disc(g, ex, ey, 0.035 * u); g.fill();
      }
      g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
      // trois champignons : pied clair, chapeau bombé
      for (const [cx, cy, k] of [[-0.17, 0.08, 0.8], [0.18, 0.1, 0.72], [0, -0.1, 1.05]] as const) {
        const s = k * (1 + beat * 0.06);
        g.fillStyle = tc('#efe6ff');
        g.beginPath(); g.ellipse(x + cx * u, y + (cy + 0.1 * s) * u, 0.055 * s * u, 0.12 * s * u, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = col;
        g.beginPath(); g.ellipse(x + cx * u, y + (cy - 0.03 * s) * u, 0.19 * s * u, 0.13 * s * u, 0, Math.PI, TAU);
        g.quadraticCurveTo(x + cx * u, y + (cy + 0.045 * s) * u, x + (cx - 0.19 * s) * u, y + (cy - 0.03 * s) * u);
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = shade(col, 0.6);
        disc(g, x + (cx - 0.06 * s) * u, y + (cy - 0.09 * s) * u, 0.03 * s * u); g.fill();
        disc(g, x + (cx + 0.07 * s) * u, y + (cy - 0.07 * s) * u, 0.022 * s * u); g.fill();
      }
      g.lineCap = 'butt';
      break;
    }
    case 'nid': {
      // grappe d'oeufs dans un creux sombre, et de petites larves qui s'affairent autour
      nidCorps(g, x, y, u, t, col, false);
      nidLarves(g, x, y, u, t);
      break;
    }
    case 'nodule': {
      // un petit cerveau : rappel du cerveau-mère, avec son propre battement
      const p = 1 + Math.sin(t * 3.4) * 0.05;
      g.fillStyle = tc('rgba(255,79,180,0.22)');
      disc(g, x, y, 0.5 * u); g.fill();
      g.fillStyle = OUTLINE;
      disc(g, x, y, 0.41 * u * p); g.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.3;
        const q = 1 + Math.sin(t * 3.4 - i * 0.9) * 0.07;
        g.fillStyle = i % 2 ? tc('#8a2f78') : tc('#a8408a');
        disc(g, x + Math.cos(a) * 0.23 * u * p, y + Math.sin(a) * 0.23 * u * p, 0.155 * u * q); g.fill();
      }
      g.fillStyle = tc('#d95a9c');
      disc(g, x, y, 0.235 * u * p); g.fill();
      g.fillStyle = tc('#ffb3d9');
      disc(g, x - 0.06 * u, y - 0.07 * u, 0.09 * u); g.fill();
      g.strokeStyle = tc('rgba(70,16,60,0.8)'); g.lineWidth = 0.035 * u; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y - 0.22 * u * p);
      g.bezierCurveTo(x + 0.07 * u, y - 0.08 * u, x - 0.07 * u, y + 0.08 * u, x, y + 0.22 * u * p);
      g.stroke();
      g.lineCap = 'butt';
      break;
    }
    case 'epine': {
      g.fillStyle = tc('#3d1838');
      disc(g, x, y, 0.3 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 5 + Math.sin(t * 1.6 + i * 2) * 0.06;
        const ca = Math.cos(a), sa = Math.sin(a);
        g.beginPath();
        g.moveTo(x + ca * 0.5 * u, y + sa * 0.5 * u);
        g.lineTo(x + (ca * 0.12 - sa * 0.12) * u, y + (sa * 0.12 + ca * 0.12) * u);
        g.lineTo(x + (ca * 0.12 + sa * 0.12) * u, y + (sa * 0.12 - ca * 0.12) * u);
        g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = shade(col, 0.45);
      disc(g, x, y, 0.09 * u); g.fill();
      break;
    }
    case 'digesteur': {
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y, 0.44 * u, 0.38 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.55);
      const r = (0.2 + Math.sin(t * 3) * 0.025) * u;
      disc(g, x, y, r); g.fill();
      // remous : les deux reflets tournent au rythme du débit (t accélère avec actual)
      const sw = t * 3;
      g.strokeStyle = shade(col, 0.4); g.lineWidth = 0.05 * u;
      g.beginPath(); g.arc(x, y, 0.31 * u, Math.PI * 1.1 + sw, Math.PI * 1.6 + sw); g.stroke();
      g.beginPath(); g.arc(x, y, 0.31 * u, Math.PI * 0.1 + sw, Math.PI * 0.45 + sw); g.stroke();
      g.fillStyle = shade(col, 0.6);
      disc(g, x + 0.05 * u, y - 0.03 * u, 0.05 * u); g.fill();
      break;
    }
    case 'paroi': {
      // respiration très lente du cartilage (2 % d'échelle)
      u *= 1 + Math.sin(t * 1.2) * 0.02;
      const a = 0.43 * u, r = 0.13 * u;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x - a + r, y - a); g.lineTo(x + a - r, y - a); g.quadraticCurveTo(x + a, y - a, x + a, y - a + r);
      g.lineTo(x + a, y + a - r); g.quadraticCurveTo(x + a, y + a, x + a - r, y + a);
      g.lineTo(x - a + r, y + a); g.quadraticCurveTo(x - a, y + a, x - a, y + a - r);
      g.lineTo(x - a, y - a + r); g.quadraticCurveTo(x - a, y - a, x - a + r, y - a);
      g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = shade(col, -0.4); g.lineWidth = 0.05 * u;
      g.beginPath();
      g.moveTo(x - 0.26 * u, y - 0.12 * u); g.lineTo(x + 0.26 * u, y - 0.12 * u);
      g.moveTo(x - 0.26 * u, y + 0.12 * u); g.lineTo(x + 0.26 * u, y + 0.12 * u);
      g.stroke();
      g.fillStyle = shade(col, -0.4);
      disc(g, x - 0.26 * u, y - 0.12 * u, 0.055 * u); g.fill();
      disc(g, x + 0.26 * u, y - 0.12 * u, 0.055 * u); g.fill();
      disc(g, x - 0.26 * u, y + 0.12 * u, 0.055 * u); g.fill();
      disc(g, x + 0.26 * u, y + 0.12 * u, 0.055 * u); g.fill();
      break;
    }
    case 'couveuse': {
      g.fillStyle = tc('#34163f');
      disc(g, x, y, 0.44 * u); g.fill(); g.stroke();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const ex = x + Math.cos(a) * 0.19 * u, ey = y + Math.sin(a) * 0.19 * u;
        const r = (0.17 + Math.sin(t * 2 + i * 2.1) * 0.012) * u;
        g.fillStyle = col;
        disc(g, ex, ey, r); g.fill(); g.stroke();
        g.fillStyle = shade(col, 0.55);
        disc(g, ex - 0.05 * u, ey - 0.05 * u, 0.045 * u); g.fill();
      }
      break;
    }
    case 'spawner': {
      // bulbe vert d'où s'écoulent des gouttes de glue : il pulse et étale des anneaux de tapis
      const br = 1 + Math.sin(t * 2.4) * 0.05;
      g.fillStyle = shade(col, -0.55);
      g.beginPath(); g.ellipse(x, y + 0.05 * u, 0.42 * u, 0.3 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = col;
      disc(g, x, y - 0.02 * u, 0.28 * u * br); g.fill(); g.stroke();
      g.fillStyle = shade(col, 0.35);
      disc(g, x - 0.08 * u, y - 0.1 * u, 0.08 * u); g.fill();
      g.strokeStyle = shade(col, -0.2); g.lineWidth = 0.035 * u;
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.7 + i / 3) % 1;
        g.globalAlpha = 1 - ph;
        g.beginPath(); g.ellipse(x, y + 0.05 * u, (0.3 + ph * 0.16) * u, (0.22 + ph * 0.12) * u, 0, 0, TAU); g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'poche': {
      // sac de chair gonflé, veines et un goulot attaché au tapis : il se gonfle et se dégonfle lentement
      const br = 1 + Math.sin(t * 1.4) * 0.035;
      g.fillStyle = shade(col, -0.55);
      g.beginPath(); g.ellipse(x, y + 0.04 * u, 0.44 * u * br, 0.4 * u * br, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x - 0.015 * u, y, 0.37 * u * br, 0.34 * u * br, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = shade(col, 0.28);
      g.beginPath(); g.ellipse(x - 0.12 * u, y - 0.12 * u, 0.15 * u, 0.1 * u, -0.6, 0, TAU); g.fill();
      g.strokeStyle = shade(col, -0.4); g.lineWidth = 0.035 * u; g.lineCap = 'round';
      for (const a of [0.5, 2.1, 3.9]) {
        g.beginPath();
        g.moveTo(x + Math.cos(a) * 0.06 * u, y + Math.sin(a) * 0.06 * u);
        g.quadraticCurveTo(x + Math.cos(a + 0.5) * 0.2 * u, y + Math.sin(a + 0.5) * 0.2 * u, x + Math.cos(a) * 0.32 * u, y + Math.sin(a) * 0.3 * u);
        g.stroke();
      }
      g.lineCap = 'butt';
      // goulot noué en bas, biomasse visible en transparence
      g.fillStyle = shade(col, -0.3); g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
      poly(g, x, y, [-0.07, 0.3, 0.07, 0.3, 0.1, 0.46, -0.1, 0.46], u); g.fill(); g.stroke();
      g.fillStyle = 'rgba(159,229,100,0.55)';
      disc(g, x + 0.08 * u, y + 0.06 * u, (0.075 + Math.sin(t * 2.2) * 0.01) * u); g.fill();
      break;
    }
    case 'bombarde': {
      // obusier lourd : embase de chitine dorée, tourelle sombre, long canon en V vers le haut à droite
      const ang = -0.75;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      g.fillStyle = shade(col, -0.62);
      poly(g, x, y, [-0.3, -0.46, 0.3, -0.46, 0.46, -0.3, 0.46, 0.3, 0.3, 0.46, -0.3, 0.46, -0.46, 0.3, -0.46, -0.3], u);
      g.fill(); g.stroke();
      g.strokeStyle = col; g.lineWidth = 0.06 * u;
      poly(g, x, y, [-0.26, -0.4, 0.26, -0.4, 0.4, -0.26, 0.4, 0.26, 0.26, 0.4, -0.26, 0.4, -0.4, 0.26, -0.4, -0.26], u); g.stroke();
      g.strokeStyle = OUTLINE; g.lineWidth = 0.055 * u;
      // rivets aux quatre coins
      g.fillStyle = shade(col, 0.35);
      for (const [rx, ry] of [[-0.31, -0.31], [0.31, -0.31], [0.31, 0.31], [-0.31, 0.31]]) { disc(g, x + rx * u, y + ry * u, 0.035 * u); g.fill(); }
      // recul : le canon rentre de 0,14 tuile le long de son axe, la culasse reste en place
      const back = -kick * 0.14 * u;
      const ox = x + ca * back, oy = y + sa * back;
      g.fillStyle = shade(col, -0.25);
      poly(g, ox, oy, [0.05, -0.115, 0.66, -0.085, 0.66, 0.085, 0.05, 0.115], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, ox, oy, [0.05, -0.115, 0.66, -0.085, 0.66, -0.02, 0.05, 0.0], u, ang); g.fill();
      // frettes de renfort et bouche évasée
      g.strokeStyle = OUTLINE; g.lineWidth = 0.04 * u;
      for (const f of [0.26, 0.46]) {
        g.beginPath();
        g.moveTo(ox + (ca * f - sa * -0.1) * u, oy + (sa * f + ca * -0.1) * u);
        g.lineTo(ox + (ca * f - sa * 0.1) * u, oy + (sa * f + ca * 0.1) * u);
        g.stroke();
      }
      g.lineWidth = 0.055 * u; g.fillStyle = shade(col, -0.45);
      poly(g, ox, oy, [0.62, -0.13, 0.76, -0.16, 0.76, 0.16, 0.62, 0.13], u, ang); g.fill(); g.stroke();
      // tourelle ronde par-dessus, culasse et oeil d'acide
      g.fillStyle = '#2a2208';
      disc(g, x, y, 0.2 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      disc(g, x, y, 0.12 * u); g.fill();
      g.fillStyle = `rgba(214,255,106,${(0.6 + Math.sin(t * 3) * 0.25 + kick * 0.3).toFixed(3)})`;
      disc(g, x, y, 0.05 * u); g.fill();
      // goutte d'acide à la bouche juste après le tir
      if (kick > 0) {
        g.fillStyle = `rgba(214,255,106,${(kick * 0.8).toFixed(3)})`;
        disc(g, x + ca * 0.82 * u, y + sa * 0.82 * u, (0.07 + kick * 0.09) * u); g.fill();
      }
      break;
    }
    case 'cracheur': {
      cracheurCorps(g, x, y, u, col);
      cracheurAnime(g, x, y, u, t, col);
      break;
    }
    case 'aiguillon': {
      // l'anneau guetteur respire, le dard aussi (2 à 3 % d'échelle)
      g.strokeStyle = col; g.lineWidth = 0.045 * u;
      disc(g, x, y, (0.33 + Math.sin(t * 2) * 0.012) * u); g.stroke();
      u *= 1 + Math.sin(t * 2 + 1) * 0.025;
      g.strokeStyle = OUTLINE; g.lineWidth = 0.055 * u;
      g.fillStyle = col;
      poly(g, x, y, [0, -0.5, 0.11, -0.11, 0.3, 0, 0.11, 0.11, 0, 0.5, -0.11, 0.11, -0.3, 0, -0.11, -0.11], u);
      g.fill(); g.stroke();
      g.fillStyle = '#f4fdff';
      disc(g, x, y, 0.07 * u); g.fill();
      break;
    }
    case 'lanceciel': {
      // tige osseuse orientable (t = angle de visée + 0,8, voir POSE_ICONE : t = 0 donne la pose des icônes, vers le haut à droite)
      // sur un collet de chitine ; bulbe à la base de la tige.
      // kick < 0 : le bulbe se contracte avant le tir (-1 = serré à fond) ; kick > 0 : recul après le tir (1 = tige rentrée).
      const ang = t - 0.8;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const serre = kick < 0 ? -kick : 0, recul = kick > 0 ? kick : 0;
      // collet : disque sombre cerclé de la couleur de l'organe
      g.fillStyle = shade(col, -0.62);
      disc(g, x, y, 0.4 * u); g.fill(); g.stroke();
      g.strokeStyle = col; g.lineWidth = 0.06 * u;
      disc(g, x, y, 0.31 * u); g.stroke();
      g.strokeStyle = OUTLINE; g.lineWidth = 0.055 * u;
      // tige : tube effilé qui rentre de 0,12 tuile au recul
      const ox = x - ca * recul * 0.12 * u, oy = y - sa * recul * 0.12 * u;
      g.fillStyle = shade(col, -0.2);
      poly(g, ox, oy, [-0.02, -0.085, 0.58, -0.05, 0.58, 0.05, -0.02, 0.085], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, ox, oy, [-0.02, -0.085, 0.58, -0.05, 0.58, -0.012, -0.02, 0.0], u, ang); g.fill();
      // nœuds de la tige
      g.strokeStyle = OUTLINE; g.lineWidth = 0.04 * u;
      for (const f of [0.2, 0.38]) {
        g.beginPath();
        g.moveTo(ox + (ca * f - sa * -0.075) * u, oy + (sa * f + ca * -0.075) * u);
        g.lineTo(ox + (ca * f - sa * 0.075) * u, oy + (sa * f + ca * 0.075) * u);
        g.stroke();
      }
      // bouche : trois épines pâles en éventail au bout de la tige
      g.fillStyle = shade(col, 0.55); g.strokeStyle = OUTLINE; g.lineWidth = 0.035 * u;
      for (const da of [-0.38, 0, 0.38]) {
        poly(g, ox + ca * 0.58 * u, oy + sa * 0.58 * u, [0, -0.04, 0.17, 0, 0, 0.04], u, ang + da); g.fill(); g.stroke();
      }
      // bulbe : à cheval sur le pivot, côté opposé à la bouche ; gonflé au repos, serré avant le tir, gonflé d'un coup au recul
      g.strokeStyle = OUTLINE; g.lineWidth = 0.055 * u;
      const rb = 0.2 * (1 - 0.34 * serre) * (1 + 0.18 * recul);
      const bx = x - ca * 0.14 * u, by = y - sa * 0.14 * u;
      g.fillStyle = serre > 0 ? shade(col, 0.1 - 0.35 * serre) : shade(col, 0.18);
      disc(g, bx, by, rb * u); g.fill(); g.stroke();
      // veines du bulbe, qui s'éclairent en se contractant
      g.strokeStyle = `rgba(236,255,170,${(0.35 + 0.55 * serre).toFixed(3)})`; g.lineWidth = 0.03 * u; g.lineCap = 'round';
      for (const da of [-0.9, 0.2, 1.4]) {
        const va = ang + Math.PI + da, cv = Math.cos(va), sv = Math.sin(va);
        g.beginPath();
        g.moveTo(bx + cv * rb * 0.25 * u, by + sv * rb * 0.25 * u);
        g.lineTo(bx + cv * rb * 0.85 * u, by + sv * rb * 0.85 * u);
        g.stroke();
      }
      g.fillStyle = `rgba(250,255,210,${(0.55 + 0.4 * serre).toFixed(3)})`;
      disc(g, bx - ca * 0.02 * u, by - sa * 0.02 * u, (0.05 + 0.035 * serre) * u); g.fill();
      // pivot par-dessus
      g.fillStyle = '#2a3010'; g.strokeStyle = OUTLINE; g.lineWidth = 0.045 * u;
      disc(g, x, y, 0.07 * u); g.fill(); g.stroke();
      break;
    }
    case 'glande': {
      // trèfle de trois vésicules autour d'un noyau clair
      g.fillStyle = shade(col, -0.62);
      disc(g, x, y, 0.3 * u); g.fill(); g.stroke();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const r = (0.185 + Math.sin(t * 2.6 + i * 2.1) * 0.014) * u;
        const ex = x + Math.cos(a) * 0.24 * u, ey = y + Math.sin(a) * 0.24 * u;
        g.fillStyle = i === 0 ? col : shade(col, i === 1 ? -0.16 : -0.3);
        disc(g, ex, ey, r); g.fill(); g.stroke();
        g.fillStyle = shade(col, 0.6);
        disc(g, ex - 0.05 * u, ey - 0.06 * u, 0.04 * u); g.fill();
      }
      g.fillStyle = tc('#fff3fa');
      disc(g, x, y, (0.1 + Math.sin(t * 5.2) * 0.02) * u); g.fill(); g.stroke();
      break;
    }
    case 'matrice': {
      // gros cocon cerclé de chitine, fente lumineuse
      g.fillStyle = tc('#1d0b2c');
      disc(g, x, y, 0.47 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y, 0.3 * u, 0.4 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = '#e8c9a0'; g.lineWidth = 0.055 * u; g.lineCap = 'round';
      for (const k of [-0.2, 0, 0.2]) {
        const w = Math.sqrt(Math.max(0, 1 - (k / 0.4) * (k / 0.4))) * 0.3;
        g.beginPath();
        g.moveTo(x - w * u, y + k * u);
        g.quadraticCurveTo(x, y + (k + 0.09) * u, x + w * u, y + k * u);
        g.stroke();
      }
      const p = 0.55 + Math.sin(t * 1.8) * 0.35;
      g.fillStyle = ra(255,170,250,p);
      g.beginPath(); g.ellipse(x, y - 0.02 * u, 0.045 * u, 0.25 * u, 0, 0, TAU); g.fill();
      g.lineCap = 'butt';
      break;
    }
    case 'ruche': {
      // rayon de miel : trois alvéoles dorées sur un socle sombre, de petites ailes qui frémissent
      g.fillStyle = '#3a2a08';
      disc(g, x, y, 0.45 * u); g.fill(); g.stroke();
      const hex = (cx: number, cy: number, r: number): void => {
        g.beginPath();
        for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * TAU) / 6; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); }
        g.closePath();
      };
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const ex = x + Math.cos(a) * 0.19 * u, ey = y + Math.sin(a) * 0.19 * u;
        g.fillStyle = i === 0 ? col : shade(col, i === 1 ? -0.15 : -0.3);
        hex(ex, ey, 0.17 * u); g.fill(); g.stroke();
        g.fillStyle = shade(col, 0.6);
        disc(g, ex - 0.04 * u, ey - 0.04 * u, 0.04 * u); g.fill();
      }
      const fl = t === 0 ? 0 : Math.sin(t * 22);
      g.lineWidth = 0.025 * u;
      for (const side of [-1, 1]) aile(g, x + side * 0.3 * u, y - 0.3 * u, -Math.PI / 2 + side * (0.75 + fl * 0.2), 0.3 * u, 0.06 * u, 'rgba(255,248,200,0.55)');
      g.lineWidth = 0.055 * u;
      break;
    }
    case 'perchoir': {
      // branche creuse de chair et d'écorce, couchée en travers de la tuile : une cavité sombre à son bout, des nodosités, des rejets ;
      // les noctules pendent sous elle (elles sont des créatures, dessinées à part)
      g.lineCap = 'round';
      g.fillStyle = 'rgba(8,4,12,0.26)';
      g.beginPath(); g.ellipse(x + 0.04 * u, y + 0.34 * u, 0.44 * u, 0.07 * u, 0, 0, TAU); g.fill();
      // racine : une souche qui plonge dans le tapis
      g.fillStyle = shade(col, -0.62);
      g.beginPath(); g.moveTo(x - 0.1 * u, y - 0.12 * u); g.quadraticCurveTo(x - 0.16 * u, y + 0.05 * u, x - 0.22 * u, y + 0.2 * u); g.lineTo(x + 0.02 * u, y + 0.2 * u); g.quadraticCurveTo(x - 0.02 * u, y + 0.04 * u, x + 0.04 * u, y - 0.12 * u); g.closePath(); g.fill(); g.stroke();
      // rejet vers le haut, avec son bourgeon
      g.strokeStyle = OUTLINE; g.lineWidth = 0.1 * u;
      g.beginPath(); g.moveTo(x + 0.18 * u, y - 0.12 * u); g.quadraticCurveTo(x + 0.28 * u, y - 0.26 * u, x + 0.3 * u, y - 0.4 * u); g.stroke();
      g.strokeStyle = shade(col, -0.25); g.lineWidth = 0.06 * u;
      g.beginPath(); g.moveTo(x + 0.18 * u, y - 0.12 * u); g.quadraticCurveTo(x + 0.28 * u, y - 0.26 * u, x + 0.3 * u, y - 0.4 * u); g.stroke();
      g.fillStyle = shade(col, 0.35); g.strokeStyle = OUTLINE; g.lineWidth = 0.035 * u;
      g.beginPath(); g.ellipse(x + 0.3 * u, y - 0.42 * u, 0.05 * u, 0.065 * u, 0.3, 0, TAU); g.fill(); g.stroke();
      // la branche : plus épaisse à la racine, qui s'effile ; un contour sombre, l'écorce (brun violacé), un reflet clair sur le dessus
      const branche = (a: number, b: number): void => {
        // la même courbe de Bézier découpée entre les paramètres a et b (b > a)
        const pt = (q: number): [number, number] => {
          const m = 1 - q, p0x = -0.43, p0y = -0.04, p1x = -0.25, p1y = -0.2, p2x = 0.02, p2y = -0.07, p3x = 0.43, p3y = -0.15;
          return [m * m * m * p0x + 3 * m * m * q * p1x + 3 * m * q * q * p2x + q * q * q * p3x, m * m * m * p0y + 3 * m * m * q * p1y + 3 * m * q * q * p2y + q * q * q * p3y];
        };
        g.beginPath();
        for (let k = 0; k <= 6; k++) { const [bx, by] = pt(a + ((b - a) * k) / 6); if (k === 0) g.moveTo(x + bx * u, y + by * u); else g.lineTo(x + bx * u, y + by * u); }
      };
      const tranches: [number, number, number][] = [[0, 0.34, 0.25], [0.34, 0.68, 0.21], [0.68, 1, 0.16]];
      for (const [a, b, w] of tranches) { g.strokeStyle = OUTLINE; g.lineWidth = w * u; branche(a, b); g.stroke(); }
      for (const [a, b, w] of tranches) { g.strokeStyle = shade(col, -0.4); g.lineWidth = (w - 0.06) * u; branche(a, b); g.stroke(); g.strokeStyle = 'rgba(96,58,40,0.32)'; branche(a, b); g.stroke(); }
      g.strokeStyle = shade(col, 0.05); g.lineWidth = 0.035 * u;
      g.beginPath(); g.moveTo(x - 0.34 * u, y - 0.1 * u); g.bezierCurveTo(x - 0.22 * u, y - 0.2 * u, x + 0.04 * u, y - 0.12 * u, x + 0.36 * u, y - 0.19 * u); g.stroke();
      // nœuds et sillons d'écorce
      g.fillStyle = shade(col, -0.66);
      for (const [fx, fy, rx, ry] of [[-0.14, -0.15, 0.04, 0.03], [0.1, -0.1, 0.035, 0.028], [0.3, -0.16, 0.03, 0.024]] as const) { g.beginPath(); g.ellipse(x + fx * u, y + fy * u, rx * u, ry * u, 0.4, 0, TAU); g.fill(); }
      g.strokeStyle = shade(col, -0.66); g.lineWidth = 0.02 * u;
      for (const fx of [-0.24, -0.04, 0.18]) { const fy = -0.12 + (fx + 0.43) * -0.05; g.beginPath(); g.moveTo(x + fx * u, y + (fy - 0.05) * u); g.lineTo(x + (fx + 0.02) * u, y + (fy + 0.06) * u); g.stroke(); }
      // la cavité : une ouverture ovale à l'extrémité gauche, sombre, avec un liseré de chair et une lueur qui respire
      g.fillStyle = '#0c0410'; g.strokeStyle = shade(col, 0.4); g.lineWidth = 0.035 * u;
      g.beginPath(); g.ellipse(x - 0.41 * u, y - 0.04 * u, 0.065 * u, 0.1 * u, 0.15, 0, TAU); g.fill(); g.stroke();
      const lueur = 0.4 + (t === 0 ? 0.2 : Math.sin(t * 1.7) * 0.2);
      g.fillStyle = ra(200, 150, 255, lueur);
      g.beginPath(); g.ellipse(x - 0.405 * u, y - 0.03 * u, 0.03 * u, 0.055 * u, 0.15, 0, TAU); g.fill();
      // petits crochets sous la branche, où s'accrochent les griffes
      g.strokeStyle = OUTLINE; g.lineWidth = 0.03 * u;
      for (const fx of [-0.24, -0.08, 0.08, 0.24]) {
        const fy = -0.1 + (fx + 0.43) * -0.06;
        g.beginPath(); g.moveTo(x + fx * u, y + (fy + 0.06) * u); g.lineTo(x + fx * u, y + (fy + 0.11) * u); g.quadraticCurveTo(x + (fx + 0.03) * u, y + (fy + 0.14) * u, x + (fx + 0.05) * u, y + (fy + 0.11) * u); g.stroke();
      }
      g.lineCap = 'butt';
      g.lineWidth = 0.055 * u;
      break;
    }
    case 'fanal': {
      // `kick` > 0 : allumé (intensité de la lueur) ; `kick` < 0 : en recharge ; 0 : éteint (le jour). Voir fanalDessin.ts.
      dessinerFanal(g, x, y, u, t, col, { allume: kick > 0 ? kick : 0, recharge: kick < 0 });
      break;
    }
    case 'terrier': {
      // butte de terre retournée percée d'un trou noir, d'où sortent deux griffes de chitine qui fouissent
      g.fillStyle = '#2e1c0c';
      disc(g, x, y, 0.46 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y + 0.02 * u, 0.4 * u, 0.34 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.3);
      for (const [fx, fy, r] of [[-0.3, -0.08, 0.07], [0.28, -0.16, 0.06], [0.2, 0.26, 0.07], [-0.2, 0.25, 0.055], [0.04, -0.33, 0.055]] as const) { disc(g, x + fx * u, y + fy * u, r * u); g.fill(); }
      g.fillStyle = '#0c0603';
      g.beginPath(); g.ellipse(x, y + 0.04 * u, 0.2 * u, 0.15 * u, 0, 0, TAU); g.fill();
      const dig = t === 0 ? 0 : Math.sin(t * 5);
      g.fillStyle = '#f0dcb4'; g.lineWidth = 0.035 * u;
      for (const side of [-1, 1]) {
        const lift = 0.1 + (side === 1 ? dig : -dig) * 0.05;
        poly(g, x + side * 0.09 * u, y - lift * u, [-0.045, 0.08, 0, -0.14, 0.045, 0.08], u, side * 0.25); g.fill(); g.stroke();
      }
      g.lineWidth = 0.055 * u;
      break;
    }
    case 'cocon_royal': {
      // grand oeuf nervuré, couronné de pointes, qui luit de l'intérieur : il bat comme un coeur
      const br = 1 + (t === 0 ? 0 : Math.sin(t * 1.6) * 0.03);
      g.fillStyle = '#0c2a26';
      disc(g, x, y, 0.48 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y + 0.02 * u, 0.32 * u * br, 0.43 * u * br, 0, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.04 * u; g.lineCap = 'round';
      for (const k of [-0.2, 0.02, 0.24]) {
        const w = Math.sqrt(Math.max(0, 1 - (k / 0.43) * (k / 0.43))) * 0.32;
        g.beginPath(); g.moveTo(x - w * u, y + k * u); g.quadraticCurveTo(x, y + (k + 0.1) * u, x + w * u, y + k * u); g.stroke();
      }
      // couronne
      g.fillStyle = '#fff2b0'; g.strokeStyle = OUTLINE; g.lineWidth = 0.04 * u;
      for (const fx of [-0.2, 0, 0.2]) {
        poly(g, x, y - 0.4 * u, [fx - 0.07, 0.02, fx, fx === 0 ? -0.18 : -0.12, fx + 0.07, 0.02], u, 0); g.fill(); g.stroke();
      }
      const p = 0.55 + (t === 0 ? 0 : Math.sin(t * 2.2) * 0.35);
      g.fillStyle = `rgba(190,255,235,${p})`;
      g.beginPath(); g.ellipse(x, y + 0.04 * u, 0.06 * u, 0.22 * u, 0, 0, TAU); g.fill();
      g.lineCap = 'butt';
      break;
    }
    case 'arche': {
      // bourgeon de l'Arche volante (icône et pastille du chantier) : une coupelle de chair, un ovoïde clair veiné qui gonfle, deux bourgeons d'ailes
      g.fillStyle = '#2a1a22';
      disc(g, x, y + 0.05 * u, 0.44 * u); g.fill(); g.stroke();
      const pul = t === 0 ? 0 : Math.sin(t * 1.6) * 0.02;
      for (const s of [-1, 1]) {
        g.fillStyle = ra(250, 214, 236, 0.75);
        g.beginPath(); g.moveTo(x + s * 0.2 * u, y - 0.05 * u); g.quadraticCurveTo(x + s * 0.5 * u, y - 0.3 * u, x + s * 0.46 * u, y + 0.04 * u); g.quadraticCurveTo(x + s * 0.34 * u, y + 0.02 * u, x + s * 0.2 * u, y + 0.08 * u); g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y - 0.02 * u, (0.26 + pul) * u, (0.3 + pul) * u, 0, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = ra(120, 36, 84, 0.55); g.lineWidth = 0.025 * u;
      for (const k of [-0.1, 0, 0.1]) { g.beginPath(); g.moveTo(x, y - 0.3 * u); g.quadraticCurveTo(x + k * 3 * u * 0.3, y, x + k * 0.8 * u, y + 0.26 * u); g.stroke(); }
      g.strokeStyle = OUTLINE;
      g.fillStyle = ra(255, 255, 255, 0.6);
      disc(g, x - 0.08 * u, y - 0.12 * u, 0.04 * u); g.fill();
      break;
    }
    case 'abysse': {
      // gouffre d'eau sombre cerclé de chair, ondes qui s'élargissent et un tentacule qui s'enroule hors du trou, deux yeux au fond
      g.fillStyle = '#06161c';
      disc(g, x, y, 0.48 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y, 0.4 * u, 0.36 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#04141a';
      g.beginPath(); g.ellipse(x, y + 0.02 * u, 0.3 * u, 0.26 * u, 0, 0, TAU); g.fill();
      for (let j = 0; j < 2; j++) {
        const p = t === 0 ? 0.35 + j * 0.4 : (t * 0.5 + j * 0.5) % 1;
        g.strokeStyle = `rgba(190,235,245,${(1 - p) * 0.55})`; g.lineWidth = 0.025 * u;
        g.beginPath(); g.ellipse(x, y + 0.02 * u, (0.06 + p * 0.22) * u, (0.05 + p * 0.19) * u, 0, 0, TAU); g.stroke();
      }
      const w = t === 0 ? 0 : Math.sin(t * 1.8) * 0.05;
      g.strokeStyle = OUTLINE; g.lineWidth = 0.12 * u; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + 0.18 * u, y + 0.1 * u); g.quadraticCurveTo(x + (0.34 + w) * u, y - 0.2 * u, x + (0.14 + w) * u, y - 0.38 * u); g.stroke();
      g.strokeStyle = shade(col, 0.1); g.lineWidth = 0.08 * u;
      g.beginPath(); g.moveTo(x + 0.18 * u, y + 0.1 * u); g.quadraticCurveTo(x + (0.34 + w) * u, y - 0.2 * u, x + (0.14 + w) * u, y - 0.38 * u); g.stroke();
      g.fillStyle = '#e0fff4';
      for (const f of [0.3, 0.55, 0.8]) { g.beginPath(); g.arc(x + (0.2 + f * 0.04) * u, y + (0.1 - f * 0.4) * u, 0.016 * u, 0, TAU); g.fill(); }
      g.fillStyle = '#d6ff4a';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x - 0.08 * u + s * 0.07 * u, y + 0.05 * u, 0.028 * u, 0.014 * u, 0, 0, TAU); g.fill(); }
      g.lineCap = 'butt';
      break;
    }
    case 'aerodrome': {
      // piste d'envol : socle sombre, deux hangars qui luisent et une paire d'ailes de verre qui battent
      g.fillStyle = '#2a1a08';
      disc(g, x, y, 0.47 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y, 0.4 * u, 0.3 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.35);
      g.fillRect(x - 0.32 * u, y - 0.025 * u, 0.64 * u, 0.05 * u);
      const lueur = 0.6 + (t === 0 ? 0 : Math.sin(t * 2.4) * 0.3);
      g.fillStyle = `rgba(255,214,120,${lueur})`;
      for (const hy of [-0.17, 0.17]) { g.beginPath(); g.ellipse(x, y + hy * u, 0.13 * u, 0.065 * u, 0, 0, TAU); g.fill(); g.stroke(); }
      const bat = t === 0 ? 0 : Math.sin(t * 20);
      g.lineWidth = 0.025 * u;
      for (const side of [-1, 1]) aile(g, x + side * 0.34 * u, y, side === 1 ? -0.5 + bat * 0.2 : Math.PI + 0.5 - bat * 0.2, 0.32 * u, 0.07 * u, 'rgba(255,236,190,0.6)');
      g.lineWidth = 0.055 * u;
      break;
    }
    case 'arbremonde': {
      // icône de l'Arbre-monde (palette, aperçu de pose, codex) : un tronc veiné sous une couronne de lobes, sur un socle sombre ;
      // le grand arbre est dessiné par render/arbre.ts
      g.fillStyle = '#1c0f1a';
      disc(g, x, y, 0.46 * u); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.35);
      poly(g, x, y, [-0.1, 0.34, -0.06, -0.05, 0.06, -0.05, 0.1, 0.34], u, 0); g.fill(); g.stroke();
      const pul = t === 0 ? 0 : Math.sin(t * 1.7) * 0.02;
      for (const [cx, cy, r, k] of [[-0.17, -0.12, 0.17, 0], [0.17, -0.12, 0.17, 0.08], [0, -0.22, 0.2, 0.14]] as const) {
        g.fillStyle = shade(col, k);
        disc(g, x + cx * u, y + cy * u, (r + pul) * u); g.fill(); g.stroke();
      }
      g.fillStyle = tc('#fff0fa');
      disc(g, x - 0.04 * u, y - 0.25 * u, 0.04 * u); g.fill();
      g.strokeStyle = ra(255, 170, 225, 0.8); g.lineWidth = 0.03 * u;
      g.beginPath(); g.moveTo(x, y + 0.3 * u); g.lineTo(x, y - 0.02 * u); g.stroke();
      break;
    }
    case 'ouvrieres': {
      // rayon d'alvéoles dans un creux sombre : trois cellules hexagonales pleines de sève qui luit
      g.fillStyle = '#2a1c08';
      disc(g, x, y, 0.46 * u); g.fill(); g.stroke();
      const lueur = 0.7 + (t === 0 ? 0 : Math.sin(t * 2) * 0.2);
      for (const [cx, cy] of [[-0.17, 0.09], [0.17, 0.09], [0, -0.2]] as const) {
        g.fillStyle = col;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i * TAU) / 6;
          const px = x + cx * u + Math.cos(a) * 0.19 * u, py = y + cy * u + Math.sin(a) * 0.19 * u;
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = `rgba(255,248,170,${lueur})`;
        disc(g, x + cx * u, y + cy * u, 0.09 * u); g.fill();
      }
      break;
    }
    case 'pont': {
      // nacelle sombre cerclée de chair, et un ballon translucide qui pulse au bout de ses amarres ; `kick` > 0 : le ballon est parti
      // (il est alors dessiné en l'air par pontAerien.ts) et il ne reste qu'un sac plissé dans la nacelle
      g.fillStyle = '#16222c';
      disc(g, x, y + 0.07 * u, 0.4 * u); g.fill(); g.stroke();
      g.strokeStyle = tc('#c2457f'); g.lineWidth = 0.06 * u;
      disc(g, x, y + 0.07 * u, 0.32 * u); g.stroke();
      g.strokeStyle = OUTLINE; g.lineWidth = 0.055 * u;
      if (kick > 0) {
        g.fillStyle = ra(190, 230, 255, 0.4);
        g.beginPath(); g.ellipse(x, y + 0.08 * u, 0.17 * u, 0.08 * u, 0, 0, TAU); g.fill(); g.stroke();
        break;
      }
      const pul = t === 0 ? 0 : Math.sin(t * 2.2);
      const by = y - 0.13 * u, rx = (0.27 + pul * 0.022) * u, ry = (0.3 - pul * 0.016) * u;
      g.strokeStyle = ra(235, 230, 255, 0.75); g.lineWidth = 0.025 * u;
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(x + sx * 0.12 * u, y + 0.12 * u); g.lineTo(x + sx * rx * 0.55, by + ry * 0.55); g.stroke(); }
      g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
      g.fillStyle = ra(190, 230, 255, 0.5);
      g.beginPath(); g.ellipse(x, by, rx, ry, 0, 0, TAU); g.fill(); g.stroke();
      // nervures de chair vues par transparence, noeud d'amarrage, reflet
      g.strokeStyle = tc('rgba(194,69,127,0.55)'); g.lineWidth = 0.035 * u;
      for (const f of [-0.5, 0, 0.5]) {
        g.beginPath(); g.moveTo(x, by - ry * 0.96);
        g.quadraticCurveTo(x + f * rx * 1.5, by, x + f * rx * 0.4, by + ry * 0.95); g.stroke();
      }
      g.fillStyle = col;
      disc(g, x, by + ry + 0.01 * u, 0.045 * u); g.fill();
      g.fillStyle = ra(255, 255, 255, 0.65);
      g.beginPath(); g.ellipse(x - 0.09 * u, by - 0.1 * u, 0.045 * u, 0.08 * u, -0.5, 0, TAU); g.fill();
      break;
    }
    case 'ruchevol': {
      // souche de la ruche flottante : coupelle sombre cerclée de chair, un gâteau d'alvéoles dorées qui gonfle ; `kick` > 0 : la ruche
      // s'est envolée (elle est dessinée en l'air par ruche.ts) et il ne reste que la coupelle vide, d'où part le fil de soie
      g.fillStyle = '#2a1a22';
      disc(g, x, y + 0.04 * u, 0.42 * u); g.fill(); g.stroke();
      g.strokeStyle = tc('#c2457f'); g.lineWidth = 0.055 * u;
      disc(g, x, y + 0.04 * u, 0.34 * u); g.stroke();
      g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
      const cells: [number, number][] = kick > 0 ? [[0, 0]] : [[0, 0], [-0.17, -0.1], [0.17, -0.1], [-0.17, 0.12], [0.17, 0.12], [0, -0.22], [0, 0.24]];
      for (let i = 0; i < cells.length; i++) {
        const cx = cells[i][0], cy = cells[i][1];
        g.fillStyle = kick > 0 ? '#1a0f16' : i % 2 === 0 ? col : shade(col, -0.18);
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k * TAU) / 6;
          const px = x + cx * u + Math.cos(a) * 0.11 * u, py = y + cy * u + Math.sin(a) * 0.11 * u;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath(); g.fill(); g.stroke();
      }
      if (kick === 0) {
        const bat = t === 0 ? 0 : Math.sin(t * 2.2);
        g.fillStyle = ra(255, 244, 190, 0.5 + bat * 0.1);
        disc(g, x - 0.04 * u, y - 0.06 * u, 0.07 * u); g.fill();
      }
      break;
    }
    case 'vessie': {
      // souche de la vessie-sentinelle : coupelle sombre cerclée de chair, d'où se gonfle une petite vessie translucide qui respire ;
      // `kick` > 0 : la vessie s'est envolée (elle est dessinée en l'air par vessie.ts), il ne reste que la coupelle et le départ du cordon
      g.fillStyle = '#1f1426';
      disc(g, x, y + 0.04 * u, 0.42 * u); g.fill(); g.stroke();
      g.strokeStyle = tc('#c2457f'); g.lineWidth = 0.055 * u;
      disc(g, x, y + 0.04 * u, 0.34 * u); g.stroke();
      g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
      if (kick > 0) {
        g.fillStyle = tc('#c2457f');
        g.beginPath(); g.ellipse(x, y + 0.04 * u, 0.1 * u, 0.075 * u, 0, 0, TAU); g.fill(); g.stroke();
      } else {
        const bat = t === 0 ? 0 : Math.sin(t * 1.7);
        const rx = (0.2 + bat * 0.012) * u, ry = (0.24 - bat * 0.01) * u;
        g.fillStyle = ra(190, 245, 232, 0.6);
        g.beginPath(); g.ellipse(x, y - 0.03 * u, rx, ry, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = col; g.globalAlpha = 0.35;
        g.beginPath(); g.ellipse(x, y - 0.02 * u, rx * 0.8, ry * 0.8, 0, 0, TAU); g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = tc('rgba(194,69,127,0.7)'); g.lineWidth = 0.025 * u;
        for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(x, y + 0.2 * u); g.quadraticCurveTo(x + k * 0.2 * u, y, x + k * 0.1 * u, y - 0.2 * u); g.stroke(); }
        g.fillStyle = ra(255, 255, 255, 0.7);
        disc(g, x - 0.07 * u, y - 0.12 * u, 0.03 * u); g.fill();
      }
      break;
    }
    case 'meduse': {
      // nid de la méduse : coupelle sombre cerclée de chair, quatre amarres, et un bourgeon translucide qui pulse au centre
      g.fillStyle = '#1c0f2a';
      disc(g, x, y, 0.46 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y + 0.02 * u, 0.38 * u, 0.3 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.4);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * TAU) / 4;
        disc(g, x + Math.cos(a) * 0.3 * u, y + Math.sin(a) * 0.24 * u, 0.055 * u); g.fill();
      }
      const bat = t === 0 ? 0 : Math.sin(t * 2.4);
      g.fillStyle = ra(240, 225, 255, 0.55);
      g.beginPath(); g.ellipse(x, y - 0.02 * u, (0.17 + bat * 0.02) * u, (0.12 - bat * 0.015) * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = ra(255, 255, 255, 0.7);
      disc(g, x - 0.05 * u, y - 0.05 * u, 0.03 * u); g.fill();
      break;
    }
    case 'vortex': {
      // spirale qui tourne dans un anneau sombre
      g.fillStyle = '#0c2028';
      disc(g, x, y, 0.45 * u); g.fill(); g.stroke();
      g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.05 * u;
      disc(g, x, y, 0.37 * u); g.stroke();
      g.strokeStyle = col; g.lineWidth = 0.075 * u; g.lineCap = 'round';
      const rot = t * 2.2;
      for (let i = 0; i < 3; i++) {
        const a0 = rot + (i * TAU) / 3;
        g.beginPath();
        for (let k = 0; k <= 6; k++) {
          const f = k / 6, a = a0 + f * 2.4, r = (0.07 + f * 0.27) * u;
          const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
          if (k === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
        }
        g.stroke();
      }
      g.fillStyle = '#eafffb';
      disc(g, x, y, (0.075 + Math.sin(t * 6) * 0.015) * u); g.fill();
      g.lineCap = 'butt';
      break;
    }
  }
}

// ------------------------------------------------------------------ nœuds
/** h : valeur stable 0..1 propre à la tuile, pour varier les formes. */
export function drawNode(g: Ctx, kind: number, x: number, y: number, u: number, t: number, h: number): void {
  g.lineJoin = 'round';
  switch (kind) {
    case NodeKind.Arbre: {
      const r = (0.3 + h * 0.1) * u;
      g.fillStyle = 'rgba(10,14,8,0.45)';
      disc(g, x + 0.06 * u, y + 0.1 * u, r * 1.15); g.fill();
      g.fillStyle = '#28572b';
      disc(g, x, y, r * 1.12); g.fill();
      g.fillStyle = '#3a7636';
      disc(g, x - 0.08 * u, y - 0.07 * u, r * 0.82); g.fill();
      g.fillStyle = '#5c9549';
      disc(g, x - 0.13 * u + h * 0.08 * u, y - 0.14 * u, r * 0.42); g.fill();
      break;
    }
    case NodeKind.GisementFer: {
      // blocs anguleux d'acier sombre, facettes de rouille éclairées en haut à gauche (6 tracés au plus)
      const k = 0.94 + h * 0.12;
      g.fillStyle = 'rgba(14,10,8,0.55)';
      disc(g, x + 0.03 * u, y + 0.06 * u, 0.46 * u); g.fill();
      g.beginPath();
      addPoly(g, x - 0.07 * u, y + 0.04 * u, IRON_A, u * k * 1.12);
      addPoly(g, x + 0.2 * u, y - 0.14 * u, IRON_B, u * k * 1.12);
      addPoly(g, x + 0.16 * u, y + 0.2 * u, IRON_C, u * k * 1.12);
      g.fillStyle = '#1c1210'; g.fill();
      g.beginPath();
      addPoly(g, x - 0.07 * u, y + 0.04 * u, IRON_A, u * k);
      addPoly(g, x + 0.2 * u, y - 0.14 * u, IRON_B, u * k);
      addPoly(g, x + 0.16 * u, y + 0.2 * u, IRON_C, u * k);
      g.fillStyle = '#4a4038'; g.fill();
      g.beginPath();
      addPoly(g, x - 0.07 * u, y + 0.04 * u, IRON_A_FACET, u * k);
      addPoly(g, x + 0.2 * u, y - 0.14 * u, IRON_B_FACET, u * k);
      addPoly(g, x + 0.16 * u, y + 0.2 * u, IRON_C_FACET, u * k);
      g.fillStyle = '#a8602f'; g.fill();
      g.beginPath();
      addPoly(g, x - 0.07 * u, y + 0.04 * u, IRON_A_HI, u * k);
      addPoly(g, x + 0.2 * u, y - 0.14 * u, IRON_B_HI, u * k);
      g.fillStyle = '#e39a5a'; g.fill();
      break;
    }
    case NodeKind.GisementOr: {
      // pépites rondes et brillantes sur un lit sombre, avec un éclat qui scintille
      g.fillStyle = 'rgba(14,10,8,0.6)';
      disc(g, x, y, 0.46 * u); g.fill();
      g.beginPath();
      addPoly(g, x - 0.1 * u, y + 0.05 * u, GOLD_A, u * 1.12);
      addPoly(g, x + 0.15 * u, y - 0.09 * u, GOLD_B, u * 1.12);
      addPoly(g, x + 0.12 * u, y + 0.19 * u, GOLD_C, u * 1.12);
      g.fillStyle = '#5a3c0a'; g.fill();
      g.beginPath();
      addPoly(g, x - 0.1 * u, y + 0.05 * u, GOLD_A, u);
      addPoly(g, x + 0.15 * u, y - 0.09 * u, GOLD_B, u);
      addPoly(g, x + 0.12 * u, y + 0.19 * u, GOLD_C, u);
      g.fillStyle = '#e7b524'; g.fill();
      g.beginPath();
      addPoly(g, x - 0.1 * u, y + 0.05 * u, GOLD_A_HI, u);
      addPoly(g, x + 0.15 * u, y - 0.09 * u, GOLD_B_HI, u);
      g.fillStyle = '#fff1a0'; g.fill();
      const tw = 0.5 + Math.sin(t * 3 + h * 20) * 0.5;
      if (tw > 0.15) {
        const sx = x - 0.16 * u, sy = y - 0.04 * u, sr = (0.08 + tw * 0.1) * u;
        g.strokeStyle = `rgba(255,251,224,${0.35 + tw * 0.65})`; g.lineWidth = 0.035 * u; g.lineCap = 'round';
        g.beginPath(); g.moveTo(sx - sr, sy); g.lineTo(sx + sr, sy); g.moveTo(sx, sy - sr); g.lineTo(sx, sy + sr); g.stroke();
        g.lineCap = 'butt';
      }
      break;
    }
    case NodeKind.EventMethane: {
      // évent : cratère sombre à lèvre claire, voile verdâtre qui respire et volutes qui montent
      const pulse = 0.5 + Math.sin(t * 2 + h * 9) * 0.5;
      g.fillStyle = `rgba(150,235,150,${0.17 + pulse * 0.13})`;
      disc(g, x, y, (0.62 + pulse * 0.08) * u); g.fill();
      g.fillStyle = '#131b17';
      disc(g, x, y, 0.42 * u); g.fill();
      g.strokeStyle = '#4c6a50'; g.lineWidth = 0.075 * u;
      disc(g, x, y, 0.37 * u); g.stroke();
      g.fillStyle = `rgba(150,240,160,${0.7 + pulse * 0.3})`;
      disc(g, x, y, (0.16 + pulse * 0.03) * u); g.fill();
      const p = (t * 0.45 + h) % 1;
      g.fillStyle = `rgba(190,245,190,${(1 - p) * 0.5})`;
      g.beginPath();
      g.arc(x - 0.08 * u + Math.sin(p * 6 + h * 5) * 0.06 * u, y - 0.1 * u - p * 0.5 * u, (0.09 + p * 0.07) * u, 0, TAU);
      g.arc(x + 0.1 * u + Math.sin(p * 5 + h * 3) * 0.05 * u, y - 0.04 * u - p * 0.4 * u, (0.07 + p * 0.06) * u, 0, TAU);
      g.fill();
      break;
    }
    case NodeKind.VeineIchor: {
      // flaque violette luisante : halo qui pulse, reflet, quelques bulles
      const pulse = 0.5 + Math.sin(t * 2.2 + h * 9) * 0.5;
      g.fillStyle = ra(214,80,240,0.12 + pulse * 0.12);
      disc(g, x, y, 0.62 * u); g.fill();
      poly(g, x, y, PUDDLE, u * 1.1, h * 6);
      g.fillStyle = '#1a0620'; g.fill();
      poly(g, x, y, PUDDLE, u, h * 6);
      g.fillStyle = tc('#3a0f4a'); g.fill();
      poly(g, x - 0.03 * u, y - 0.03 * u, PUDDLE_IN, u, h * 6);
      g.fillStyle = tc('#8f2fbd'); g.fill();
      g.fillStyle = ra(255,228,255,0.5 + pulse * 0.45);
      g.beginPath(); g.ellipse(x - 0.12 * u, y - 0.13 * u, 0.1 * u, 0.045 * u, -0.6, 0, TAU); g.fill();
      g.fillStyle = tc('#e9a0ff');
      g.beginPath();
      g.arc(x + 0.15 * u, y + 0.1 * u, 0.04 * u, 0, TAU);
      g.arc(x + 0.06 * u, y + 0.19 * u, 0.028 * u, 0, TAU);
      g.fill();
      break;
    }
  }
}

/** Ajoute un polygone (points relatifs en unités de tuile) au tracé courant, sans beginPath : plusieurs formes, un seul remplissage. */
function addPoly(g: Ctx, x: number, y: number, pts: readonly number[], u: number): void {
  g.moveTo(x + pts[0] * u, y + pts[1] * u);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(x + pts[i] * u, y + pts[i + 1] * u);
  g.closePath();
}
const IRON_A = [-0.3, 0.12, -0.22, -0.18, 0.02, -0.26, 0.2, -0.12, 0.22, 0.14, -0.04, 0.24];
const IRON_A_FACET = [-0.3, 0.12, -0.22, -0.18, 0.02, -0.26, -0.02, 0.02, -0.04, 0.24];
const IRON_A_HI = [-0.22, -0.18, 0.02, -0.26, 0.0, -0.2, -0.18, -0.1];
const IRON_B = [-0.14, 0.1, -0.1, -0.14, 0.1, -0.16, 0.16, 0.05, 0.0, 0.14];
const IRON_B_FACET = [-0.14, 0.1, -0.1, -0.14, 0.1, -0.16, 0.0, 0.0];
const IRON_B_HI = [-0.1, -0.14, 0.1, -0.16, 0.08, -0.11, -0.08, -0.08];
const IRON_C = [-0.1, 0.06, -0.06, -0.1, 0.08, -0.08, 0.1, 0.07];
const IRON_C_FACET = [-0.1, 0.06, -0.06, -0.1, 0.08, -0.08, 0.0, 0.0];
const GOLD_A = [-0.2, 0.08, -0.14, -0.14, 0.02, -0.19, 0.17, -0.1, 0.19, 0.08, 0.05, 0.17, -0.1, 0.15];
const GOLD_A_HI = [-0.14, -0.14, 0.02, -0.19, 0.09, -0.15, -0.02, -0.08, -0.12, -0.04];
const GOLD_B = [-0.11, 0.06, -0.08, -0.09, 0.04, -0.12, 0.12, -0.04, 0.1, 0.08, -0.02, 0.11];
const GOLD_B_HI = [-0.08, -0.09, 0.04, -0.12, 0.07, -0.08, -0.03, -0.04];
const GOLD_C = [-0.09, 0.03, -0.04, -0.08, 0.07, -0.05, 0.08, 0.06, -0.03, 0.08];
const PUDDLE = [-0.4, 0.02, -0.3, -0.2, -0.06, -0.3, 0.2, -0.24, 0.38, -0.04, 0.32, 0.2, 0.08, 0.3, -0.2, 0.26];
const PUDDLE_IN = [-0.28, 0.02, -0.2, -0.14, -0.03, -0.2, 0.14, -0.15, 0.26, -0.02, 0.2, 0.13, 0.05, 0.19, -0.14, 0.16];

// ------------------------------------------------------------------ unités
export function drawAnimal(g: Ctx, type: AnimalId, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const k = type === 'vache' ? 1.35 : 1;
  const c = Math.cos(ang), s = Math.sin(ang);
  const step = Math.sin(t * 7 + x * 3 + y) * 0.04;
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u * k; g.lineCap = 'round';
  g.beginPath();
  for (const [fx, fy] of [[0.14, 0.13], [0.14, -0.13], [-0.14, 0.13], [-0.14, -0.13]] as const) {
    const bx = x + (fx * c - fy * s) * u * k, by = y + (fx * s + fy * c) * u * k;
    const ex = fx + (fy > 0 ? step : -step), ey = fy * 1.75;
    g.moveTo(bx, by);
    g.lineTo(x + (ex * c - ey * s) * u * k, y + (ex * s + ey * c) * u * k);
  }
  g.stroke();
  g.lineWidth = 0.035 * u;
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x, y, 0.26 * u * k, 0.15 * u * k, ang, 0, TAU); g.fill(); g.stroke();
  if (type === 'vache') {
    g.fillStyle = '#4a3c36';
    disc(g, x - c * 0.08 * u, y - s * 0.08 * u, 0.07 * u); g.fill();
  }
  g.fillStyle = shade(col, -0.18);
  disc(g, x + c * 0.27 * u * k, y + s * 0.27 * u * k, 0.1 * u * k); g.fill(); g.stroke();
  g.lineCap = 'butt';
}

/** Ce que la silhouette d'une créature lit de son état : fouisseuse sous terre, mèche de la bombe, numéro (phase de la nuée), Effets réduits. */
export interface EtatCreature { burrow?: boolean; fuse?: number; seed?: number; calm?: boolean; serpent?: EtatSerpent;
  /** scarabée-bombardier : élytres fermés (il se recharge, posé) ; bombe prête sous le ventre ; sans ombre (le lutin la reçoit à part) */
  ferme?: boolean; arme?: boolean; sansOmbre?: boolean;
  /** Reine des tempêtes : résolution, vulnérabilité, genre des éclairs (voir tempeteDessin.ts) */
  tempete?: EtatTempete;
  /** Nuée-mère : ouverture du ventre, avancement du largage, style (voir nueeMereDessin.ts) */
  nuee?: EtatNuee;
  /** Méduse céleste : phase du soin et filaments en action (voir meduseCeleste.ts) */
  celeste?: EtatCeleste;
  /** Noctule : endormie sous le perchoir, force de la nuit, éblouie, qualité (voir noctuleDessin.ts) */
  noctule?: EtatNoctule }

export function drawCreature(g: Ctx, type: CreatureId, x: number, y: number, u: number, ang: number, t: number, col: string, etat?: EtatCreature): void {
  col = te(col);
  if (type === 'fouisseuse') { if (etat?.burrow) drawTerreRetournee(g, x, y, u, ang, t, col); else drawFouisseuse(g, x, y, u, ang, t, col); return; }
  if (type === 'bombe') { drawBombe(g, x, y, u, t, col, etat); return; }
  if (type === 'moucheron') { drawMoucheron(g, x, y, u, ang, t, col, etat?.seed ?? 0); return; }
  if (type === 'broyeur') { drawBroyeur(g, x, y, u, ang, t, col); return; }
  if (type === 'colosse') { drawColosse(g, x, y, u, ang, t, col); return; }
  if (type === 'cracheuse') { drawCracheuse(g, x, y, u, ang, t, col); return; }
  if (type === 'veilleur') { drawVeilleur(g, x, y, u, ang, t, col); return; }
  if (type === 'libellule') { drawLibellule(g, x, y, u, ang, t, col); return; }
  if (type === 'guepe') { drawGuepe(g, x, y, u, ang, t, col); return; }
  if (type === 'leviathan') { drawLeviathan(g, x, y, u, ang, t, col); return; }
  if (type === 'behemoth') { drawBehemoth(g, x, y, u, ang, t, col); return; }
  if (type === 'reine') { drawReine(g, x, y, u, ang, t, col); return; }
  if (type === 'frelon') { drawFrelon(g, x, y, u, ang, t, col); return; }
  if (type === 'portenuee') { drawPorteNuee(g, x, y, u, ang, t, col); return; }
  if (type === 'irisee') { drawIrisee(g, x, y, u, ang, t, col, etat?.sansOmbre === true); return; }
  if (type === 'scarabee') { drawScarabee(g, x, y, u, ang, t, col, etat?.ferme === true, etat?.arme !== false, etat?.sansOmbre === true); return; }
  if (type === 'meduseceleste') { drawMeduseCeleste(g, x, y, u, t, col, etat?.celeste); return; }
  if (type === 'noctule') { drawNoctule(g, x, y, u, ang, t, col, etat?.noctule); return; }
  if (type === 'spore') { drawSpore(g, x, y, u, ang, t, col); return; }
  if (type === 'serpent') { drawSerpent(g, x, y, u, ang, t, col, etat?.serpent); return; }
  if (type === 'kraken') { dessinerIconeKraken(g, x, y, u, ang, t, col); return; }
  if (type === 'tempete') { drawTempete(g, x, y, u, ang, t, col, etat?.tempete); return; }
  if (type === 'nueemere') { drawNueeMere(g, x, y, u, ang, t, col, etat?.nuee); return; }
  const r = 0.23 * u;
  const legs = 3;
  const c = Math.cos(ang), s = Math.sin(ang);
  g.strokeStyle = OUTLINE; g.lineCap = 'round'; g.lineWidth = 0.055 * u;
  g.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < legs; i++) {
      const f = (i / (legs - 1) - 0.5) * 1.5;
      const w = Math.sin(t * 12 + i * 2 + side) * 0.18;
      const ax = f * r, ay = side * r * 0.7;
      const bx = (f + w) * r * 1.25, by = side * r * 1.75;
      g.moveTo(x + ax * c - ay * s, y + ax * s + ay * c);
      g.lineTo(x + bx * c - by * s, y + bx * s + by * c);
    }
  }
  g.stroke();
  g.lineWidth = 0.04 * u;
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x, y, r * 1.1, r * 0.85, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = tc('#ffd0ee');
  const e = r * 0.36;
  disc(g, x + c * r * 0.6 - s * e, y + s * r * 0.6 + c * e, r * 0.16); g.fill();
  disc(g, x + c * r * 0.6 + s * e, y + s * r * 0.6 - c * e, r * 0.16); g.fill();
  g.lineCap = 'butt';
}

/** Cracheuse : gros sac d'acide à l'arrière, petite tête à museau, goutte luisante à la bouche, quatre pattes courtes. */
function drawCracheuse(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // pattes courtes, qui trottinent
  g.strokeStyle = OUTLINE; g.lineWidth = 0.055 * u;
  g.beginPath();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const w = Math.sin(t * 9 + i * 2.4 + side) * 0.06;
      const [ax, ay] = P(0.12 - i * 0.3, side * 0.12), [bx, by] = P(0.14 - i * 0.3 + w, side * 0.3);
      g.moveTo(ax, ay); g.lineTo(bx, by);
    }
  }
  g.stroke();
  g.lineWidth = 0.04 * u;
  // sac d'acide : plus gros que le reste du corps, avec des taches claires
  g.fillStyle = shade(col, -0.12);
  const [sx, sy] = P(-0.12, 0);
  disc(g, sx, sy, 0.24 * u); g.fill(); g.stroke();
  g.fillStyle = '#d6ff6a';
  for (const [fx, fy] of [[-0.18, 0.08], [-0.06, -0.1], [-0.22, -0.07]] as const) { const [qx, qy] = P(fx, fy); disc(g, qx, qy, 0.05 * u); g.fill(); }
  // tête et museau
  g.fillStyle = col;
  const [hx, hy] = P(0.2, 0);
  disc(g, hx, hy, 0.12 * u); g.fill(); g.stroke();
  poly(g, x, y, [0.28, 0.07, 0.42, 0, 0.28, -0.07], u, ang); g.fill(); g.stroke();
  // yeux et goutte qui luit à la bouche
  g.fillStyle = '#1a2a08';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.22, side * 0.07); disc(g, ex, ey, 0.028 * u); g.fill(); }
  g.fillStyle = `rgba(233,255,176,${0.65 + Math.sin(t * 6) * 0.3})`;
  const [dx, dy] = P(0.43, 0);
  disc(g, dx, dy, 0.045 * u); g.fill();
  g.lineCap = 'butt';
}

/** Veilleur : chasseur filiforme en pointe de flèche, longues pattes écartées, crête dorsale et un grand oeil. */
function drawVeilleur(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // longues pattes fines, en éventail
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  g.beginPath();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const w = Math.sin(t * 14 + i * 2.1 + side) * 0.08;
      const [ax, ay] = P(0.18 - i * 0.18, side * 0.06), [bx, by] = P(0.3 - i * 0.26 + w, side * 0.4);
      g.moveTo(ax, ay); g.lineTo(bx, by);
    }
  }
  g.stroke();
  g.lineWidth = 0.04 * u;
  // corps en pointe de flèche
  g.fillStyle = col;
  poly(g, x, y, [0.46, 0, 0.1, 0.13, -0.32, 0.09, -0.4, 0, -0.32, -0.09, 0.1, -0.13], u, ang); g.fill(); g.stroke();
  // crête dorsale
  g.fillStyle = shade(col, -0.25);
  poly(g, x, y, [0.1, 0, -0.08, 0.07, -0.3, 0, -0.08, -0.07], u, ang); g.fill();
  // grand oeil rouge qui guette
  const [ex, ey] = P(0.26, 0);
  g.fillStyle = tc('#fff3fa'); disc(g, ex, ey, 0.065 * u); g.fill();
  g.fillStyle = '#d6203a'; disc(g, ex + c * 0.02 * u, ey + s * 0.02 * u, 0.035 * u); g.fill();
  g.lineCap = 'butt';
}

// ------------------------------------------------------------------ ailes : volantes et méga-bibittes
/**
 * Rayon (en tuiles) de la silhouette de chaque créature, pour les barres de vie, l'anneau de repli
 * et la vue éloignée. t = 0 fige l'animation (Effets réduits) : les ailes restent ouvertes.
 */
export function rayonCreature(type: CreatureId): number {
  switch (type) {
    case 'serpent': return 2.4;
    case 'tempete': return 2.5;
    case 'nueemere': return 4.4;
    case 'kraken': return 2.6;
    case 'portenuee': return 2.6;
    case 'leviathan': return 2.2;
    case 'frelon': return 0.5;
    case 'irisee': return 0.42;
    case 'scarabee': return 0.62;
    case 'meduseceleste': return 0.62;
    case 'noctule': return RAYON_NOCTULE;
    case 'reine': return 2.0;
    case 'behemoth': return 1.5;
    case 'colosse': return 1.1;
    case 'broyeur': return 0.5;
    case 'libellule': case 'guepe': return 0.4;
    case 'bombe': return 0.36;
    case 'moucheron': return 0.12;
    case 'spore': return 0.16;
    default: return 0.3;
  }
}

/** Spore de l'Arbre-monde : une graine lumineuse avec deux petites ailes qui battent ; t = 0 fige les ailes ouvertes. */
function drawSpore(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const bat = t === 0 ? 0 : Math.sin(t * 26 + x * 3);
  g.fillStyle = ra(255, 170, 230, 0.35);
  disc(g, x, y, 0.2 * u); g.fill();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.02 * u;
  for (const side of [-1, 1]) aile(g, x, y, ang + side * (1.35 + bat * 0.25), 0.22 * u, 0.055 * u, 'rgba(255,236,250,0.65)');
  g.fillStyle = col;
  disc(g, x, y, 0.07 * u); g.fill(); g.stroke();
  g.fillStyle = tc('#fff0fa');
  disc(g, x - 0.015 * u, y - 0.02 * u, 0.025 * u); g.fill();
}

/** Aile translucide : ellipse dont la base est en (x, y), tournée de `rot`, longueur L, largeur W. */
function aile(g: Ctx, x: number, y: number, rot: number, L: number, W: number, fill: string): void {
  g.save();
  g.translate(x, y); g.rotate(rot);
  g.fillStyle = fill;
  g.beginPath(); g.ellipse(L / 2, 0, L / 2, W, 0, 0, TAU); g.fill(); g.stroke();
  g.restore();
}

/** Ombre portée d'un volant : petite, décalée vers le bas à droite, comme loin sous l'insecte. */
function ombreVolant(g: Ctx, x: number, y: number, rx: number, ry: number, dx: number, dy: number): void {
  g.fillStyle = 'rgba(8,4,10,0.3)';
  g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, 0, 0, TAU); g.fill();
}

/** Libellule : corps long et mince, deux paires d'ailes de verre en croix qui vibrent, grands yeux. */
function drawLibellule(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  ombreVolant(g, x, y, 0.32 * u, 0.09 * u, 0.22 * u, 0.46 * u);
  // ailes : deux paires, qui battent vite (t = 0 : immobiles, ouvertes)
  const flap = t === 0 ? 0 : Math.sin(t * 38);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.025 * u;
  for (const side of [-1, 1]) {
    const open = 1.25 + flap * 0.28;
    const [ax, ay] = P(0.12, side * 0.04), [bx, by] = P(-0.04, side * 0.04);
    aile(g, ax, ay, ang + side * (open - 0.35), 0.5 * u, 0.075 * u, 'rgba(190,255,248,0.5)');
    aile(g, bx, by, ang + side * (open + 0.3 - flap * 0.1), 0.46 * u, 0.07 * u, 'rgba(160,240,235,0.45)');
  }
  // abdomen long et fin, anneaux sombres
  g.lineWidth = 0.035 * u;
  g.fillStyle = col;
  const [qx, qy] = P(-0.2, 0);
  g.beginPath(); g.ellipse(qx, qy, 0.34 * u, 0.055 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.03 * u;
  g.beginPath();
  for (const f of [-0.08, -0.2, -0.32, -0.44]) { const [a1, b1] = P(f, -0.05), [a2, b2] = P(f, 0.05); g.moveTo(a1, b1); g.lineTo(a2, b2); }
  g.stroke();
  // thorax, tête et deux gros yeux
  g.strokeStyle = OUTLINE; g.lineWidth = 0.035 * u;
  g.fillStyle = shade(col, -0.2);
  const [tx, ty] = P(0.1, 0); disc(g, tx, ty, 0.085 * u); g.fill(); g.stroke();
  g.fillStyle = col;
  const [hx, hy] = P(0.22, 0); disc(g, hx, hy, 0.075 * u); g.fill(); g.stroke();
  g.fillStyle = '#e8fffb';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.25, side * 0.065); disc(g, ex, ey, 0.05 * u); g.fill(); }
  g.fillStyle = '#0e5a52';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.265, side * 0.065); disc(g, ex, ey, 0.024 * u); g.fill(); }
  g.lineCap = 'butt';
}

/** Guêpe cracheuse : abdomen rayé jaune et noir terminé en dard, ailes courtes qui bourdonnent, goutte d'acide à la bouche. */
function drawGuepe(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  ombreVolant(g, x, y, 0.26 * u, 0.1 * u, 0.2 * u, 0.44 * u);
  const flap = t === 0 ? 0 : Math.sin(t * 46);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.025 * u;
  for (const side of [-1, 1]) {
    const [ax, ay] = P(0.04, side * 0.07);
    aile(g, ax, ay, ang + side * (1.05 + flap * 0.35), 0.36 * u, 0.1 * u, 'rgba(255,248,200,0.55)');
  }
  // dard
  g.fillStyle = '#2a1c06'; g.lineWidth = 0.03 * u;
  poly(g, x, y, [-0.3, 0.04, -0.46, 0, -0.3, -0.04], u, ang); g.fill(); g.stroke();
  // abdomen rayé (les rayures sont rognées par l'ellipse)
  const [qx, qy] = P(-0.12, 0);
  g.save();
  g.beginPath(); g.ellipse(qx, qy, 0.22 * u, 0.14 * u, ang, 0, TAU); g.clip();
  g.fillStyle = col; g.fillRect(x - u, y - u, 2 * u, 2 * u);
  g.fillStyle = '#2a1c06';
  for (const f of [-0.06, -0.18, -0.3]) { poly(g, x, y, [f + 0.04, -0.2, f - 0.02, -0.2, f - 0.02, 0.2, f + 0.04, 0.2], u, ang); g.fill(); }
  g.restore();
  g.lineWidth = 0.04 * u; g.strokeStyle = OUTLINE;
  g.beginPath(); g.ellipse(qx, qy, 0.22 * u, 0.14 * u, ang, 0, TAU); g.stroke();
  // thorax sombre, tête et yeux
  g.fillStyle = '#3a2808';
  const [tx, ty] = P(0.1, 0); disc(g, tx, ty, 0.1 * u); g.fill(); g.stroke();
  g.fillStyle = col;
  const [hx, hy] = P(0.23, 0); disc(g, hx, hy, 0.085 * u); g.fill(); g.stroke();
  g.fillStyle = '#1a2a08';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.26, side * 0.06); disc(g, ex, ey, 0.032 * u); g.fill(); }
  g.fillStyle = `rgba(190,255,110,${0.7 + (t === 0 ? 0 : Math.sin(t * 6) * 0.25)})`;
  const [dx, dy] = P(0.33, 0); disc(g, dx, dy, 0.045 * u); g.fill();
  g.lineCap = 'butt';
}

/** Frelon de siège : gros corps cuirassé orange à anneaux sombres, tête rouge brique et deux fortes mandibules, ailes courtes et rapides, dard. */
function drawFrelon(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  ombreVolant(g, x, y, 0.36 * u, 0.13 * u, 0.24 * u, 0.5 * u);
  const flap = t === 0 ? 0 : Math.sin(t * 34);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.03 * u;
  for (const side of [-1, 1]) {
    const [ax, ay] = P(0.02, side * 0.1);
    aile(g, ax, ay, ang + side * (1.15 + flap * 0.32), 0.5 * u, 0.13 * u, 'rgba(255,225,180,0.55)');
  }
  // dard épais
  g.fillStyle = '#2a1206'; g.lineWidth = 0.035 * u;
  poly(g, x, y, [-0.36, 0.06, -0.58, 0, -0.36, -0.06], u, ang); g.fill(); g.stroke();
  // abdomen annelé
  const [qx, qy] = P(-0.16, 0);
  g.save();
  g.beginPath(); g.ellipse(qx, qy, 0.3 * u, 0.2 * u, ang, 0, TAU); g.clip();
  g.fillStyle = col; g.fillRect(x - u, y - u, 2 * u, 2 * u);
  g.fillStyle = '#2a1206';
  for (const f of [-0.04, -0.2, -0.36]) { poly(g, x, y, [f + 0.05, -0.3, f - 0.02, -0.3, f - 0.02, 0.3, f + 0.05, 0.3], u, ang); g.fill(); }
  g.restore();
  g.lineWidth = 0.05 * u; g.strokeStyle = OUTLINE;
  g.beginPath(); g.ellipse(qx, qy, 0.3 * u, 0.2 * u, ang, 0, TAU); g.stroke();
  // thorax large, tête brique, mandibules et yeux
  g.fillStyle = shade(col, -0.45);
  const [tx, ty] = P(0.14, 0); disc(g, tx, ty, 0.14 * u); g.fill(); g.stroke();
  g.fillStyle = '#9a3a1c';
  const [hx, hy] = P(0.32, 0); disc(g, hx, hy, 0.12 * u); g.fill(); g.stroke();
  g.fillStyle = '#f2e6c8'; g.lineWidth = 0.035 * u;
  for (const side of [-1, 1]) { poly(g, x, y, [0.38, side * 0.04, 0.58, side * 0.14, 0.46, side * 0.02], u, ang); g.fill(); g.stroke(); }
  g.fillStyle = '#140804';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.35, side * 0.09); disc(g, ex, ey, 0.04 * u); g.fill(); }
  g.lineCap = 'butt';
}

/** Pulsation (rad/s) du battement d'ailes de la libellule irisée et du scarabée : les lutins en échantillonnent la période. */
export const BATTEMENT_IRISEE = 46;
export const BATTEMENT_SCARABEE = 30;
/** Ombre portée d'un volant de l'escadrille, hors lutin (elle ne tourne pas avec lui). */
export function ombreEscadrille(g: Ctx, type: CreatureId, x: number, y: number): void {
  if (type === 'scarabee') ombreVolant(g, x, y, 0.5, 0.28, 0.3, 0.7);
  else ombreVolant(g, x, y, 0.3, 0.07, 0.2, 0.46);
}

/**
 * Libellule irisée : éclaireuse fine à quatre ailes translucides aux reflets changeants (bleu, violet, vert, ambre) qui vibrent,
 * abdomen segmenté en perles, thorax, petite tête à grands yeux d'indigo et antennes. t = 0 fige les ailes ouvertes (Effets réduits).
 */
function drawIrisee(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, sansOmbre: boolean): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (!sansOmbre) ombreVolant(g, x, y, 0.3 * u, 0.07 * u, 0.2 * u, 0.46 * u);
  const flap = t === 0 ? 0 : Math.sin(t * BATTEMENT_IRISEE);
  const flap2 = t === 0 ? 0 : Math.sin(t * BATTEMENT_IRISEE + 1.6);
  g.strokeStyle = 'rgba(23,10,24,0.5)'; g.lineWidth = 0.016 * u;
  for (const side of [-1, 1]) {
    // paire avant, puis paire arrière : un fond bleu et un reflet violet ou ambre par-dessus
    const [ax, ay] = P(0.1, side * 0.03), [bx, by] = P(-0.02, side * 0.03);
    const oa = ang + side * (1.15 + flap * 0.3), ob = ang + side * (1.6 + flap2 * 0.26);
    aile(g, ax, ay, oa, 0.64 * u, 0.075 * u, 'rgba(140,210,255,0.5)');
    aile(g, ax, ay, oa + side * 0.04, 0.5 * u, 0.045 * u, 'rgba(236,170,255,0.4)');
    aile(g, bx, by, ob, 0.6 * u, 0.07 * u, 'rgba(150,255,220,0.46)');
    aile(g, bx, by, ob - side * 0.04, 0.46 * u, 0.04 * u, 'rgba(255,214,150,0.38)');
  }
  // abdomen : sept perles de plus en plus fines, une sur deux plus sombre
  g.strokeStyle = OUTLINE; g.lineWidth = 0.028 * u;
  for (let i = 0; i < 7; i++) {
    const [qx, qy] = P(-0.1 - i * 0.078, 0);
    g.fillStyle = i % 2 === 0 ? col : shade(col, -0.4);
    disc(g, qx, qy, (0.05 - i * 0.003) * u); g.fill(); g.stroke();
  }
  // thorax, tête, yeux indigo à reflet clair, antennes
  g.fillStyle = shade(col, -0.18);
  const [tx, ty] = P(0.08, 0); disc(g, tx, ty, 0.078 * u); g.fill(); g.stroke();
  g.fillStyle = col;
  const [hx, hy] = P(0.2, 0); disc(g, hx, hy, 0.062 * u); g.fill(); g.stroke();
  g.fillStyle = '#4d3ad8';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.23, side * 0.062); disc(g, ex, ey, 0.046 * u); g.fill(); }
  g.fillStyle = '#d6f4ff';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.245, side * 0.07); disc(g, ex, ey, 0.016 * u); g.fill(); }
  g.strokeStyle = OUTLINE; g.lineWidth = 0.014 * u;
  g.beginPath();
  for (const side of [-1, 1]) { const [a1, b1] = P(0.26, side * 0.02), [a2, b2] = P(0.36, side * 0.08); g.moveTo(a1, b1); g.lineTo(a2, b2); }
  g.stroke();
  g.lineCap = 'butt';
}

/**
 * Scarabée-bombardier : gros coléoptère vu de dessus. `ferme` : carapace bombée close, joint médian et reflets (posé, il se recharge) ;
 * sinon les deux élytres s'écartent et les ailes de dessous vibrent (il vole). `arme` : la bombe d'acide, verte et luisante, pend sous l'abdomen.
 * t = 0 fige les ailes ouvertes et la lueur (Effets réduits).
 */
function drawScarabee(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, ferme: boolean, arme: boolean, sansOmbre: boolean): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (!sansOmbre) ombreVolant(g, x, y, 0.5 * u, 0.28 * u, 0.3 * u, 0.7 * u);
  const flap = t === 0 ? 0 : Math.sin(t * BATTEMENT_SCARABEE);
  // pattes : six traits courts de chaque côté du thorax
  g.strokeStyle = OUTLINE; g.lineWidth = 0.045 * u;
  g.beginPath();
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const w = ferme || t === 0 ? 0 : Math.sin(t * 9 + i * 2 + side) * 0.04;
    const [a1, b1] = P(0.16 - i * 0.16, side * 0.14), [a2, b2] = P(0.24 - i * 0.2 + w, side * 0.4);
    g.moveTo(a1, b1); g.lineTo(a2, b2);
  }
  g.stroke();
  if (!ferme) {
    // ailes de dessous : grandes, claires, elles vibrent sous les élytres
    g.lineWidth = 0.025 * u; g.strokeStyle = 'rgba(23,10,24,0.55)';
    for (const side of [-1, 1]) {
      const [ax, ay] = P(-0.02, side * 0.14);
      aile(g, ax, ay, ang + side * (1.0 + flap * 0.34), 0.98 * u, 0.17 * u, 'rgba(226,255,196,0.45)');
      aile(g, ax, ay, ang + side * (1.0 + flap * 0.34 + 0.06), 0.7 * u, 0.09 * u, 'rgba(255,226,170,0.3)');
    }
  }
  if (arme && !ferme) {
    // bombe d'acide pendue sous l'abdomen : lueur, boule verte et reflet
    const p = t === 0 ? 0.5 : 0.5 + Math.sin(t * 5) * 0.5;
    const [bx, by] = P(-0.38, 0);
    g.fillStyle = `rgba(150,255,80,${0.2 + p * 0.1})`; disc(g, bx, by, 0.2 * u); g.fill();
    g.fillStyle = '#7ee02e'; g.strokeStyle = OUTLINE; g.lineWidth = 0.03 * u; disc(g, bx, by, 0.12 * u); g.fill(); g.stroke();
    g.fillStyle = 'rgba(230,255,190,0.85)'; const [rx, ry] = P(-0.34, -0.04); disc(g, rx, ry, 0.035 * u); g.fill();
  }
  // abdomen
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  const [qx, qy] = P(-0.14, 0);
  g.fillStyle = shade(col, -0.35);
  g.beginPath(); g.ellipse(qx, qy, 0.36 * u, 0.27 * u, ang, 0, TAU); g.fill(); g.stroke();
  if (ferme) {
    // carapace bombée close : coque large, joint médian, deux reflets clairs
    g.fillStyle = col;
    const [kx, ky] = P(-0.12, 0);
    g.beginPath(); g.ellipse(kx, ky, 0.44 * u, 0.34 * u, ang, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = shade(col, -0.5); g.lineWidth = 0.03 * u;
    g.beginPath(); const [j1x, j1y] = P(-0.54, 0), [j2x, j2y] = P(0.26, 0); g.moveTo(j1x, j1y); g.lineTo(j2x, j2y); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.28)';
    for (const side of [-1, 1]) { const [hx, hy] = P(-0.2, side * 0.17); g.beginPath(); g.ellipse(hx, hy, 0.14 * u, 0.06 * u, ang + side * 0.25, 0, TAU); g.fill(); }
  } else {
    // élytres écartés : deux coques allongées qui s'ouvrent vers l'extérieur
    g.strokeStyle = OUTLINE; g.lineWidth = 0.045 * u;
    for (const side of [-1, 1]) {
      const [ex, ey] = P(0.02, side * 0.1);
      g.save(); g.translate(ex, ey); g.rotate(ang + side * (0.72 + flap * 0.05));
      g.fillStyle = col;
      g.beginPath(); g.ellipse(-0.24 * u, 0, 0.3 * u, 0.15 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.26)';
      g.beginPath(); g.ellipse(-0.2 * u, -side * 0.04 * u, 0.15 * u, 0.04 * u, 0, 0, TAU); g.fill();
      g.restore();
    }
  }
  // pronotum, tête cornue, yeux
  g.strokeStyle = OUTLINE; g.lineWidth = 0.045 * u;
  g.fillStyle = shade(col, -0.22);
  const [tx, ty] = P(0.14, 0); g.beginPath(); g.ellipse(tx, ty, 0.17 * u, 0.2 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = shade(col, -0.5);
  const [hx, hy] = P(0.33, 0); disc(g, hx, hy, 0.1 * u); g.fill(); g.stroke();
  poly(g, x, y, [0.38, 0.04, 0.58, 0.0, 0.38, -0.04], u, ang); g.fill(); g.stroke();
  g.fillStyle = '#d8ff7a';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.37, side * 0.075); disc(g, ex, ey, 0.028 * u); g.fill(); }
  g.lineCap = 'butt';
}

/**
 * Porte-nuée : porte-avions vivant. Énorme coque ovale cuirassée vue de dessus, deux paires d'ailes de verre immenses
 * qui battent lentement, pont d'envol central avec trois soutes qui luisent, tête minuscule et queue en gouvernail.
 * Ombre portée au sol très large, décalée. t = 0 fige les ailes (ouvertes) et le halo (Effets réduits).
 */
function drawPorteNuee(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  aura(g, x, y, 2.8 * u, t, '255,170,70');
  // ombre portée au sol : ovale sombre très décalé, il flotte haut ; il respire avec les ailes
  const flap = t === 0 ? 0.25 : Math.sin(t * 2.1);
  g.fillStyle = 'rgba(8,4,10,0.34)';
  g.beginPath(); g.ellipse(x + 0.7 * u, y + 2.0 * u, (2.3 - flap * 0.1) * u, 0.62 * u, 0, 0, TAU); g.fill();
  // deux paires d'ailes de verre : battement lent et ample
  g.strokeStyle = OUTLINE; g.lineWidth = 0.06 * u;
  for (const side of [-1, 1]) {
    const [ax, ay] = P(0.6, side * 0.45), [bx, by] = P(-0.35, side * 0.5);
    aile(g, ax, ay, ang + side * (1.2 + flap * 0.28), 2.5 * u, 0.42 * u, 'rgba(255,236,196,0.5)');
    aile(g, bx, by, ang + side * (1.55 + flap * 0.22), 2.2 * u, 0.38 * u, 'rgba(255,224,170,0.45)');
  }
  // gouvernail de queue
  g.fillStyle = shade(col, -0.3);
  poly(g, x, y, [-1.3, 0.28, -2.15, 0.08, -2.4, 0, -2.15, -0.08, -1.3, -0.28], u, ang); g.fill(); g.stroke();
  // coque : grande ellipse cuirassée, flancs plus clairs
  g.fillStyle = col;
  const [bx, by] = P(-0.05, 0);
  g.beginPath(); g.ellipse(bx, by, 1.5 * u, 0.78 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = shade(col, -0.22);
  g.beginPath(); g.ellipse(bx, by, 1.2 * u, 0.52 * u, ang, 0, TAU); g.fill();
  // pont d'envol : bande sombre avec trois soutes qui luisent (là d'où sortent les libellules)
  g.fillStyle = '#3a1c0a';
  poly(g, x, y, [-0.95, -0.17, 0.85, -0.17, 0.85, 0.17, -0.95, 0.17], u, ang); g.fill(); g.stroke();
  const lueur = 0.6 + (t === 0 ? 0 : Math.sin(t * 3) * 0.3);
  g.fillStyle = `rgba(255,214,120,${lueur})`; g.lineWidth = 0.04 * u;
  for (const f of [-0.6, -0.05, 0.5]) { const [hx, hy] = P(f, 0); g.beginPath(); g.ellipse(hx, hy, 0.17 * u, 0.1 * u, ang, 0, TAU); g.fill(); g.stroke(); }
  // côtes sur les flancs
  g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.05 * u;
  g.beginPath();
  for (const f of [-0.9, -0.45, 0.05, 0.55, 1.0]) for (const side of [-1, 1]) { const [a1, b1] = P(f, side * 0.22), [a2, b2] = P(f - 0.08, side * 0.62); g.moveTo(a1, b1); g.lineTo(a2, b2); }
  g.stroke();
  // petite tête à l'avant : deux yeux rouges et deux antennes
  g.strokeStyle = OUTLINE; g.lineWidth = 0.06 * u; g.fillStyle = shade(col, -0.1);
  const [hx2, hy2] = P(1.55, 0); disc(g, hx2, hy2, 0.3 * u); g.fill(); g.stroke();
  g.fillStyle = '#ff5a3c';
  for (const side of [-1, 1]) { const [ex, ey] = P(1.68, side * 0.15); disc(g, ex, ey, 0.07 * u); g.fill(); }
  g.beginPath();
  for (const side of [-1, 1]) { const [a1, b1] = P(1.75, side * 0.1), [a2, b2] = P(2.2, side * 0.4); g.moveTo(a1, b1); g.lineTo(a2, b2); }
  g.stroke();
  g.lineCap = 'butt';
}

// ------------------------------------------------------------------ terriers et nuée
/** Fouisseuse hors de terre : corps râblé de taupe, museau rose, deux larges pelles à l'avant qui griffent le sol. */
function drawFouisseuse(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // pattes arrière courtes
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  g.beginPath();
  for (const side of [-1, 1]) {
    const w = Math.sin(t * 11 + side) * 0.05;
    const [ax, ay] = P(-0.12, side * 0.14), [bx, by] = P(-0.2 + w, side * 0.3);
    g.moveTo(ax, ay); g.lineTo(bx, by);
  }
  g.stroke();
  g.lineWidth = 0.04 * u;
  // corps rond et trapu
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x - c * 0.04 * u, y - s * 0.04 * u, 0.3 * u, 0.2 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = shade(col, -0.25);
  poly(g, x, y, [-0.1, 0, -0.22, 0.08, -0.34, 0, -0.22, -0.08], u, ang); g.fill();
  // pelles : deux grandes griffes pâles qui s'ouvrent et se ferment
  const dig = t === 0 ? 0 : Math.sin(t * 10);
  g.fillStyle = '#f0dcb4';
  for (const side of [-1, 1]) {
    const open = 0.2 + (side === 1 ? dig : -dig) * 0.07;
    poly(g, x, y, [0.2, side * 0.12, 0.48, side * (open + 0.1), 0.42, side * (open - 0.03), 0.3, side * 0.06], u, ang); g.fill(); g.stroke();
  }
  // museau rose et petits yeux
  g.fillStyle = tc('#ff9fb0');
  const [mx, my] = P(0.3, 0); disc(g, mx, my, 0.06 * u); g.fill(); g.stroke();
  g.fillStyle = '#170a18';
  for (const side of [-1, 1]) { const [ex, ey] = P(0.16, side * 0.09); disc(g, ex, ey, 0.025 * u); g.fill(); }
  g.lineCap = 'butt';
}

/** Fouisseuse sous terre : taupinière qui avance, motte sombre cerclée de la couleur de l'amie, traînée de terre retournée derrière. */
function drawTerreRetournee(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  // traînée : mottes de plus en plus petites et pâles, qui tremblent un peu (figées en Effets réduits)
  for (let i = 5; i >= 1; i--) {
    const wob = t === 0 ? 0 : Math.sin(t * 9 + i * 1.7) * 0.03;
    const [qx, qy] = P(-0.2 - i * 0.22, wob * (i % 2 ? 1 : -1));
    g.fillStyle = `rgba(176,128,76,${0.95 - i * 0.14})`;
    g.beginPath(); g.ellipse(qx, qy, (0.17 - i * 0.012) * u, (0.12 - i * 0.009) * u, ang, 0, TAU); g.fill();
    g.fillStyle = `rgba(70,44,22,${0.8 - i * 0.12})`;
    const [rx, ry] = P(-0.2 - i * 0.22 + 0.05, 0.12 * (i % 2 ? 1 : -1));
    disc(g, rx, ry, 0.045 * u); g.fill();
  }
  // motte
  g.strokeStyle = col; g.lineWidth = 0.05 * u;
  g.fillStyle = '#8a5e32';
  g.beginPath(); g.ellipse(x, y, 0.32 * u, 0.22 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#b08040';
  const [mx, my] = P(0.04, 0);
  g.beginPath(); g.ellipse(mx, my, 0.18 * u, 0.1 * u, ang, 0, TAU); g.fill();
  // mottes projetées autour, qui sautent
  g.fillStyle = '#4a2f16';
  const hop = t === 0 ? 0 : Math.abs(Math.sin(t * 8));
  for (const [fx, fy] of [[0.16, 0.2], [-0.04, -0.22], [0.24, -0.14]] as const) { const [qx, qy] = P(fx, fy); disc(g, qx, qy - hop * 0.06 * u, 0.04 * u); g.fill(); }
  // pointe d'une griffe qui dépasse
  g.fillStyle = '#f0dcb4'; g.strokeStyle = OUTLINE; g.lineWidth = 0.025 * u;
  poly(g, x, y, [0.26, 0.04, 0.4, 0, 0.26, -0.04], u, ang); g.fill(); g.stroke();
}

/**
 * Bombe vivante : sac gonflé et luisant sur quatre petites pattes, mèche au sommet. Elle pulse ; la mèche allumée la
 * fait enfler et clignoter de plus en plus vite (en Effets réduits : pas de pulsation, mais elle reste rouge et enflée).
 */
function drawBombe(g: Ctx, x: number, y: number, u: number, t: number, col: string, etat?: EtatCreature): void {
  const fuse = etat?.fuse;
  const lit = fuse !== undefined;
  const calm = etat?.calm === true || t === 0;
  const k = lit ? 1.12 + (1 - Math.min(1, Math.max(0, (fuse as number) / 20))) * 0.3 : 1;
  const pulse = calm ? 1 : 1 + Math.sin(t * (lit ? 22 : 5)) * (lit ? 0.07 : 0.05);
  const r = 0.3 * u * k * pulse;
  g.lineJoin = 'round'; g.lineCap = 'round';
  // pattes qui trottinent
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  g.beginPath();
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
    const w = calm ? 0 : Math.sin(t * 12 + i * 2 + side) * 0.05;
    g.moveTo(x + (i ? 0.1 : -0.1) * u, y + side * 0.18 * u);
    g.lineTo(x + ((i ? 0.14 : -0.14) + w) * u, y + side * 0.36 * u);
  }
  g.stroke();
  // sac : clignote entre la couleur de l'amie et un rouge brûlant quand la mèche est allumée
  const blink = lit && (calm || Math.floor((fuse as number) / 3) % 2 === 0);
  g.lineWidth = 0.045 * u;
  g.fillStyle = blink ? '#ff5a3c' : col;
  disc(g, x, y, r); g.fill(); g.stroke();
  if (lit) { g.strokeStyle = '#fff3a0'; g.lineWidth = 0.035 * u; disc(g, x, y, r * 0.86); g.stroke(); }
  // veines et reflet
  g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.03 * u;
  g.beginPath();
  g.moveTo(x - r * 0.5, y + r * 0.1); g.quadraticCurveTo(x - r * 0.1, y + r * 0.4, x + r * 0.4, y + r * 0.3);
  g.moveTo(x + r * 0.2, y - r * 0.5); g.quadraticCurveTo(x + r * 0.5, y - r * 0.1, x + r * 0.3, y + r * 0.1);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  disc(g, x - r * 0.35, y - r * 0.38, r * 0.17); g.fill();
  // mèche : tige et étincelle
  g.strokeStyle = OUTLINE; g.lineWidth = 0.04 * u;
  g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x + 0.06 * u, y - r - 0.1 * u, x + 0.02 * u, y - r - 0.17 * u); g.stroke();
  g.fillStyle = lit ? '#fff3a0' : '#ffb04a';
  disc(g, x + 0.02 * u, y - r - 0.18 * u, (lit ? 0.06 : 0.04) * u * (calm ? 1 : 1 + Math.sin(t * 30) * 0.3)); g.fill();
  g.lineCap = 'butt';
}

/** Moucheron : un point et deux ailes minuscules ; chacun tourbillonne sur un petit cercle propre (figé en Effets réduits), d'où le nuage. */
function drawMoucheron(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, seed: number): void {
  const ph = seed * 2.399963;
  const ox = t === 0 ? Math.cos(ph) * 0.07 : Math.cos(t * 9 + ph) * 0.1 + Math.sin(t * 5 + ph * 2) * 0.04;
  const oy = t === 0 ? Math.sin(ph) * 0.07 : Math.sin(t * 11 + ph * 1.7) * 0.1;
  const X = x + ox * u, Y = y + oy * u;
  ombreVolant(g, X, Y, 0.06 * u, 0.025 * u, 0.1 * u, 0.3 * u);
  const flap = t === 0 ? 0 : Math.sin(t * 60 + ph);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.012 * u;
  for (const side of [-1, 1]) aile(g, X, Y, ang + side * (1.3 + flap * 0.4), 0.15 * u, 0.04 * u, 'rgba(235,245,255,0.6)');
  g.lineWidth = 0.02 * u;
  g.fillStyle = col;
  g.beginPath(); g.ellipse(X, Y, 0.075 * u, 0.045 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#170a18';
  disc(g, X + Math.cos(ang) * 0.05 * u, Y + Math.sin(ang) * 0.05 * u, 0.02 * u); g.fill();
}

/** Halo d'une méga-bibitte : cercle lumineux qui respire (fixe en Effets réduits). */
function aura(g: Ctx, x: number, y: number, r: number, t: number, rgb: string): void {
  const p = t === 0 ? 0.5 : 0.5 + Math.sin(t * 2) * 0.5;
  // trois disques emboîtés, de plus en plus clairs vers le centre (pas de dégradé : plus léger à tracer)
  for (let i = 0; i < 3; i++) {
    g.fillStyle = `rgba(${rgb},${0.07 + p * 0.03})`;
    g.beginPath(); g.arc(x, y, r * (1.1 + p * 0.08 - i * 0.28), 0, TAU); g.fill();
  }
}

/** Léviathan ailé : raie géante aux ailes de membrane nervurée, tête cornue, sac d'acide qui luit, halo turquoise et ombre immense. */
function drawLeviathan(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  aura(g, x, y, 2.6 * u, t, '60,255,215');
  // ombre portée, très décalée : il est haut dans le ciel
  g.fillStyle = 'rgba(8,4,10,0.3)';
  g.beginPath(); g.ellipse(x + 0.9 * u, y + 1.7 * u, 1.9 * u, 0.5 * u, 0, 0, TAU); g.fill();
  // ailes : battement lent et ample (t = 0 : ouvertes)
  const flap = t === 0 ? 0.3 : Math.sin(t * 1.7);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * u;
  for (const side of [-1, 1]) {
    const lift = 1.95 - 0.35 * flap, back = -0.5 - 0.25 * flap;
    const pts: [number, number][] = [[0.55, side * 0.3], [0.2, side * 1.1], [back + 0.35, side * lift], [back - 0.25, side * (lift - 0.35)], [back - 0.6, side * (lift - 0.1)],
      [back - 0.95, side * (lift - 0.7)], [-0.85, side * 0.5]];
    g.fillStyle = shade(col, -0.18);
    g.beginPath();
    pts.forEach(([fx, fy], i) => { const [px, py] = P(fx, fy); if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); });
    g.closePath(); g.fill(); g.stroke();
    // nervures claires
    g.strokeStyle = shade(col, 0.4); g.lineWidth = 0.035 * u;
    g.beginPath();
    for (const [fx, fy] of [[back + 0.35, side * lift], [back - 0.25, side * (lift - 0.35)], [back - 0.6, side * (lift - 0.1)]] as const) {
      const [a1, b1] = P(0.3, side * 0.35), [a2, b2] = P(fx, fy); g.moveTo(a1, b1); g.lineTo(a2, b2);
    }
    g.stroke();
    g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * u;
  }
  // queue effilée
  g.fillStyle = shade(col, -0.25);
  const sway = t === 0 ? 0 : Math.sin(t * 2.2) * 0.2;
  poly(g, x, y, [-0.7, 0.2, -2.0, sway + 0.04, -2.35, sway, -2.0, sway - 0.04, -0.7, -0.2], u, ang); g.fill(); g.stroke();
  // corps
  g.fillStyle = col;
  const [bx, by] = P(0.05, 0);
  g.beginPath(); g.ellipse(bx, by, 1.15 * u, 0.5 * u, ang, 0, TAU); g.fill(); g.stroke();
  // côtes
  g.strokeStyle = shade(col, -0.4); g.lineWidth = 0.05 * u;
  g.beginPath();
  for (const f of [-0.5, -0.15, 0.2, 0.55]) { const w = 0.4 * Math.sqrt(Math.max(0, 1 - (f / 1.1) * (f / 1.1))); const [a1, b1] = P(f, -w), [a2, b2] = P(f, w); g.moveTo(a1, b1); g.lineTo(a2, b2); }
  g.stroke();
  // sac d'acide qui luit sous le ventre
  const glow = 0.7 + (t === 0 ? 0 : Math.sin(t * 3) * 0.3);
  g.fillStyle = `rgba(170,255,90,${glow})`; g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  const [sx, sy] = P(-0.2, 0); disc(g, sx, sy, 0.27 * u); g.fill(); g.stroke();
  g.fillStyle = 'rgba(240,255,200,0.7)';
  const [hx2, hy2] = P(-0.27, -0.08); disc(g, hx2, hy2, 0.07 * u); g.fill();
  // tête cornue et yeux
  g.fillStyle = shade(col, -0.1); g.strokeStyle = OUTLINE; g.lineWidth = 0.06 * u;
  const [hx, hy] = P(1.2, 0); disc(g, hx, hy, 0.36 * u); g.fill(); g.stroke();
  g.fillStyle = '#e8fff6';
  for (const side of [-1, 1]) { poly(g, x, y, [1.25, side * 0.22, 1.8, side * 0.55, 1.45, side * 0.1], u, ang); g.fill(); g.stroke(); }
  g.fillStyle = '#ff5a3c';
  for (const side of [-1, 1]) { const [ex, ey] = P(1.32, side * 0.17); disc(g, ex, ey, 0.07 * u); g.fill(); }
  g.lineCap = 'butt';
}

/** Béhémoth : bête cuirassée à quatre piliers, dos hérissé de pointes, tête de bélier à deux grandes cornes, halo violet. */
function drawBehemoth(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  aura(g, x, y, 2.0 * u, t, '190,90,255');
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.beginPath(); g.ellipse(x + 0.12 * u, y + 0.2 * u, 1.35 * u, 1.0 * u, ang, 0, TAU); g.fill();
  // quatre piliers : ils se plantent à tour de rôle
  const st = t === 0 ? 0 : Math.sin(t * 1.8) * 0.16;
  for (let i = 0; i < 2; i++) {
    for (const side of [-1, 1]) {
      const o = (i === 0 ? st : -st) * side;
      const fx = 0.55 - i * 0.95;
      const [ax, ay] = P(fx, side * 0.5), [bx, by] = P(fx + o, side * 1.0);
      g.strokeStyle = OUTLINE; g.lineWidth = 0.4 * u;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      g.strokeStyle = shade(col, -0.05); g.lineWidth = 0.26 * u;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    }
  }
  // queue en massue
  g.fillStyle = shade(col, -0.2); g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * u;
  poly(g, x, y, [-1.0, 0.16, -1.65, 0.1, -1.65, -0.1, -1.0, -0.16], u, ang); g.fill(); g.stroke();
  const [mx, my] = P(-1.8, 0); disc(g, mx, my, 0.26 * u); g.fill(); g.stroke();
  // carapace
  g.fillStyle = col;
  const [bx, by] = P(-0.05, 0);
  g.beginPath(); g.ellipse(bx, by, 1.2 * u, 0.9 * u, ang, 0, TAU); g.fill(); g.stroke();
  // plaques et pointes dorsales
  g.fillStyle = shade(col, 0.3); g.lineWidth = 0.05 * u;
  for (const [fx, fy] of [[0.5, 0], [0.05, 0.5], [0.05, -0.5], [-0.45, 0.35], [-0.45, -0.35], [-0.8, 0]] as const) {
    poly(g, x, y, [fx + 0.3, fy, fx, fy + 0.26, fx - 0.3, fy, fx, fy - 0.26], u, ang); g.fill(); g.stroke();
  }
  g.fillStyle = tc('#f0c8ff');
  for (const [fx, fy] of [[0.5, 0], [0.05, 0.5], [0.05, -0.5], [-0.8, 0]] as const) { const [px, py] = P(fx, fy); disc(g, px, py, 0.08 * u); g.fill(); }
  // tête de bélier et grandes cornes courbes
  g.fillStyle = shade(col, -0.25); g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * u;
  const [hx, hy] = P(1.15, 0); disc(g, hx, hy, 0.42 * u); g.fill(); g.stroke();
  g.fillStyle = tc('#efe0ff');
  for (const side of [-1, 1]) {
    poly(g, x, y, [1.1, side * 0.3, 1.75, side * 0.95, 1.55, side * 0.35, 1.25, side * 0.15], u, ang); g.fill(); g.stroke();
  }
  const glow = 0.7 + (t === 0 ? 0 : Math.sin(t * 5) * 0.3);
  g.fillStyle = `rgba(255,${100 + (glow * 90) | 0},70,1)`;
  for (const side of [-1, 1]) { const [ex, ey] = P(1.3, side * 0.18); disc(g, ex, ey, 0.08 * u); g.fill(); }
  g.lineCap = 'butt';
}

/**
 * Reine-mère : énorme fourmi pondeuse. Abdomen gonflé et translucide, d'où l'on devine des oeufs, qui pulse
 * lentement ; thorax cuirassé, tête à mandibules et petite couronne de pointes, six pattes qui marchent à pas lents.
 * t = 0 fige tout (Effets réduits) : l'abdomen reste à mi-gonflement.
 */
function drawReine(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  aura(g, x, y, 2.3 * u, t, '240,200,90');
  g.fillStyle = 'rgba(0,0,0,0.36)';
  g.beginPath(); g.ellipse(x + 0.12 * u, y + 0.22 * u, 1.9 * u, 1.05 * u, ang, 0, TAU); g.fill();
  // six pattes, deux à deux en opposition de phase
  const st = t === 0 ? 0 : Math.sin(t * 1.6) * 0.14;
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const o = ((i + (side > 0 ? 1 : 0)) % 2 === 0 ? st : -st);
      const fx = 0.55 - i * 0.5;
      const [ax, ay] = P(fx, side * 0.35), [kx, ky] = P(fx + 0.15 + o, side * 0.95), [bx, by] = P(fx - 0.1 + o * 1.5, side * 1.35);
      g.strokeStyle = OUTLINE; g.lineWidth = 0.2 * u;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(kx, ky); g.lineTo(bx, by); g.stroke();
      g.strokeStyle = shade(col, -0.2); g.lineWidth = 0.11 * u;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(kx, ky); g.lineTo(bx, by); g.stroke();
    }
  }
  // abdomen gonflé : il pulse, les oeufs luisent à travers la peau
  const pulse = t === 0 ? 0.5 : 0.5 + Math.sin(t * 1.9) * 0.5;
  const k = 1 + pulse * 0.07;
  const [ax, ay] = P(-1.0, 0);
  g.fillStyle = shade(col, 0.12); g.strokeStyle = OUTLINE; g.lineWidth = 0.08 * u;
  g.beginPath(); g.ellipse(ax, ay, 1.05 * u * k, 0.82 * u * k, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = shade(col, 0.32);
  const [hx2, hy2] = P(-0.9, -0.2);
  g.beginPath(); g.ellipse(hx2, hy2, 0.65 * u * k, 0.34 * u * k, ang - 0.3, 0, TAU); g.fill();
  g.fillStyle = `rgba(255,244,200,${0.45 + pulse * 0.3})`;
  for (const [fx, fy, r] of [[-0.7, 0.15, 0.16], [-1.0, -0.2, 0.19], [-1.25, 0.2, 0.15], [-0.95, 0.38, 0.12], [-1.4, -0.1, 0.12]] as const) {
    const [ex, ey] = P(fx, fy); disc(g, ex, ey, r * u * (0.92 + pulse * 0.16)); g.fill();
  }
  // anneaux de l'abdomen
  g.strokeStyle = shade(col, -0.3); g.lineWidth = 0.04 * u;
  for (let i = 0; i < 3; i++) {
    const [rx, ry] = P(-0.55 - i * 0.38, 0);
    g.beginPath(); g.ellipse(rx, ry, 0.12 * u, (0.7 - i * 0.12) * u * k, ang, -1.2, 1.2); g.stroke();
  }
  // thorax cuirassé
  g.fillStyle = col; g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * u;
  const [tx, ty] = P(0.1, 0);
  g.beginPath(); g.ellipse(tx, ty, 0.6 * u, 0.42 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = shade(col, -0.25);
  poly(g, x, y, [0.45, 0, 0.1, 0.25, -0.2, 0.12, -0.2, -0.12, 0.1, -0.25], u, ang); g.fill();
  // tête, mandibules, yeux
  g.fillStyle = shade(col, -0.1); g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * u;
  const [hx, hy] = P(0.85, 0); disc(g, hx, hy, 0.36 * u); g.fill(); g.stroke();
  g.fillStyle = '#f6e7b0';
  for (const side of [-1, 1]) { poly(g, x, y, [1.05, side * 0.12, 1.55, side * 0.35, 1.4, side * 0.08, 1.15, 0.0], u, ang); g.fill(); g.stroke(); }
  // petite couronne de pointes
  g.fillStyle = '#ffe37a';
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
    const by = Math.sin(a) * 0.3;
    poly(g, x, y, [0.78, by - 0.05, 0.56 - Math.cos(a) * 0.12, by * 1.5, 0.78, by + 0.05], u, ang); g.fill();
  }
  const glow = 0.75 + (t === 0 ? 0 : Math.sin(t * 3) * 0.25);
  g.fillStyle = `rgba(255,${120 + (glow * 80) | 0},60,1)`;
  for (const side of [-1, 1]) { const [ex, ey] = P(1.0, side * 0.2); disc(g, ex, ey, 0.07 * u); g.fill(); }
  g.lineCap = 'butt';
}

/**
 * Marques des évolutions de bibittes sur une créature de rayon r (tuiles) : Plaques chitineuses (bandes sombres sur
 * le dos, de plus en plus nombreuses) et Crocs venimeux (gouttes de la couleur `coulVenin` à la gueule).
 * t = 0 (Effets réduits) : les gouttes ne coulent pas.
 */
export function drawMarquesBibitte(g: Ctx, x: number, y: number, r: number, ang: number, t: number, plaques: number, venin: number, coulVenin: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * r, y + (fx * s + fy * c) * r];
  if (plaques > 0) {
    // 1 à 3 bandes arquées en travers du dos, plus sombres avec les niveaux
    const n = Math.min(3, 1 + (plaques >> 1));
    g.strokeStyle = `rgba(12,8,24,${Math.min(0.85, 0.32 + plaques * 0.11)})`;
    g.lineWidth = Math.max(0.035, r * (0.16 + plaques * 0.02)); g.lineCap = 'butt';
    for (let i = 0; i < n; i++) {
      const fx = 0.35 - i * 0.55 * (n > 2 ? 0.75 : 1);
      const [cx, cy] = P(fx, 0);
      g.beginPath(); g.ellipse(cx, cy, r * 0.22, r * 0.62, ang, -1.35, 1.35); g.stroke();
    }
  }
  if (venin > 0) {
    const n = Math.min(3, venin);
    g.fillStyle = coulVenin;
    for (let i = 0; i < n; i++) {
      const drip = t === 0 ? 0.4 : (t * 0.9 + i * 0.37) % 1;
      const [dx, dy] = P(1.05 + i * 0.1, (i - (n - 1) / 2) * 0.32);
      const rr = Math.max(0.025, r * (0.1 - drip * 0.04));
      g.globalAlpha = 0.95 - drip * 0.45;
      g.beginPath(); g.arc(dx + s * drip * r * 0.1, dy - c * drip * r * 0.1 + drip * r * 0.18, rr, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }
}

/** Colosse : géant cuirassé, six pattes épaisses, dos hérissé de pointes, deux yeux ardents. Plus grand qu'un titan à l'oeil. */
function drawColosse(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = 'rgba(0,0,0,0.34)';
  disc(g, x + 0.16 * u, y + 0.24 * u, 1.1 * u); g.fill();
  // six pattes
  const st = Math.sin(t * 2.4) * 0.16;
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const o = (i === 1 ? -st : st) * side;
      const fx = 0.6 - i * 0.55;
      const [ax, ay] = P(fx * 0.7, side * 0.55), [bx, by] = P(fx + o, side * 1.15);
      g.strokeStyle = OUTLINE; g.lineWidth = 0.3 * u;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      g.strokeStyle = shade(col, -0.1); g.lineWidth = 0.17 * u;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    }
  }
  g.lineCap = 'butt';
  // carapace
  g.strokeStyle = OUTLINE; g.lineWidth = 0.08 * u;
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x - c * 0.1 * u, y - s * 0.1 * u, 0.95 * u, 0.78 * u, ang, 0, TAU); g.fill(); g.stroke();
  // plaques et pointes dorsales
  g.fillStyle = shade(col, 0.28); g.lineWidth = 0.05 * u;
  for (const [fx, fy] of [[0.35, 0], [-0.1, 0.34], [-0.1, -0.34], [-0.5, 0]] as const) {
    poly(g, x, y, [fx + 0.28, fy, fx, fy + 0.26, fx - 0.28, fy, fx, fy - 0.26], u, ang); g.fill(); g.stroke();
  }
  g.fillStyle = tc('#d9b8ff');
  for (const [fx, fy] of [[0.35, 0], [-0.1, 0.34], [-0.1, -0.34], [-0.5, 0]] as const) {
    const [px, py] = P(fx, fy); disc(g, px, py, 0.07 * u); g.fill();
  }
  // tête cornue et yeux
  g.fillStyle = shade(col, -0.2);
  const [hx, hy] = P(0.8, 0);
  disc(g, hx, hy, 0.34 * u); g.fill(); g.stroke();
  g.fillStyle = tc('#e8d8ff');
  for (const side of [-1, 1]) poly(g, x, y, [0.9, side * 0.2, 1.3, side * 0.5, 1.08, side * 0.12], u, ang), g.fill();
  const glow = 0.7 + Math.sin(t * 5) * 0.3;
  g.fillStyle = `rgba(255,${120 + (glow * 80) | 0},90,1)`;
  for (const side of [-1, 1]) { const [ex, ey] = P(0.92, side * 0.15); disc(g, ex, ey, 0.07 * u); g.fill(); }
}

/** Broyeur : gros scarabée blindé, plaques de chitine et mandibules. */
function drawBroyeur(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // ombre
  g.fillStyle = 'rgba(8,4,10,0.35)';
  g.beginPath(); g.ellipse(x + 0.05 * u, y + 0.09 * u, 0.6 * u, 0.48 * u, ang, 0, TAU); g.fill();
  // pattes épaisses
  g.strokeStyle = OUTLINE; g.lineWidth = 0.13 * u;
  g.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 3; i++) {
      const f = (i - 1) * 0.3;
      const w = Math.sin(t * 7 + i * 2.1 + side) * 0.07;
      const [ax, ay] = P(f, side * 0.3), [kx, ky] = P(f + w * 0.5, side * 0.56), [bx, by] = P(f + w - 0.06, side * 0.72);
      g.moveTo(ax, ay); g.lineTo(kx, ky); g.lineTo(bx, by);
    }
  }
  g.stroke();
  g.strokeStyle = shade(col, -0.35); g.lineWidth = 0.06 * u; g.stroke();
  // mandibules
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  g.fillStyle = '#f0dcc0';
  const bite = 0.05 + Math.abs(Math.sin(t * 5)) * 0.07;
  for (let side = -1; side <= 1; side += 2) {
    const [a1, a2] = P(0.36, side * 0.2), [b1, b2] = P(0.74, side * (0.2 + bite)), [c1, c2] = P(0.8, side * bite), [d1, d2] = P(0.42, side * 0.06);
    g.beginPath(); g.moveTo(a1, a2); g.quadraticCurveTo(b1, b2, c1, c2); g.lineTo(d1, d2); g.closePath(); g.fill(); g.stroke();
  }
  // abdomen
  g.fillStyle = col;
  const [bx0, by0] = P(-0.1, 0);
  g.beginPath(); g.ellipse(bx0, by0, 0.44 * u, 0.36 * u, ang, 0, TAU); g.fill(); g.stroke();
  // plaques de chitine
  g.strokeStyle = '#e8c9a0'; g.lineWidth = 0.05 * u;
  for (const f of [-0.3, -0.12, 0.06]) {
    const w = Math.sqrt(Math.max(0, 1 - ((f + 0.1) / 0.44) * ((f + 0.1) / 0.44))) * 0.3;
    const [p1, p2] = P(f, -w), [q1, q2] = P(f + 0.07, 0), [r1, r2] = P(f, w);
    g.beginPath(); g.moveTo(p1, p2); g.quadraticCurveTo(q1, q2, r1, r2); g.stroke();
  }
  // tête blindée
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  g.fillStyle = shade(col, -0.4);
  const [hx, hy] = P(0.3, 0);
  g.beginPath(); g.ellipse(hx, hy, 0.19 * u, 0.25 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = tc('#ffd0ee');
  for (let side = -1; side <= 1; side += 2) { const [ex, ey] = P(0.38, side * 0.12); disc(g, ex, ey, 0.045 * u); g.fill(); }
  g.lineCap = 'butt';
}

/**
 * Un humain ennemi, sans ombre (le renderer pose une ombre groupée). `fin` : tous les détails ; sinon
 * silhouette simplifiée (qualité Basse). Le dessin est aussi pré-rendu en lutin (voir humains.ts).
 */
/** Types habillés d'une parka à la banquise : les fantassins à pied, ceux qui tiennent une arme légère. */
const PARKA: ReadonlySet<HumanId> = new Set<HumanId>(['soldat', 'eclaireur', 'sapeur', 'lancefilets', 'chasseur']);

/** Parka : une capuche à bord de fourrure (anneau gris cerclé de sombre, qui tranche sur la neige) et un col clair. */
function parka(g: Ctx, x: number, y: number, u: number, ang: number): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  g.fillStyle = '#7c8a9a'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.045 * u;
  disc(g, x - c * 0.06 * u, y - s * 0.06 * u, 0.17 * u); g.fill(); g.stroke();
  g.fillStyle = '#e8eef4';
  disc(g, x - c * 0.04 * u, y - s * 0.04 * u, 0.095 * u); g.fill();
}

/** Jambes et bras des fantassins : demi-écartement latéral du pied, amplitude du pas, rayon du pied, amplitude des bras. */
const PIEDS: Partial<Record<HumanId, [number, number, number, number]>> = {
  soldat: [0.2, 0.16, 0.075, 0.1], eclaireur: [0.15, 0.22, 0.06, 0.12], incinerateur: [0.27, 0.13, 0.085, 0.08],
  sapeur: [0.26, 0.14, 0.08, 0.09], artilleur: [0.27, 0.12, 0.08, 0.07], lancefilets: [0.27, 0.14, 0.08, 0.09], chasseur: [0.3, 0.13, 0.085, 0.09], lanceflammes: [0.28, 0.1, 0.09, 0.06], brouilleur: [0.2, 0.12, 0.07, 0.07],
};
/** Balancier des quatre images clés : milieu, pied gauche en avant, milieu, pied droit en avant. */
const BALANCIER = [0, 1, 0, -1];

/**
 * Jambes et bras d'un fantassin à l'image clé `m` (0 à 3), dessinés sous le corps : les bottes alternent
 * d'avant en arrière, les mains en sens inverse. L'image 0 est aussi la pose immobile.
 */
function membres(g: Ctx, type: HumanId, x: number, y: number, u: number, ang: number, m: number, col: string): void {
  const d = PIEDS[type];
  if (!d) return;
  const [lat, sw, fr, ba] = d;
  const s = BALANCIER[m & 3];
  const c = Math.cos(ang), sn = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * sn) * u, y + (fx * sn + fy * c) * u];
  g.strokeStyle = '#0a1420'; g.lineWidth = 0.04 * u; g.lineJoin = 'round';
  // bras : un trait court de l'épaule à la main, en opposition avec la jambe du même côté
  g.lineCap = 'round';
  g.strokeStyle = shade(col, -0.35); g.lineWidth = 0.07 * u;
  g.beginPath();
  for (const side of [-1, 1]) {
    const [ax, ay] = P(0.04, side * lat * 0.6), [bx, by] = P(0.1 - side * s * ba, side * (lat + 0.06));
    g.moveTo(ax, ay); g.lineTo(bx, by);
  }
  g.stroke();
  g.lineCap = 'butt';
  // bottes : une ellipse allongée dans le sens de la marche
  g.fillStyle = '#18212e'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.035 * u;
  for (const side of [-1, 1]) {
    const [px, py] = P(side * s * sw, side * lat);
    g.beginPath(); g.ellipse(px, py, fr * 1.5 * u, fr * u, ang, 0, TAU); g.fill(); g.stroke();
  }
}

/** Position de la tête (en avant du centre) et rayon du casque des fantassins qui en portent un (variation individuelle). */
const TETES: Partial<Record<HumanId, [number, number, number]>> = { soldat: [0.08, 0, 0.1], eclaireur: [0.1, 0, 0.085], sapeur: [0.2, 0, 0.125] };

/** Casque : calotte sombre avec un reflet clair, posée sur la tête du fantassin. */
function casqueHumain(g: Ctx, type: HumanId, x: number, y: number, u: number, ang: number): void {
  const t = TETES[type];
  if (!t) return;
  const c = Math.cos(ang), sn = Math.sin(ang);
  const hx = x + (t[0] * c - t[1] * sn) * u, hy = y + (t[0] * sn + t[1] * c) * u, r = t[2] * u;
  g.fillStyle = '#4c5a3c'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.035 * u;
  disc(g, hx, hy, r); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.45)';
  disc(g, hx + c * r * 0.3 - sn * r * 0.25, hy + sn * r * 0.3 + c * r * 0.25, r * 0.28); g.fill();
}

/** Chenilles de roues du camion : des barrettes claires qui défilent sur les quatre roues (image clé m). */
function barrettes(g: Ctx, x: number, y: number, u: number, ang: number, m: number): void {
  const c = Math.cos(ang), sn = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * sn) * u, y + (fx * sn + fy * c) * u];
  g.strokeStyle = '#4d5d7a'; g.lineWidth = 0.035 * u; g.lineCap = 'butt';
  g.beginPath();
  for (const fx of [0.38, -0.3]) for (const fy of [0.38, -0.38]) {
    for (let j = 0; j < 2; j++) {
      const o = -0.14 + ((m & 3) * 0.035 + j * 0.14);
      const [ax, ay] = P(fx + o, fy - 0.07), [bx, by] = P(fx + o, fy + 0.07);
      g.moveTo(ax, ay); g.lineTo(bx, by);
    }
  }
  g.stroke();
}

/**
 * Silhouette d'un humain. `m` (0 à 3) : image clé de marche, avec jambes et bras des fantassins et barrettes de roues ;
 * -1 (par défaut) : dessin d'avant, sans membres.
 */
export function drawHuman(g: Ctx, type: HumanId, x: number, y: number, u: number, ang: number, t: number, col: string, fin = true, hiver = false, m = -1, casque = false): void {
  if (m >= 0) membres(g, type, x, y, u, ang, m, col);
  drawHumanBase(g, type, x, y, u, ang, t, col, fin);
  if (casque) casqueHumain(g, type, x, y, u, ang);
  if (m >= 0 && type === 'camion') barrettes(g, x, y, u, ang, m);
  if (hiver && PARKA.has(type)) parka(g, x, y, u, ang);
}

function drawHumanBase(g: Ctx, type: HumanId, x: number, y: number, u: number, ang: number, t: number, col: string, fin = true): void {
  g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u; g.lineJoin = 'miter';
  switch (type) {
    case 'soldat':
      g.fillStyle = col;
      poly(g, x, y, [0.36, 0, -0.24, 0.24, -0.12, 0, -0.24, -0.24], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#eaf6ff';
      disc(g, x + Math.cos(ang) * 0.08 * u, y + Math.sin(ang) * 0.08 * u, 0.055 * u); g.fill();
      break;
    case 'incinerateur': {
      // trapu, gros réservoir rond de carburant sur le dos, long bec de lance-flammes à flamme pilote
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      g.fillStyle = '#39485c';
      poly(g, x, y, [0.26, 0.26, -0.18, 0.28, -0.18, -0.28, 0.26, -0.26], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#d4452c';
      const [tx, ty] = P(-0.2, 0);
      disc(g, tx, ty, 0.3 * u); g.fill(); g.stroke();
      if (fin) {
        g.strokeStyle = '#ffd23c'; g.lineWidth = 0.06 * u;
        disc(g, tx, ty, 0.17 * u); g.stroke();
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      }
      g.fillStyle = '#9aa7b8';
      poly(g, x, y, [0.62, 0.07, 0.2, 0.1, 0.2, -0.1, 0.62, -0.07], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, x, y, [0.62, 0.1, 0.5, 0.1, 0.5, -0.1, 0.62, -0.1], u, ang); g.fill();
      g.fillStyle = '#ffd23c';
      poly(g, x, y, [0.74, 0, 0.62, 0.07, 0.62, -0.07], u, ang); g.fill();
      break;
    }
    case 'drone': {
      // quatre bras en croix, quatre hélices en disque flou : on le reconnaît à ses quatre ronds
      g.strokeStyle = col; g.lineWidth = 0.05 * u;
      const ra = t * 18;
      g.beginPath();
      for (const [dx, dy] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]] as const) {
        g.moveTo(x, y); g.lineTo(x + dx * u, y + dy * u);
      }
      g.stroke();
      g.fillStyle = 'rgba(190,235,255,0.38)';
      for (const [dx, dy] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]] as const) {
        const px = x + dx * u, py = y + dy * u;
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.035 * u;
        disc(g, px, py, 0.17 * u); g.fill(); g.stroke();
        if (fin) {
          g.strokeStyle = col; g.lineWidth = 0.04 * u;
          g.beginPath();
          g.moveTo(px - Math.cos(ra) * 0.15 * u, py - Math.sin(ra) * 0.15 * u);
          g.lineTo(px + Math.cos(ra) * 0.15 * u, py + Math.sin(ra) * 0.15 * u);
          g.stroke();
        }
      }
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      g.strokeStyle = '#0a1420';
      g.fillStyle = col;
      poly(g, x, y, [0.2, 0, 0, 0.14, -0.2, 0, 0, -0.14], u, ang); g.fill(); g.stroke();
      break;
    }
    case 'titan': {
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      // quatre jambes massives
      const st = Math.sin(t * 2.2) * 0.14;
      g.lineCap = 'round';
      for (const [dx, dy, o] of [[0.75, 0.85, st], [-0.75, 0.85, -st], [0.75, -0.85, -st], [-0.75, -0.85, st]] as const) {
        const [ax, ay] = P(dx * 0.7, dy * 0.7), [bx, by] = P(dx * 1.25 + o, dy * 1.45);
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.36 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        g.strokeStyle = '#2b3d66'; g.lineWidth = 0.22 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        g.fillStyle = '#8ea3c8'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.06 * u;
        disc(g, bx, by, 0.22 * u); g.fill(); g.stroke();
      }
      g.lineCap = 'butt';
      // deux canons longs
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.07 * u;
      for (const side of [-1, 1]) {
        g.fillStyle = '#c9d6ee';
        poly(g, x, y, [0.5, side * 0.62, 1.95, side * 0.56, 1.95, side * 0.36, 0.5, side * 0.3], u, ang); g.fill(); g.stroke();
        g.fillStyle = '#ff9a3c';
        poly(g, x, y, [1.72, side * 0.6, 2.02, side * 0.6, 2.02, side * 0.32, 1.72, side * 0.32], u, ang); g.fill(); g.stroke();
      }
      // coque octogonale
      g.fillStyle = col; g.lineWidth = 0.09 * u;
      poly(g, x, y, [1.15, 0.48, 0.48, 1.15, -0.48, 1.15, -1.15, 0.48, -1.15, -0.48, -0.48, -1.15, 0.48, -1.15, 1.15, -0.48], u, ang); g.fill(); g.stroke();
      g.fillStyle = shade(col, 0.22); g.lineWidth = 0.05 * u;
      poly(g, x, y, [0.8, 0.33, 0.33, 0.8, -0.33, 0.8, -0.8, 0.33, -0.8, -0.33, -0.33, -0.8, 0.33, -0.8, 0.8, -0.33], u, ang); g.fill(); g.stroke();
      // chevrons d'avertissement à l'avant
      g.fillStyle = '#ffcf4a';
      for (const k of [-0.3, 0, 0.3]) {
        poly(g, x, y, [0.86, k - 0.1, 1.06, k - 0.1, 1.12, k + 0.02, 0.92, k + 0.02], u, ang); g.fill();
      }
      // réacteur
      const p = 0.6 + Math.sin(t * 4) * 0.4;
      g.fillStyle = '#0a1420';
      disc(g, x, y, 0.44 * u); g.fill();
      g.fillStyle = `rgba(255,${90 + (p * 80) | 0},60,1)`;
      disc(g, x, y, (0.28 + p * 0.05) * u); g.fill();
      g.fillStyle = '#fff1d0';
      disc(g, x, y, 0.11 * u); g.fill();
      g.strokeStyle = `rgba(255,120,70,${0.25 + p * 0.3})`; g.lineWidth = 0.06 * u;
      disc(g, x, y, (0.55 + p * 0.06) * u); g.stroke();
      // modules d'épaule
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u; g.fillStyle = '#8ea3c8';
      for (const side of [-1, 1]) { const [mx, my] = P(-0.72, side * 0.5); disc(g, mx, my, 0.17 * u); g.fill(); g.stroke(); }
      break;
    }
    case 'eclaireur': {
      // coureur mince : fer de lance clair, traînées de vitesse, visière, antenne
      const c = Math.cos(ang), s = Math.sin(ang);
      g.strokeStyle = 'rgba(184,240,255,0.55)'; g.lineWidth = 0.035 * u; g.lineCap = 'round';
      g.beginPath();
      for (const side of [-1, 0, 1]) {
        const o = side * 0.12 + Math.sin(t * 20 + side) * 0.02, l = 0.34 + (side === 0 ? 0.16 : 0);
        g.moveTo(x - c * 0.22 * u - s * o * u, y - s * 0.22 * u + c * o * u);
        g.lineTo(x - c * (0.22 + l) * u - s * o * u, y - s * (0.22 + l) * u + c * o * u);
      }
      g.stroke(); g.lineCap = 'butt';
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      g.fillStyle = col;
      poly(g, x, y, [0.46, 0, 0.02, 0.15, -0.28, 0.09, -0.2, 0, -0.28, -0.09, 0.02, -0.15], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#1a3a52';
      poly(g, x, y, [0.3, 0, 0.12, 0.07, 0.12, -0.07], u, ang); g.fill();
      g.strokeStyle = '#eaf6ff'; g.lineWidth = 0.03 * u;
      g.beginPath(); g.moveTo(x - c * 0.2 * u, y - s * 0.2 * u); g.lineTo(x - c * 0.38 * u + s * 0.1 * u, y - s * 0.38 * u - c * 0.1 * u); g.stroke();
      break;
    }
    case 'sapeur': {
      // fantassin trapu, gros sac de charge rayé rouge et noir, mèche qui clignote
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      g.fillStyle = '#2a2026';
      poly(g, x, y, [-0.1, 0.27, -0.46, 0.22, -0.46, -0.22, -0.1, -0.27], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#e4402c';
      for (const k of [-0.3, -0.18]) poly(g, x, y, [k + 0.05, 0.24, k - 0.03, 0.24, k - 0.03, -0.24, k + 0.05, -0.24], u, ang), g.fill();
      g.fillStyle = col;
      disc(g, x + c * 0.05 * u, y + s * 0.05 * u, 0.25 * u); g.fill(); g.stroke();
      g.fillStyle = '#3a2f12';
      const [hx, hy] = P(0.2, 0); disc(g, hx, hy, 0.11 * u); g.fill();
      for (const side of [-1, 1]) { const [ax, ay] = P(0.18, side * 0.2); g.fillStyle = shade(col, -0.25); disc(g, ax, ay, 0.07 * u); g.fill(); }
      const blink = Math.sin(t * 9) > 0 ? 1 : 0.25;
      const [fx, fy] = P(-0.48, 0);
      g.fillStyle = `rgba(255,${80 + blink * 120 | 0},50,${0.5 + blink * 0.5})`;
      disc(g, fx, fy, (0.07 + blink * 0.04) * u); g.fill();
      break;
    }
    case 'artilleur': {
      // mortier : embase large, long tube relevé, deux pieds stabilisateurs
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.09 * u;
      g.beginPath();
      for (const side of [-1, 1]) { const [ax, ay] = P(-0.1, side * 0.2), [bx, by] = P(-0.34, side * 0.42); g.moveTo(ax, ay); g.lineTo(bx, by); }
      g.stroke();
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      g.fillStyle = shade(col, -0.35);
      poly(g, x, y, [0.2, 0.3, -0.2, 0.3, -0.34, 0, -0.2, -0.3, 0.2, -0.3, 0.34, 0], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#c9d6ee';
      poly(g, x, y, [1.0, 0.12, 0.1, 0.18, 0.1, -0.18, 1.0, -0.12], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, x, y, [1.04, 0.17, 0.8, 0.17, 0.8, -0.17, 1.04, -0.17], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      disc(g, x, y, 0.2 * u); g.fill(); g.stroke();
      g.fillStyle = '#eaf6ff';
      disc(g, x - c * 0.02 * u, y - s * 0.02 * u, 0.07 * u); g.fill();
      g.lineCap = 'butt';
      break;
    }
    case 'barge': {
      // barge volante : coque allongée, deux turbines, soute ouverte, ombre au sol
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      g.fillStyle = shade(col, -0.2);
      poly(g, x, y, [0.2, 0.55, -0.2, 0.55, -0.36, 0.4, -0.36, 0.28, 0.2, 0.28], u, ang); g.fill(); g.stroke();
      poly(g, x, y, [0.2, -0.55, -0.2, -0.55, -0.36, -0.4, -0.36, -0.28, 0.2, -0.28], u, ang); g.fill(); g.stroke();
      const ra = t * 22;
      for (const side of [-1, 1]) {
        const [tx, ty] = P(-0.06, side * 0.56);
        g.fillStyle = 'rgba(160,200,235,0.42)'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.04 * u;
        disc(g, tx, ty, 0.26 * u); g.fill(); g.stroke();
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.06 * u;
        g.beginPath();
        for (let k = 0; k < 3; k++) { const a = ra * (side > 0 ? 1 : -1) + k * 2.094; g.moveTo(tx, ty); g.lineTo(tx + Math.cos(a) * 0.24 * u, ty + Math.sin(a) * 0.24 * u); }
        g.stroke();
      }
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.06 * u;
      g.fillStyle = col;
      poly(g, x, y, [0.78, 0, 0.5, 0.26, -0.5, 0.3, -0.62, 0.16, -0.62, -0.16, -0.5, -0.3, 0.5, -0.26], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#2a3a52';
      poly(g, x, y, [0.22, 0.17, -0.34, 0.17, -0.34, -0.17, 0.22, -0.17], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#5fb0ff';
      for (const [fx, fy] of [[0.08, 0.07], [-0.06, -0.06], [-0.2, 0.06]] as const) { const [qx, qy] = P(fx, fy); disc(g, qx, qy, 0.045 * u); g.fill(); }
      g.fillStyle = '#9fe8ff';
      poly(g, x, y, [0.7, 0, 0.5, 0.12, 0.5, -0.12], u, ang); g.fill();
      break;
    }
    case 'lancefilets': {
      // fantassin à lanceur de filets : large tube évasé vers le ciel (embouchure en trompette), tambour de filet rond sur le dos
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      g.fillStyle = col;
      poly(g, x, y, [0.3, 0.22, -0.2, 0.26, -0.2, -0.26, 0.3, -0.22], u, ang); g.fill(); g.stroke();
      // tambour de filet sur le dos, quadrillé
      const [dx, dy] = P(-0.22, 0);
      g.fillStyle = '#2a3a52';
      disc(g, dx, dy, 0.27 * u); g.fill(); g.stroke();
      if (fin) {
        g.strokeStyle = col; g.lineWidth = 0.035 * u;
        g.beginPath();
        for (let k = 0; k < 3; k++) { const a = ang + k * 1.0472; g.moveTo(dx + Math.cos(a) * 0.25 * u, dy + Math.sin(a) * 0.25 * u); g.lineTo(dx - Math.cos(a) * 0.25 * u, dy - Math.sin(a) * 0.25 * u); }
        g.stroke();
        disc(g, dx, dy, 0.15 * u); g.stroke();
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      }
      // tube puis embouchure évasée
      g.fillStyle = '#c9d6ee';
      poly(g, x, y, [0.62, 0.08, 0.1, 0.1, 0.1, -0.1, 0.62, -0.08], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, x, y, [0.9, 0.34, 0.62, 0.1, 0.62, -0.1, 0.9, -0.34], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#eaf6ff';
      const [hx, hy] = P(0.05, 0);
      disc(g, hx, hy, 0.07 * u); g.fill();
      break;
    }
    case 'chasseur': {
      // chasseur de colosses : trapu, bandoulière, long lance-harpon posé sur l'épaule avec sa pointe barbelée, bobine de câble sur le dos
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      g.fillStyle = col;
      poly(g, x, y, [0.3, 0.26, -0.22, 0.3, -0.22, -0.3, 0.3, -0.26], u, ang); g.fill(); g.stroke();
      // bobine de câble sur le dos
      const [bx, by] = P(-0.26, 0);
      g.fillStyle = '#2a3a52';
      disc(g, bx, by, 0.26 * u); g.fill(); g.stroke();
      g.fillStyle = '#c9a66b';
      disc(g, bx, by, 0.15 * u); g.fill();
      if (fin) {
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.035 * u;
        disc(g, bx, by, 0.15 * u); g.stroke();
        disc(g, bx, by, 0.07 * u); g.stroke();
        g.lineWidth = 0.05 * u;
      }
      // fût du lance-harpon puis pointe barbelée (le harpon est sorti du tube)
      g.fillStyle = '#c9d6ee';
      poly(g, x, y, [0.7, 0.07, 0.04, 0.1, 0.04, -0.1, 0.7, -0.07], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#e8ecf4';
      poly(g, x, y, [1.12, 0, 0.84, 0.12, 0.7, 0.05, 0.7, -0.05, 0.84, -0.12], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#0a1420';
      poly(g, x, y, [0.86, 0.12, 0.74, 0.22, 0.78, 0.07], u, ang); g.fill();
      poly(g, x, y, [0.86, -0.12, 0.74, -0.22, 0.78, -0.07], u, ang); g.fill();
      g.fillStyle = '#eaf6ff';
      const [hx, hy] = P(0.08, 0.08);
      disc(g, hx, hy, 0.07 * u); g.fill();
      break;
    }
    case 'lanceflammes': {
      // fantassin lourd en combinaison ignifugée argentée, deux bonbonnes de carburant sur le dos, tuyau, long chalumeau à flamme pilote
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      // combinaison : épaules larges, bande de la couleur de l'unité sur les bras
      g.fillStyle = '#b9bfc8';
      poly(g, x, y, [0.3, 0.27, -0.16, 0.32, -0.2, 0, -0.16, -0.32, 0.3, -0.27], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, x, y, [0.2, 0.27, 0.06, 0.3, 0.06, 0.2, 0.2, 0.19], u, ang); g.fill();
      poly(g, x, y, [0.2, -0.27, 0.06, -0.3, 0.06, -0.2, 0.2, -0.19], u, ang); g.fill();
      // deux bonbonnes dorsales rouges, à bague jaune
      for (const side of [-1, 1]) {
        const [bx, by] = P(-0.3, side * 0.15);
        g.fillStyle = '#c7381f'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
        g.beginPath(); g.ellipse(bx, by, 0.24 * u, 0.15 * u, ang, 0, TAU); g.fill(); g.stroke();
        if (fin) {
          g.strokeStyle = '#ffd23c'; g.lineWidth = 0.05 * u;
          const [rx, ry] = P(-0.3, side * 0.15);
          g.beginPath(); g.ellipse(rx, ry, 0.09 * u, 0.15 * u, ang, 0, TAU); g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.4)';
          const [hx, hy] = P(-0.22, side * 0.1);
          disc(g, hx, hy, 0.035 * u); g.fill();
        }
      }
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      // tête : casque ignifugé à visière sombre
      const [hx, hy] = P(0.12, 0);
      g.fillStyle = '#8d949e';
      disc(g, hx, hy, 0.15 * u); g.fill(); g.stroke();
      g.fillStyle = '#26323f';
      const [vx, vy] = P(0.2, 0);
      g.beginPath(); g.ellipse(vx, vy, 0.05 * u, 0.1 * u, ang, 0, TAU); g.fill();
      // tuyau du réservoir au chalumeau
      if (fin) {
        const [ta, tb] = P(-0.12, 0.12), [tc2, td] = P(0.34, 0.12);
        g.strokeStyle = '#2a2f38'; g.lineWidth = 0.06 * u; g.lineCap = 'round';
        g.beginPath(); g.moveTo(ta, tb); g.lineTo(tc2, td); g.stroke();
        g.lineCap = 'butt'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      }
      // chalumeau : long canon gris, bague orange, flamme pilote vacillante
      g.fillStyle = '#6a7380';
      poly(g, x, y, [0.7, 0.065, 0.24, 0.1, 0.24, -0.04, 0.7, -0.065], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, x, y, [0.7, 0.07, 0.58, 0.075, 0.58, -0.07, 0.7, -0.07], u, ang); g.fill();
      g.fillStyle = '#ffd23c';
      const fl = 1 + 0.25 * Math.sin(t * 22);
      poly(g, x, y, [0.7 + 0.14 * fl, 0, 0.7, 0.06, 0.7, -0.06], u, ang); g.fill();
      g.fillStyle = '#ff6a1a';
      poly(g, x, y, [0.7 + 0.07 * fl, 0, 0.7, 0.035, 0.7, -0.035], u, ang); g.fill();
      break;
    }
    case 'brouilleur': {
      // technicien à antenne, lisible de loin : gilet de la couleur de l'unité, casque clair à gros écouteurs, boîtier émetteur sur le dos
      // et un long mât à barre transversale dont le bulbe (clignotant, voir balise de brouillage.ts) fait la silhouette
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round'; g.lineCap = 'round';
      // mât (sous le corps) : trait sombre épais, barre transversale, deux haubans
      const [m0x, m0y] = P(-0.3, 0), [m1x, m1y] = P(BALISE.fx, 0);
      const [b0x, b0y] = P(BALISE.fx + 0.16, -0.2), [b1x, b1y] = P(BALISE.fx + 0.16, 0.2);
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.13 * u;
      g.beginPath(); g.moveTo(m0x, m0y); g.lineTo(m1x, m1y); g.moveTo(b0x, b0y); g.lineTo(b1x, b1y); g.stroke();
      g.strokeStyle = '#e6e9f0'; g.lineWidth = 0.065 * u;
      g.beginPath(); g.moveTo(m0x, m0y); g.lineTo(m1x, m1y); g.moveTo(b0x, b0y); g.lineTo(b1x, b1y); g.stroke();
      g.lineCap = 'butt'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      // gilet de la couleur de l'unité, large aux épaules
      g.fillStyle = col;
      poly(g, x, y, [0.28, 0.24, -0.16, 0.27, -0.2, 0, -0.16, -0.27, 0.28, -0.24], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#3a3f4c';
      poly(g, x, y, [0.04, 0.2, 0.04, 0.12, 0.2, 0.13, 0.2, 0.2], u, ang); g.fill();
      poly(g, x, y, [0.04, -0.2, 0.04, -0.12, 0.2, -0.13, 0.2, -0.2], u, ang); g.fill();
      // boîtier émetteur dorsal, d'où part le mât
      g.fillStyle = '#3a3f4c';
      poly(g, x, y, [-0.1, 0.16, -0.36, 0.16, -0.36, -0.16, -0.1, -0.16], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      const [lx, ly] = P(-0.23, 0.08); disc(g, lx, ly, 0.035 * u); g.fill();
      // bulbe au bout du mât : la couleur de l'unité cerclée de sombre ; le clignotement vient d'une surcouche vivante
      const [ax, ay] = P(BALISE.fx, 0);
      g.fillStyle = col;
      disc(g, ax, ay, 0.085 * u); g.fill(); g.stroke();
      if (fin) {
        // deux arcs d'ondes derrière l'antenne
        g.strokeStyle = col; g.lineWidth = 0.035 * u; g.lineCap = 'round';
        for (const r of [0.14, 0.22]) { g.beginPath(); g.arc(ax, ay, r * u, ang + Math.PI - 0.7, ang + Math.PI + 0.7); g.stroke(); }
        g.lineCap = 'butt'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      }
      // tête : casque clair, deux gros écouteurs de la couleur de l'unité
      const [hx, hy] = P(0.1, 0);
      g.fillStyle = '#e4e8ee';
      disc(g, hx, hy, 0.14 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      for (const side of [-1, 1]) { const [ex, ey] = P(0.1, side * 0.16); disc(g, ex, ey, 0.075 * u); g.fill(); g.stroke(); }
      break;
    }
    case 'renifleur': {
      // chien bas et long : museau pointu, oreilles dressées, queue en fouet, quatre pattes qui trottent
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      const tr = Math.sin(t * 16) * 0.07;
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.1 * u;
      g.beginPath();
      for (const [fx, fy, o] of [[0.2, 0.2, tr], [0.2, -0.2, -tr], [-0.22, 0.2, -tr], [-0.22, -0.2, tr]] as const) { const [ax, ay] = P(fx, fy * 0.6), [bx, by] = P(fx + o, fy * 1.3); g.moveTo(ax, ay); g.lineTo(bx, by); }
      g.stroke();
      const [t0x, t0y] = P(-0.34, 0), [t1x, t1y] = P(-0.62, 0.12 + tr);
      g.beginPath(); g.moveTo(t0x, t0y); g.lineTo(t1x, t1y); g.stroke();
      g.lineCap = 'butt';
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      g.fillStyle = col;
      poly(g, x, y, [0.3, 0.14, 0.08, 0.2, -0.3, 0.17, -0.38, 0, -0.3, -0.17, 0.08, -0.2, 0.3, -0.14], u, ang); g.fill(); g.stroke();
      // tête, museau, oreilles
      poly(g, x, y, [0.64, 0, 0.36, 0.14, 0.3, 0, 0.36, -0.14], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#6b4626';
      for (const side of [-1, 1]) poly(g, x, y, [0.3, side * 0.1, 0.2, side * 0.3, 0.14, side * 0.12], u, ang), g.fill();
      g.fillStyle = '#0a1420';
      const [nx, ny] = P(0.64, 0);
      disc(g, nx, ny, 0.05 * u); g.fill();
      break;
    }
    case 'marcheur': {
      // machine lourde sur quatre pattes articulées (genou, pied), large coque et long canon
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      const st = Math.sin(t * 4) * 0.08;
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (const [dx, dy, o] of [[0.5, 0.5, st], [-0.5, 0.5, -st], [0.5, -0.5, -st], [-0.5, -0.5, st]] as const) {
        const [ax, ay] = P(dx * 0.5, dy * 0.5), [kx, ky] = P(dx * 1.3 + o, dy * 0.95), [fx, fy] = P(dx * 1.15 + o, dy * 1.4);
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.2 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(kx, ky); if (fin) g.lineTo(fx, fy); g.stroke();
        g.strokeStyle = '#2b3d66'; g.lineWidth = 0.11 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(kx, ky); if (fin) g.lineTo(fx, fy); g.stroke();
        if (fin) { g.fillStyle = '#8ea3c8'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.04 * u; disc(g, fx, fy, 0.08 * u); g.fill(); g.stroke(); }
      }
      g.lineCap = 'butt';
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.06 * u;
      g.fillStyle = col;
      poly(g, x, y, [0.55, 0, 0.28, 0.48, -0.28, 0.48, -0.55, 0, -0.28, -0.48, 0.28, -0.48], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#dbe8ff';
      poly(g, x, y, [0.95, 0.07, 0.2, 0.1, 0.2, -0.1, 0.95, -0.07], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#ff9a3c';
      disc(g, x, y, 0.12 * u); g.fill();
      break;
    }
    case 'camion': {
      // camion blindé vu de dessus, tourné vers l'est : roues qui dépassent, caisse à plaques rivetées, cabine
      // à pare-brise, phares à l'avant, trappe de toit
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u;
      g.fillStyle = '#1b2433';
      for (const fx of [0.38, -0.3]) for (const fy of [0.38, -0.38]) {
        poly(g, x, y, [fx + 0.14, fy + 0.07, fx - 0.14, fy + 0.07, fx - 0.14, fy - 0.07, fx + 0.14, fy - 0.07], u, ang); g.fill(); g.stroke();
      }
      // caisse arrière
      g.fillStyle = col;
      poly(g, x, y, [0.02, 0.33, -0.66, 0.33, -0.66, -0.33, 0.02, -0.33], u, ang); g.fill(); g.stroke();
      // cabine blindée, plus étroite, nez incliné
      g.fillStyle = '#566a8c';
      poly(g, x, y, [0.62, 0.2, 0.62, -0.2, 0.46, -0.3, 0.05, -0.3, 0.05, 0.3, 0.46, 0.3], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#c9e4ff';
      poly(g, x, y, [0.5, 0.17, 0.5, -0.17, 0.4, -0.22, 0.4, 0.22], u, ang); g.fill();
      if (fin) {
        // plaques de blindage et rivets sur la caisse
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.035 * u;
        g.beginPath();
        for (const fx of [-0.22, -0.44]) { const [ax, ay] = P(fx, 0.33), [bx, by] = P(fx, -0.33); g.moveTo(ax, ay); g.lineTo(bx, by); }
        g.stroke();
        g.fillStyle = '#e6c24a';
        const [ax, ay] = P(-0.33, 0), [bx, by] = P(-0.55, 0);
        disc(g, ax, ay, 0.06 * u); g.fill(); disc(g, bx, by, 0.06 * u); g.fill();
      }
      // phares
      g.fillStyle = '#fff3b0';
      for (const fy of [0.15, -0.15]) { const [hx, hy] = P(0.65, fy); disc(g, hx, hy, 0.05 * u); g.fill(); }
      break;
    }
    case 'mecha': {
      // Mécha-goliath : quatre jambes de pylône, énorme coque blindée rayée de jaune, canon lourd sur le dos,
      // deux lance-flammes à l'avant, verrière rouge, cheminée du réacteur
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      const st = Math.sin(t * 1.6) * 0.35;
      g.lineJoin = 'round'; g.lineCap = 'round';
      // jambes : hanche, genou saillant, pied plat
      for (const [dx, dy, o] of [[1.5, 1.5, st], [-1.5, 1.5, -st], [1.5, -1.5, -st], [-1.5, -1.5, st]] as const) {
        const [ax, ay] = P(dx * 0.7, dy * 0.7), [kx, ky] = P(dx * 1.45 + o * 0.6, dy * 1.5), [fx, fy] = P(dx * 1.35 + o, dy * 2.15);
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.95 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
        g.strokeStyle = '#34487a'; g.lineWidth = 0.6 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
        g.fillStyle = '#9db0d4'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.1 * u;
        disc(g, kx, ky, 0.42 * u); g.fill(); g.stroke();
        poly(g, fx, fy, [0.62, 0.55, -0.62, 0.55, -0.62, -0.55, 0.62, -0.55], u, ang + 0.0); g.fill(); g.stroke();
        if (fin) { g.fillStyle = '#ffcf4a'; poly(g, fx, fy, [0.62, 0.55, 0.2, 0.55, 0.2, -0.55, 0.62, -0.55], u, ang); g.fill(); }
      }
      g.lineCap = 'butt';
      // chenille de blindage et flancs
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.14 * u;
      g.fillStyle = shade(col, -0.25);
      poly(g, x, y, [2.5, 1.2, 1.5, 2.3, -1.6, 2.3, -2.6, 1.2, -2.6, -1.2, -1.6, -2.3, 1.5, -2.3, 2.5, -1.2], u, ang); g.fill(); g.stroke();
      // coque
      g.fillStyle = col; g.lineWidth = 0.12 * u;
      poly(g, x, y, [2.3, 0.9, 1.4, 1.9, -1.4, 1.9, -2.3, 0.9, -2.3, -0.9, -1.4, -1.9, 1.4, -1.9, 2.3, -0.9], u, ang); g.fill(); g.stroke();
      g.fillStyle = shade(col, 0.2); g.lineWidth = 0.07 * u;
      poly(g, x, y, [1.6, 0.6, 1.0, 1.4, -1.0, 1.4, -1.6, 0.6, -1.6, -0.6, -1.0, -1.4, 1.0, -1.4, 1.6, -0.6], u, ang); g.fill(); g.stroke();
      // bande d'avertissement à l'avant
      g.fillStyle = '#ffcf4a';
      for (const k of [-0.9, -0.3, 0.3, 0.9]) {
        poly(g, x, y, [2.05, k - 0.14, 2.4, k - 0.14, 2.3, k + 0.14, 1.95, k + 0.14], u, ang); g.fill();
      }
      // rivets des plaques
      if (fin) {
        g.fillStyle = '#c9d6ee';
        for (const [fx, fy] of [[1.2, 1.1], [1.2, -1.1], [-0.2, 1.4], [-0.2, -1.4], [-1.3, 0.9], [-1.3, -0.9]] as const) { const [px, py] = P(fx, fy); disc(g, px, py, 0.12 * u); g.fill(); }
      }
      // deux lance-flammes à l'avant, flammes pilotes qui dansent
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.09 * u;
      for (const side of [-1, 1]) {
        g.fillStyle = '#7d8ba6';
        poly(g, x, y, [3.4, side * 1.5, 2.2, side * 1.7, 2.2, side * 1.2, 3.4, side * 1.12], u, ang); g.fill(); g.stroke();
        const fl = 0.7 + Math.sin(t * 9 + side) * 0.3;
        g.fillStyle = `rgba(255,${130 + (fl * 80) | 0},50,0.95)`;
        poly(g, x, y, [3.4 + fl * 0.5, side * 1.31, 3.4, side * 1.5, 3.4, side * 1.12], u, ang); g.fill();
      }
      // grand canon lourd : culasse, long fût, frein de bouche incandescent
      g.fillStyle = '#c9d6ee'; g.lineWidth = 0.1 * u;
      poly(g, x, y, [-0.4, 0.55, 4.7, 0.42, 4.7, -0.42, -0.4, -0.55], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#8ea3c8';
      poly(g, x, y, [0.4, 0.5, 1.2, 0.5, 1.2, -0.5, 0.4, -0.5], u, ang); g.fill(); g.stroke();
      poly(g, x, y, [2.6, 0.48, 3.0, 0.48, 3.0, -0.48, 2.6, -0.48], u, ang); g.fill(); g.stroke();
      const glow = 0.6 + Math.sin(t * 3) * 0.4;
      g.fillStyle = `rgba(255,${100 + (glow * 90) | 0},40,1)`;
      poly(g, x, y, [4.15, 0.62, 5.0, 0.55, 5.0, -0.55, 4.15, -0.62], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#fff1d0';
      poly(g, x, y, [4.9, 0.3, 5.0, 0.3, 5.0, -0.3, 4.9, -0.3], u, ang); g.fill();
      // tourelle du canon, cheminée du réacteur et verrière
      g.fillStyle = shade(col, 0.1); g.strokeStyle = '#0a1420'; g.lineWidth = 0.1 * u;
      const [tx, ty] = P(0.2, 0); disc(g, tx, ty, 0.95 * u); g.fill(); g.stroke();
      g.fillStyle = '#0a1420';
      const [rx, ry] = P(-1.5, 0); disc(g, rx, ry, 0.6 * u); g.fill();
      const p = 0.6 + Math.sin(t * 4) * 0.4;
      g.fillStyle = `rgba(255,${80 + (p * 90) | 0},50,1)`;
      disc(g, rx, ry, (0.36 + p * 0.06) * u); g.fill();
      g.fillStyle = '#fff1d0'; disc(g, rx, ry, 0.14 * u); g.fill();
      g.fillStyle = '#0a1420';
      poly(g, x, y, [2.0, 0.35, 1.35, 0.5, 1.35, -0.5, 2.0, -0.35], u, ang); g.fill();
      g.fillStyle = `rgba(255,${60 + (glow * 70) | 0},50,1)`;
      poly(g, x, y, [1.9, 0.2, 1.55, 0.3, 1.55, -0.3, 1.9, -0.2], u, ang); g.fill();
      break;
    }
    case 'zeppelin': dessinerZeppelin(g, x, y, u, ang, t, col, fin); break;
    case 'rouleau': dessinerRouleau(g, x, y, u, ang, t, col, fin); break;
    case 'moissonneuse': dessinerMoissonneuse(g, x, y, u, ang, t, col, fin); break;
    case 'phare': dessinerPhare(g, x, y, u, ang, t, col, fin); break;
    case 'pompe': dessinerPompe(g, x, y, u, ang, t, col, fin); break;
    case 'regie': dessinerRegie(g, x, y, u, ang, t, col, fin); break;
    case 'portique': dessinerPortique(g, x, y, u, ang, t, col, fin); break;
    case 'excavatrice': dessinerExcavatrice(g, x, y, u, ang, t, col, fin); break;
    case 'gyrodyne': dessinerGyrodyne(g, x, y, u, ang, t, col, fin); break;
    case 'croiseur': {
      // Croiseur aérien : coque allongée blindée, ailes en flèche, soutes à bombes lumineuses, quatre tuyères, tourelles
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.14 * u;
      // ailes
      g.fillStyle = shade(col, -0.2);
      for (const side of [-1, 1]) {
        poly(g, x, y, [1.4, side * 1.2, -1.2, side * 3.7, -3.2, side * 3.7, -2.6, side * 1.1], u, ang); g.fill(); g.stroke();
        g.fillStyle = '#ffcf4a';
        poly(g, x, y, [-1.4, side * 3.4, -2.8, side * 3.4, -2.9, side * 3.7, -1.2, side * 3.7], u, ang); g.fill();
        g.fillStyle = shade(col, -0.2);
      }
      // tuyères arrière : quatre réacteurs qui crachent
      const fl = 0.6 + Math.sin(t * 12) * 0.4;
      for (const k of [-1.4, -0.5, 0.5, 1.4]) {
        g.fillStyle = `rgba(255,${120 + (fl * 80) | 0},60,0.85)`;
        poly(g, x, y, [-4.6 - fl * 1.0, k, -4.0, k + 0.28, -4.0, k - 0.28], u, ang); g.fill();
        g.fillStyle = '#2b3d66'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.08 * u;
        poly(g, x, y, [-3.5, k + 0.32, -4.1, k + 0.32, -4.1, k - 0.32, -3.5, k - 0.32], u, ang); g.fill(); g.stroke();
      }
      // fuselage
      g.fillStyle = col; g.lineWidth = 0.14 * u;
      poly(g, x, y, [5.6, 0, 4.2, 0.9, 2.2, 1.6, -3.6, 1.7, -4.2, 1.2, -4.2, -1.2, -3.6, -1.7, 2.2, -1.6, 4.2, -0.9], u, ang); g.fill(); g.stroke();
      g.fillStyle = shade(col, 0.18); g.lineWidth = 0.07 * u;
      poly(g, x, y, [4.8, 0, 3.6, 0.6, 1.8, 1.1, -3.4, 1.15, -3.4, -1.15, 1.8, -1.1, 3.6, -0.6], u, ang); g.fill(); g.stroke();
      // soutes à bombes : fentes sombres, lueur orange
      for (const k of [-1.9, -1.0, -0.1, 0.8, 1.7]) {
        g.fillStyle = '#0a1420';
        poly(g, x, y, [k + 0.6, 0.75, k, 0.75, k, -0.75, k + 0.6, -0.75], u, ang); g.fill();
        g.fillStyle = `rgba(255,${120 + (fl * 60) | 0},50,0.8)`;
        poly(g, x, y, [k + 0.5, 0.5, k + 0.1, 0.5, k + 0.1, -0.5, k + 0.5, -0.5], u, ang); g.fill();
      }
      // pont de commandement et verrière
      g.fillStyle = shade(col, 0.3); g.strokeStyle = '#0a1420'; g.lineWidth = 0.1 * u;
      poly(g, x, y, [3.6, 0.5, 2.7, 0.8, 2.7, -0.8, 3.6, -0.5], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#ff5a3c';
      poly(g, x, y, [3.5, 0.28, 3.0, 0.4, 3.0, -0.4, 3.5, -0.28], u, ang); g.fill();
      // tourelles et feux de position qui clignotent
      g.fillStyle = '#9db0d4';
      for (const [fx, fy] of [[1.5, 1.35], [1.5, -1.35], [-2.8, 1.45], [-2.8, -1.45]] as const) { const [px, py] = P(fx, fy); disc(g, px, py, 0.26 * u); g.fill(); g.stroke(); }
      if (fin) {
        const on = Math.sin(t * 5) > 0;
        g.fillStyle = on ? '#ff3030' : '#601010';
        { const [px, py] = P(-1.2, 3.55); disc(g, px, py, 0.14 * u); g.fill(); }
        g.fillStyle = on ? '#601010' : '#30ff60';
        { const [px, py] = P(-1.2, -3.55); disc(g, px, py, 0.14 * u); g.fill(); }
      }
      break;
    }
  }
}

export function drawOutpost(g: Ctx, x: number, y: number, u: number, level: number, t: number): void {
  const a = 1.15 * u;
  g.lineJoin = 'miter';
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(x - a + 0.15 * u, y - a + 0.2 * u, a * 2, a * 2);
  g.fillStyle = '#2a3a52'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.08 * u;
  g.fillRect(x - a, y - a, a * 2, a * 2); g.strokeRect(x - a, y - a, a * 2, a * 2);
  g.fillStyle = '#3d6fd9';
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    poly(g, x + dx * a, y + dy * a, [0, -0.36, 0.36, 0, 0, 0.36, -0.36, 0], u); g.fill(); g.stroke();
  }
  g.fillStyle = '#5fb0ff';
  poly(g, x, y, [0, -0.62, 0.54, -0.31, 0.54, 0.31, 0, 0.62, -0.54, 0.31, -0.54, -0.31], u); g.fill(); g.stroke();
  g.fillStyle = `rgba(255,154,60,${0.65 + Math.sin(t * 3) * 0.3})`;
  disc(g, x, y, 0.2 * u); g.fill();
  g.fillStyle = '#eaf6ff';
  for (let i = 0; i < Math.min(level, 6); i++) g.fillRect(x - a + (0.16 + i * 0.24) * u, y + a - 0.3 * u, 0.15 * u, 0.15 * u);
}

/** Petite icône de tentacule pour la barre d'outils. */
export function drawTentacleIcon(g: Ctx, x: number, y: number, u: number): void {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const path = (): void => {
    g.beginPath();
    g.moveTo(x - 0.38 * u, y + 0.36 * u);
    g.bezierCurveTo(x - 0.3 * u, y - 0.2 * u, x + 0.1 * u, y + 0.3 * u, x + 0.36 * u, y - 0.34 * u);
  };
  g.strokeStyle = OUTLINE; g.lineWidth = 0.3 * u; path(); g.stroke();
  g.strokeStyle = tc('#b8437f'); g.lineWidth = 0.2 * u; path(); g.stroke();
  g.fillStyle = '#8fd14f';
  disc(g, x + 0.02 * u, y + 0.03 * u, 0.07 * u); g.fill();
}

export function drawRemoveIcon(g: Ctx, x: number, y: number, u: number): void {
  g.lineCap = 'round';
  g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.14 * u;
  g.beginPath();
  g.moveTo(x - 0.28 * u, y - 0.28 * u); g.lineTo(x + 0.28 * u, y + 0.28 * u);
  g.moveTo(x + 0.28 * u, y - 0.28 * u); g.lineTo(x - 0.28 * u, y + 0.28 * u);
  g.stroke();
}

/** Bastion : enceinte fortifiée d'environ 3x3 tuiles, quatre tours d'angle, donjon armé. */
export function drawBastion(g: Ctx, x: number, y: number, u: number, t: number): void {
  const a = 1.5 * u;
  g.lineJoin = 'miter';
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.fillRect(x - a + 0.2 * u, y - a + 0.28 * u, a * 2, a * 2);
  // enceinte
  g.fillStyle = '#1c2a44'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.1 * u;
  g.fillRect(x - a, y - a, a * 2, a * 2); g.strokeRect(x - a, y - a, a * 2, a * 2);
  g.fillStyle = '#31466e';
  g.fillRect(x - a + 0.3 * u, y - a + 0.3 * u, a * 2 - 0.6 * u, a * 2 - 0.6 * u);
  // créneaux
  g.fillStyle = '#5d79ad';
  for (let i = 0; i < 5; i++) {
    const o = -a + (0.5 + i * 0.55) * u;
    g.fillRect(x + o, y - a + 0.06 * u, 0.24 * u, 0.2 * u); g.fillRect(x + o, y + a - 0.26 * u, 0.24 * u, 0.2 * u);
    g.fillRect(x - a + 0.06 * u, y + o, 0.2 * u, 0.24 * u); g.fillRect(x + a - 0.26 * u, y + o, 0.2 * u, 0.24 * u);
  }
  // tours d'angle
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    g.fillStyle = '#3d6fd9'; g.lineWidth = 0.08 * u;
    disc(g, x + dx * a, y + dy * a, 0.52 * u); g.fill(); g.stroke();
    g.fillStyle = '#9fc6ff';
    disc(g, x + dx * a, y + dy * a, 0.22 * u); g.fill();
  }
  // donjon et ses deux canons qui balaient
  g.fillStyle = '#5fb0ff'; g.lineWidth = 0.08 * u;
  poly(g, x, y, [0, -0.85, 0.74, -0.42, 0.74, 0.42, 0, 0.85, -0.74, 0.42, -0.74, -0.42], u); g.fill(); g.stroke();
  const ang = Math.sin(t * 0.7) * 1.2;
  g.fillStyle = '#dbe8ff'; g.lineWidth = 0.05 * u;
  poly(g, x, y, [1.25, 0.09, 0.2, 0.13, 0.2, -0.13, 1.25, -0.09], u, ang); g.fill(); g.stroke();
  poly(g, x, y, [1.25, 0.09, 0.2, 0.13, 0.2, -0.13, 1.25, -0.09], u, ang + Math.PI); g.fill(); g.stroke();
  g.fillStyle = `rgba(255,90,60,${0.6 + Math.sin(t * 4) * 0.35})`;
  disc(g, x, y, 0.3 * u); g.fill(); g.stroke();
}

/**
 * Forteresse : citadelle d'environ 5x5 tuiles. `shield` 1 = dôme intact, 0 = aucun ;
 * `shatter` 0..1 pendant que le bouclier se brise (sinon -1).
 */
export function drawForteresse(g: Ctx, x: number, y: number, u: number, t: number, shield: boolean, shatter: number): void {
  const R = 2.5 * u;
  g.lineJoin = 'miter';
  g.fillStyle = 'rgba(0,0,0,0.4)';
  disc(g, x + 0.3 * u, y + 0.4 * u, R * 1.04); g.fill();
  const oct = (r: number, rot: number): void => {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = rot + (i * TAU) / 8; const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
    g.closePath();
  };
  g.strokeStyle = '#0a1420';
  g.fillStyle = '#16233c'; g.lineWidth = 0.14 * u; oct(R, TAU / 16); g.fill(); g.stroke();
  g.fillStyle = '#2a3d66'; g.lineWidth = 0.08 * u; oct(R * 0.82, TAU / 16); g.fill(); g.stroke();
  g.fillStyle = '#1f2f52'; oct(R * 0.56, 0); g.fill(); g.stroke();
  // huit tours
  for (let i = 0; i < 8; i++) {
    const a = TAU / 16 + (i * TAU) / 8;
    const tx = x + Math.cos(a) * R, ty = y + Math.sin(a) * R;
    g.fillStyle = i % 2 ? '#3d6fd9' : '#4f86ea'; g.lineWidth = 0.09 * u;
    disc(g, tx, ty, 0.58 * u); g.fill(); g.stroke();
    g.fillStyle = '#dbe8ff';
    poly(g, tx, ty, [0.85, 0.08, 0.1, 0.12, 0.1, -0.12, 0.85, -0.08], u, a + Math.sin(t * 0.6 + i) * 0.5); g.fill(); g.stroke();
    g.fillStyle = '#9fc6ff';
    disc(g, tx, ty, 0.2 * u); g.fill();
  }
  // citadelle et réacteur
  g.fillStyle = '#5fb0ff'; g.lineWidth = 0.1 * u;
  poly(g, x, y, [0, -1.2, 1.04, -0.6, 1.04, 0.6, 0, 1.2, -1.04, 0.6, -1.04, -0.6], u, t * 0.05); g.fill(); g.stroke();
  const p = 0.6 + Math.sin(t * 3) * 0.4;
  g.fillStyle = '#0a1420'; disc(g, x, y, 0.62 * u); g.fill();
  g.fillStyle = shield ? `rgba(120,${200 + (p * 55) | 0},255,1)` : `rgba(255,${100 + (p * 70) | 0},60,1)`;
  disc(g, x, y, (0.4 + p * 0.06) * u); g.fill();
  g.fillStyle = '#ffffff'; disc(g, x, y, 0.15 * u); g.fill();
  // dôme de bouclier
  const DR = 3.5 * u;
  if (shield) {
    const pulse = 0.5 + Math.sin(t * 2) * 0.5;
    g.fillStyle = `rgba(110,210,255,${0.1 + pulse * 0.05})`;
    disc(g, x, y, DR); g.fill();
    g.strokeStyle = `rgba(170,235,255,${0.55 + pulse * 0.35})`; g.lineWidth = 0.1 * u;
    disc(g, x, y, DR); g.stroke();
    g.strokeStyle = 'rgba(170,235,255,0.3)'; g.lineWidth = 0.05 * u;
    for (let i = 0; i < 6; i++) {
      const a = t * 0.25 + (i * TAU) / 6;
      g.beginPath(); g.arc(x, y, DR * 0.72, a, a + 0.6); g.stroke();
      g.beginPath(); g.arc(x, y, DR * 0.44, -a, -a + 0.8); g.stroke();
    }
    // reflet qui tourne
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.09 * u; g.lineCap = 'round';
    g.beginPath(); g.arc(x, y, DR * 0.9, t * 0.6, t * 0.6 + 0.5); g.stroke();
    g.lineCap = 'butt';
  } else if (shatter >= 0 && shatter < 1) {
    // le bouclier vole en éclats
    g.strokeStyle = `rgba(190,240,255,${1 - shatter})`; g.lineWidth = (0.16 * (1 - shatter) + 0.03) * u;
    for (let i = 0; i < 14; i++) {
      const a = (i * TAU) / 14 + (i % 3) * 0.2, r = DR * (1 + shatter * (0.5 + (i % 4) * 0.2));
      g.beginPath(); g.arc(x, y, r, a, a + 0.28 * (1 - shatter * 0.5)); g.stroke();
    }
  }
}
