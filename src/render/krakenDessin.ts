/**
 * Dessin du Kraken des lacs : une masse sombre sous la surface qui suit son cap, des remous et un sillage, huit tentacules à
 * ventouses qui jaillissent pour saisir (ils s'enroulent sur la proie pendant qu'elle est entraînée) ou fouettent un bastion,
 * des yeux luisants la nuit. Rendu seulement : rien ici ne touche la simulation, et rien n'est alloué par image.
 *
 * Chaque tentacule est une courbe de Bézier cubique échantillonnée en N + 1 points (tampons PX, PY, poids pré-calculés
 * une fois pour toutes), dessinée en segments de largeur décroissante, avec ses ventouses. Les positions des gestes viennent de
 * Creature.kr (tentacules : mode, but, tic de départ) : l'image se déduit du tic courant, sans état propre.
 * Teintes (teinter), modes de couleurs (la palette donne la couleur de la bibitte), styles visuels (Néon : bord lumineux ;
 * Encre : contours épais) et Effets réduits (`calm` : tout est figé, mais tout reste visible) sont respectés.
 */
import { CREATURES, KRAKEN } from '../content/content';
import { TA_ID, TA_T0, TA_X, TA_Y, dureeGeste } from '../sim/kraken';
import type { Creature, GameState } from '../sim/types';
import { couleurAmi } from './couleurs';
import type { PaletteCouleurs } from './couleurs';
import { styleCourant } from './style';
import { teinter as tc, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUTLINE = '#06161c';

/** Segments par tentacule. */
const N = 14;
const B0 = new Float64Array(N + 1), B1 = new Float64Array(N + 1), B2 = new Float64Array(N + 1), B3 = new Float64Array(N + 1);
for (let k = 0; k <= N; k++) {
  const t = k / N, u = 1 - t;
  B0[k] = u * u * u; B1[k] = 3 * u * u * t; B2[k] = 3 * u * t * t; B3[k] = t * t * t;
}
const PX = new Float64Array(N + 1), PY = new Float64Array(N + 1);

/** Corps du Kraken : rayon du manteau (tuiles) et distance d'ancrage des tentacules. */
export const KRAKEN_R = 1.7;
const ANCRE = 1.25;
/** Épaisseur du tentacule à la base (tuiles). */
const W0 = 0.44;

function ton(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Ce que le dessin du Kraken lit du monde (objet réutilisé par le moteur : rien n'est alloué par image). */
export interface CtxKraken {
  calm: boolean;
  pal: PaletteCouleurs;
  /** 0 (jour) à 1 (pleine nuit) : les yeux luisent */
  nuit: number;
  /** pixels par tuile à l'écran : sans ventouses de loin */
  z: number;
  /** vrai si la tuile (entière) est de l'eau : le corps et les remous ne sont dessinés que sur l'eau (jamais sur la rive) ; null : pas de découpe */
  eau: ((tx: number, ty: number) => boolean) | null;
}

/** Rayon (tuiles) de la découpe : un peu plus que l'onde de remous la plus large. */
const RAYON_COUPE = 7;

/** Découpe le contexte aux seules tuiles d'eau autour de (x, y), par rangées continues (pas de raccord visible). Rend vrai s'il faut un `restore`. */
export function couperAuxEaux(g: Ctx, x: number, y: number, eau: ((tx: number, ty: number) => boolean) | null): boolean {
  if (eau === null) return false;
  const cx = Math.floor(x), cy = Math.floor(y);
  g.save();
  g.beginPath();
  let n = 0;
  for (let ty = cy - RAYON_COUPE; ty <= cy + RAYON_COUPE; ty++) {
    let debut = 0, enCours = false;
    for (let tx = cx - RAYON_COUPE; tx <= cx + RAYON_COUPE + 1; tx++) {
      const w = tx <= cx + RAYON_COUPE && eau(tx, ty);
      if (w && !enCours) { debut = tx; enCours = true; } else if (!w && enCours) { g.rect(debut, ty, tx - debut, 1); n++; enCours = false; }
    }
  }
  if (n === 0) g.rect(x - 0.01, y - 0.01, 0.02, 0.02); // aucune eau (ne devrait pas arriver) : rien ne se dessine plutôt que la rive
  g.clip();
  return true;
}

/** Émersion lissée du Kraken (0 sous l'eau, 1 dehors) : un seul Kraken vit à la fois, l'état est celui du dernier vu. */
const sur = { id: -1, v: 0, t: 0 };
function emersion(c: Creature, time: number, calm: boolean): number {
  const cible = c.burrow === true ? 0 : 1;
  if (sur.id !== c.id) { sur.id = c.id; sur.v = cible; sur.t = time; return sur.v; }
  const dt = Math.max(0, Math.min(0.25, time - sur.t));
  sur.t = time;
  sur.v += Math.max(-1, Math.min(1, (cible - sur.v) * (calm ? 1 : 1))) * Math.min(1, dt * (calm ? 20 : 2.6));
  return sur.v;
}
/** Remise à zéro (tests). */
export function oublierKraken(): void { sur.id = -1; sur.v = 0; sur.t = 0; }

/** Sillage : dernière position vue, pour le sens du déplacement (un seul Kraken). */
const vu = { x: 0, y: 0, v: 0 };

// ------------------------------------------------------------------ la courbe d'un tentacule
function bezier(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void {
  for (let k = 0; k <= N; k++) {
    PX[k] = B0[k] * x0 + B1[k] * x1 + B2[k] * x2 + B3[k] * x3;
    PY[k] = B0[k] * y0 + B1[k] * y1 + B2[k] * y2 + B3[k] * y3;
  }
}

/** Trace la courbe PX, PY en segments de largeur décroissante : contour, corps, reflet de l'arête, ventouses (de près). */
function tentacule(g: Ctx, col: string, w0: number, alpha: number, ventouses: boolean, cache: boolean): void {
  const st = styleCourant();
  const neon = st === 'neon', encre = st === 'encre';
  const contour = encre ? '#15100c' : OUTLINE;
  const plus = encre ? 0.1 : 0.06;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.globalAlpha = alpha;
  // contour
  g.strokeStyle = contour;
  for (let k = 0; k < N; k++) {
    g.lineWidth = w0 * (1 - 0.86 * (k / N)) + plus;
    g.beginPath(); g.moveTo(PX[k], PY[k]); g.lineTo(PX[k + 1], PY[k + 1]); g.stroke();
  }
  // corps (Néon : chair sombre à bord lumineux)
  g.strokeStyle = neon ? '#1c0a30' : col;
  for (let k = 0; k < N; k++) {
    g.lineWidth = w0 * (1 - 0.86 * (k / N));
    g.beginPath(); g.moveTo(PX[k], PY[k]); g.lineTo(PX[k + 1], PY[k + 1]); g.stroke();
  }
  if (neon) {
    g.strokeStyle = tc('#ff4fd0'); g.globalAlpha = alpha * 0.8;
    for (let k = 0; k < N; k++) {
      g.lineWidth = Math.max(0.025, w0 * (1 - 0.86 * (k / N)) * 0.18);
      g.beginPath(); g.moveTo(PX[k], PY[k]); g.lineTo(PX[k + 1], PY[k + 1]); g.stroke();
    }
    g.globalAlpha = alpha;
  } else if (!cache) {
    // reflet humide sur le dos du tentacule
    g.strokeStyle = ton(col, encre ? 0.1 : 0.38); g.globalAlpha = alpha * 0.5;
    for (let k = 1; k < N - 1; k++) {
      g.lineWidth = Math.max(0.02, w0 * (1 - 0.86 * (k / N)) * 0.22);
      g.beginPath(); g.moveTo(PX[k] - 0.02, PY[k] - 0.04); g.lineTo(PX[k + 1] - 0.02, PY[k + 1] - 0.04); g.stroke();
    }
    g.globalAlpha = alpha;
  }
  // ventouses : deux rangées de petits disques pâles sous le tentacule
  if (ventouses && !cache) {
    g.fillStyle = encre ? '#e9dcc0' : neon ? tc('#ffd6f4') : ton(col, 0.62);
    g.beginPath();
    for (let k = 2; k < N - 1; k += 1) {
      const dx = PX[k + 1] - PX[k - 1], dy = PY[k + 1] - PY[k - 1];
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const w = w0 * (1 - 0.86 * (k / N));
      const r = Math.max(0.018, w * 0.2);
      const o = w * 0.22;
      g.moveTo(PX[k] + nx * o + r, PY[k] + ny * o); g.arc(PX[k] + nx * o, PY[k] + ny * o, r, 0, TAU);
      g.moveTo(PX[k] - nx * o + r, PY[k] - ny * o); g.arc(PX[k] - nx * o, PY[k] - ny * o, r, 0, TAU);
    }
    g.fill();
  }
  g.globalAlpha = 1;
}

// ------------------------------------------------------------------ le corps
/** Taches de la peau : décalages dans le repère du corps (avant, côté), rayon relatif. */
const TACHES = [0.1, 0.3, 0.1, -0.2, -0.45, 0.08, -0.15, -0.55, 0.09, 0.5, 0.05, 0.07, -0.7, 0.35, 0.07, 0.35, -0.4, 0.06];

/** Silhouette du manteau et de la tête, dans le repère du corps (x vers l'avant), centrée en (0, 0). */
function silhouette(g: Ctx, e: number): void {
  const r = KRAKEN_R * (0.94 + 0.06 * e);
  g.beginPath();
  g.ellipse(-0.35, 0, r * 1.18, r * 0.95, 0, 0, TAU);       // manteau
  g.moveTo(r * 1.15 + 0.7, 0);
  g.ellipse(r * 0.82, 0, 0.78, 0.74, 0, 0, TAU);              // tête
  g.moveTo(-r * 1.6, 0);
  g.ellipse(-r * 1.55, 0, r * 0.45, r * 0.3, 0, 0, TAU);    // queue
}

/**
 * Le corps, sous les humains : remous et sillage à la surface, masse sombre (translucide sous l'eau, plus nette et luisante dehors),
 * taches de peau, yeux. `x`, `y` : position interpolée ; `cap` : cap du corps (radians).
 */
export function dessinerKrakenCorps(g: Ctx, c: Creature, x: number, y: number, cap: number, time: number, k: CtxKraken): void {
  const t = k.calm ? 0 : time;
  const e = emersion(c, time, k.calm);
  const col = te(couleurAmi(k.pal, 'kraken', CREATURES.kraken.color));
  const vit = Math.min(1, Math.hypot(x - vu.x, y - vu.y) * 14);
  vu.x = x; vu.y = y; vu.v = vit;
  const coupe = couperAuxEaux(g, x, y, k.eau);
  // remous : trois ondes qui s'élargissent et s'éteignent (figées et discrètes en Effets réduits)
  g.lineWidth = 0.06;
  for (let j = 0; j < 3; j++) {
    const p = k.calm ? 0.3 + j * 0.3 : ((t * 0.32 + j / 3) % 1);
    const r = KRAKEN_R * 1.2 + p * 3.4;
    g.strokeStyle = 'rgba(205,235,245,' + ((1 - p) * (0.14 + 0.3 * e) * (k.calm ? 0.8 : 1)).toFixed(3) + ')';
    g.beginPath(); g.ellipse(x, y, r, r * 0.8, cap, 0, TAU); g.stroke();
  }
  // sillage : deux traits en V derrière le corps quand il nage (seulement en mouvement)
  if (!k.calm && vit > 0.12) {
    g.strokeStyle = 'rgba(215,240,250,' + (0.28 * vit).toFixed(3) + ')'; g.lineWidth = 0.07; g.lineCap = 'round';
    const bx = x - Math.cos(cap) * 1.8, by = y - Math.sin(cap) * 1.8;
    for (const s of [-1, 1]) {
      const a = cap + Math.PI + s * 0.42;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a) * 4.5, by + Math.sin(a) * 4.5); g.stroke();
    }
  }
  g.save();
  g.translate(x, y); g.rotate(cap);
  // ombre : la masse sous l'eau
  const sub = k.pal.mode === 'contraste' ? 0.78 : 0.62;
  g.fillStyle = 'rgba(3,14,20,' + (sub * (0.62 + 0.38 * e)).toFixed(3) + ')';
  silhouette(g, e);
  g.fill();
  if (k.pal.mode === 'contraste') { g.strokeStyle = 'rgba(235,250,255,0.85)'; g.lineWidth = 0.08; g.stroke(); }
  else if (styleCourant() === 'neon') { g.strokeStyle = tc('#ff4fd0'); g.globalAlpha = 0.45 + 0.3 * e; g.lineWidth = 0.06; g.stroke(); g.globalAlpha = 1; } // Néon : l'eau est sombre, un liseré lumineux garde la masse lisible
  // dehors : la peau humide apparaît, plus claire
  if (e > 0.02) {
    g.globalAlpha = Math.min(1, e);
    g.fillStyle = styleCourant() === 'neon' ? '#12082a' : col;
    g.beginPath();
    g.ellipse(-0.3, 0, KRAKEN_R * 1.05, KRAKEN_R * 0.82, 0, 0, TAU);
    g.moveTo(KRAKEN_R * 0.82 + 0.62, 0);
    g.ellipse(KRAKEN_R * 0.82, 0, 0.62, 0.58, 0, 0, TAU);
    g.fill();
    g.strokeStyle = styleCourant() === 'encre' ? '#15100c' : OUTLINE; g.lineWidth = styleCourant() === 'encre' ? 0.1 : 0.07; g.stroke();
    // dos : reflet et taches
    g.fillStyle = styleCourant() === 'neon' ? tc('#ff4fd0') : ton(col, 0.3);
    g.globalAlpha = Math.min(1, e) * 0.45;
    g.beginPath(); g.ellipse(-0.5, -0.28, KRAKEN_R * 0.7, KRAKEN_R * 0.2, -0.1, 0, TAU); g.fill();
    g.globalAlpha = Math.min(1, e) * 0.55;
    g.fillStyle = ton(col, -0.45);
    g.beginPath();
    for (let i = 0; i < TACHES.length; i += 3) {
      const px = TACHES[i] * KRAKEN_R * 2, py = TACHES[i + 1] * KRAKEN_R * 1.7, r = TACHES[i + 2] * KRAKEN_R * 2;
      g.moveTo(px + r, py); g.arc(px, py, r, 0, TAU);
    }
    g.fill();
    g.globalAlpha = 1;
  }
  // yeux : fentes luisantes (très pâles sous l'eau, vives dehors, plus encore la nuit)
  const lueur = Math.max(e, k.nuit * 0.55);
  if (lueur > 0.05) {
    const ex = KRAKEN_R * 0.98, ey = 0.36;
    for (const s of [-1, 1]) {
      g.globalAlpha = Math.min(1, lueur) * (0.18 + 0.2 * k.nuit);
      g.fillStyle = tc('#9dffb0');
      g.beginPath(); g.arc(ex, s * ey, 0.34, 0, TAU); g.fill();
      g.globalAlpha = Math.min(1, lueur);
      g.fillStyle = OUTLINE;
      g.beginPath(); g.ellipse(ex, s * ey, 0.17, 0.11, s * 0.35, 0, TAU); g.fill();
      g.fillStyle = tc(k.nuit > 0.4 ? '#c8ff5a' : '#e8ff7a');
      g.beginPath(); g.ellipse(ex + 0.02, s * ey, 0.11, 0.045, s * 0.35, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }
  g.restore();
  if (coupe) g.restore();
}

// ------------------------------------------------------------------ les tentacules
const ease = (u: number): number => 1 - (1 - u) * (1 - u);

/**
 * Les huit tentacules, par-dessus les humains : au repos ils ondulent (sous la surface, ou dressés si le Kraken a émergé),
 * puis jaillissent vers leur proie, qu'ils enroulent pendant qu'elle est entraînée, ou fouettent leur cible.
 */
export function dessinerKrakenTentacules(g: Ctx, state: GameState, c: Creature, x: number, y: number, cap: number, time: number, k: CtxKraken): void {
  const kr = c.kr;
  if (kr === undefined) return;
  const t = k.calm ? 0 : time;
  const e = Math.min(1, Math.max(0, sur.id === c.id ? sur.v : c.burrow === true ? 0 : 1));
  const col = te(couleurAmi(k.pal, 'kraken', CREATURES.kraken.color));
  const ta = kr.ta, tick = state.tick;
  const detail = k.z >= 18;
  for (let i = 0; i < KRAKEN.tentacules; i++) {
    const b = i * 5, mode = ta[b];
    const a = cap + (i + 0.5) * (TAU / KRAKEN.tentacules) + (k.calm ? 0 : Math.sin(t * 0.5 + i) * 0.07);
    const ca = Math.cos(a), sa = Math.sin(a);
    const ax = x + ca * ANCRE, ay = y + sa * ANCRE * 0.85;
    const ph = i * 1.7;
    let alpha = 0.45 + 0.55 * e;
    if (mode === 0) {
      // au repos : une courbe lente, plus longue et dressée une fois le Kraken dehors
      const L = 2.4 + 1.7 * e;
      const w1 = k.calm ? 0.3 : Math.sin(t * 1.3 + ph), w2 = k.calm ? -0.3 : Math.sin(t * 1.1 + ph * 1.3 + 1.2), w3 = k.calm ? 0.2 : Math.sin(t * 0.9 + ph + 2);
      bezier(ax, ay, ax + ca * L * 0.35 - sa * 0.7 * w1, ay + sa * L * 0.35 + ca * 0.7 * w1, ax + ca * L * 0.7 - sa * 0.9 * w2, ay + sa * L * 0.7 + ca * 0.9 * w2 - 0.4 * e,
        ax + ca * L - sa * 0.6 * w3, ay + sa * L + ca * 0.6 * w3 - 0.9 * e);
      tentacule(g, col, W0 * (0.75 + 0.25 * e), alpha * (0.55 + 0.45 * e), detail && e > 0.3, e < 0.5);
      continue;
    }
    const ec = tick - ta[b + TA_T0];
    const dur = dureeGeste(mode);
    if (ec < 0 || ec > dur + 2) continue;
    let tx = ta[b + TA_X], ty = ta[b + TA_Y];
    alpha = 1;
    if (mode === 1) {
      // saisie : le tentacule jaillit en arc, puis suit sa victime (lue dans l'état) et s'enroule sur elle
      const h = state.humans.get(ta[b + TA_ID]);
      if (h !== undefined) { tx = h.x; ty = h.y; }
      const u1 = Math.min(1, ec / KRAKEN.sort), eu = ease(u1);
      const dx = tx - ax, dy = ty - ay, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const arc = (1 - eu) * Math.min(2.4, d * 0.34) + (k.calm ? 0 : Math.sin(t * 8 + ph) * 0.12 * (1 - eu));
      const ex = ax + dx * eu, ey = ay + dy * eu;
      bezier(ax, ay, ax + dx * 0.3 * eu + nx * arc, ay + dy * 0.3 * eu + ny * arc, ax + dx * 0.72 * eu - nx * arc * 0.7, ay + dy * 0.72 * eu - ny * arc * 0.7 - 0.5 * (1 - eu), ex, ey);
      // ombre portée du tentacule sur l'eau : il est en l'air
      g.save(); g.translate(0.2, 0.34);
      tentacule(g, 'rgb(2,12,18)', W0 * 0.9, 0.28, false, true);
      g.restore();
      tentacule(g, col, W0 * 1.08, 1, detail, false);
      if (u1 >= 1) enroulement(g, col, tx, ty, ec - KRAKEN.sort, t, k.calm);
      continue;
    }
    // fouet : le tentacule se dresse, frappe sa cible, puis se retire
    {
      const p = ec / dur;
      const dx = tx - ax, dy = ty - ay;
      let ex: number, ey: number;
      const hx = ax + dx * 0.3, hy = ay + dy * 0.3 - 2.3;
      if (p < 0.4) { const q = ease(p / 0.4); ex = ax + (hx - ax) * q; ey = ay + (hy - ay) * q; }
      else if (p < 0.56) { const q = (p - 0.4) / 0.16; ex = hx + (tx - hx) * q; ey = hy + (ty - hy) * q * q; }
      else { const q = ease((p - 0.56) / 0.44); ex = tx + (ax + ca * 2.4 - tx) * q; ey = ty + (ay + sa * 2.4 - ty) * q; }
      const m = p < 0.56 ? 1 : 1 - (p - 0.56) / 0.44;
      bezier(ax, ay, ax + (ex - ax) * 0.25, ay + (ey - ay) * 0.25 - 0.9 * m, ax + (ex - ax) * 0.7, ay + (ey - ay) * 0.7 - 0.7 * m * (p < 0.4 ? 1 : 0.4), ex, ey);
      g.save(); g.translate(0.2, 0.3);
      tentacule(g, 'rgb(2,12,18)', W0 * 0.9, 0.25, false, true);
      g.restore();
      tentacule(g, col, W0 * 1.1, 1, detail, false);
      // coup : un anneau clair sur le point d'impact
      if (p >= 0.52 && p < 0.9) {
        const q = (p - 0.52) / 0.38;
        g.strokeStyle = 'rgba(235,250,255,' + ((1 - q) * 0.7).toFixed(3) + ')'; g.lineWidth = 0.07;
        g.beginPath(); g.ellipse(tx, ty, 0.3 + q * 1.1, (0.3 + q * 1.1) * 0.75, 0, 0, TAU); g.stroke();
      }
    }
  }
}

/** Trois spires du tentacule autour de la proie ; elles se resserrent, puis la proie s'enfonce (cercle d'eau qui se referme). */
function enroulement(g: Ctx, col: string, x: number, y: number, e: number, t: number, calm: boolean): void {
  const p = Math.min(1, e / KRAKEN.tire);
  const r = 0.42 - 0.12 * p;
  const st = styleCourant();
  g.lineCap = 'round';
  for (let j = 0; j < 3; j++) {
    const oy = (j - 1) * 0.2 - 0.05;
    const sw = calm ? 0 : Math.sin(t * 6 + j * 2) * 0.03;
    g.strokeStyle = st === 'encre' ? '#15100c' : OUTLINE; g.lineWidth = 0.17;
    g.beginPath(); g.ellipse(x, y + oy, r + sw, r * 0.55, 0, 0.15, Math.PI - 0.15); g.stroke();
    g.strokeStyle = st === 'neon' ? '#1c0a30' : col; g.lineWidth = 0.12;
    g.beginPath(); g.ellipse(x, y + oy, r + sw, r * 0.55, 0, 0.15, Math.PI - 0.15); g.stroke();
    g.strokeStyle = st === 'neon' ? tc('#ff4fd0') : ton(col, 0.55); g.lineWidth = 0.025;
    g.beginPath(); g.ellipse(x, y + oy - 0.03, r + sw, r * 0.55, 0, 0.3, Math.PI - 0.3); g.stroke();
  }
  // l'eau se referme sur lui à la fin de l'entraînement
  if (p > 0.65) {
    const q = (p - 0.65) / 0.35;
    g.strokeStyle = 'rgba(215,240,250,' + ((1 - q * 0.5) * 0.6).toFixed(3) + ')'; g.lineWidth = 0.06;
    g.beginPath(); g.ellipse(x, y + 0.1, 0.4 + q * 0.7, (0.4 + q * 0.7) * 0.7, 0, 0, TAU); g.stroke();
  }
}

// ------------------------------------------------------------------ visée et icône
export interface ViseKraken { to: { x: number; y: number } | null; ok: boolean }

/** Visée : trajectoire directe jusqu'à la tuile survolée (vert si le lac est relié, rouge sinon) et un anneau de remous. */
export function dessinerViseeKraken(g: Ctx, state: GameState, v: ViseKraken, time: number, calm: boolean): void {
  if (v.to === null) return;
  let c: Creature | undefined;
  for (const q of state.creatures.values()) if (q.type === 'kraken' && q.hp > 0) { c = q; break; }
  if (c === undefined) return;
  const t = calm ? 0 : time;
  const col = v.ok ? 'rgba(150,230,255,0.95)' : 'rgba(255,110,90,0.95)';
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = col; g.lineWidth = 0.08; g.setLineDash([0.22, 0.16]);
  if (!calm) g.lineDashOffset = -t * 0.8;
  g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(v.to.x + 0.5, v.to.y + 0.5); g.stroke();
  g.setLineDash([]); g.lineDashOffset = 0;
  g.lineWidth = 0.07;
  for (let j = 0; j < 2; j++) {
    const p = calm ? 0.35 + j * 0.3 : ((t * 0.7 + j * 0.5) % 1);
    const r = 0.35 + p * 0.9;
    g.globalAlpha = 1 - p * 0.7;
    g.beginPath(); g.ellipse(v.to.x + 0.5, v.to.y + 0.5, r, r * 0.8, 0, 0, TAU); g.stroke();
  }
  g.globalAlpha = 1;
  if (!v.ok) { const q = v.to; g.beginPath(); g.moveTo(q.x + 0.25, q.y + 0.25); g.lineTo(q.x + 0.75, q.y + 0.75); g.moveTo(q.x + 0.75, q.y + 0.25); g.lineTo(q.x + 0.25, q.y + 0.75); g.stroke(); }
  g.restore();
}

/** Icône du Kraken (Codex, silhouette de repli de drawCreature) : le corps et cinq tentacules en volutes, `u` tuiles par unité. */
export function dessinerIconeKraken(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  g.save();
  g.translate(x, y); g.scale(u, u);
  const L = 1.15;
  for (let i = 0; i < 5; i++) {
    const a = ang + Math.PI * 0.62 + i * (Math.PI * 0.19);
    const ca = Math.cos(a), sa = Math.sin(a), w = Math.sin(t * 1.4 + i * 1.3) * 0.25;
    bezier(ca * 0.4, sa * 0.4, ca * 0.8 - sa * w, sa * 0.8 + ca * w, ca * 1.1 + sa * w, sa * 1.1 - ca * w, ca * L + sa * 0.3, sa * L - ca * 0.3);
    tentacule(g, col, 0.2 / 1, 1, false, true);
  }
  g.rotate(ang);
  g.fillStyle = OUTLINE;
  g.beginPath(); g.ellipse(-0.1, 0, 0.58, 0.46, 0, 0, TAU); g.moveTo(0.78, 0); g.ellipse(0.42, 0, 0.36, 0.34, 0, 0, TAU); g.fill();
  g.fillStyle = col;
  g.beginPath(); g.ellipse(-0.1, 0, 0.5, 0.38, 0, 0, TAU); g.moveTo(0.7, 0); g.ellipse(0.42, 0, 0.28, 0.26, 0, 0, TAU); g.fill();
  g.fillStyle = tc('#d6ff4a');
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(0.5, s * 0.14, 0.07, 0.035, s * 0.3, 0, TAU); g.fill(); }
  g.restore();
}
