/**
 * Dessin de la Reine des tempêtes : un corps sombre couronné, deux grandes ailes membraneuses parcourues d'éclairs, et la
 * tempête qui la suit (anneau de nuages noirs, pluie battante, éclairs en chaîne, Cyclone en spirale).
 *
 * Le corps, les ailes (trois images de veines électriques), le nuage et la spirale du Cyclone sont pré-rendus en lutins
 * (une planche par taille, couleur, genre d'éclair et style) : une image ne fait que poser ces lutins et tracer quelques
 * traits dans des tampons alloués une fois. Sans canvas (tests), le même dessin vectoriel se fait directement.
 *
 * Genre des éclairs : 0 orage (bleu pâle), 1 givre (blizzard, cyan glacé), 2 volcanique (rouge). Le tracé des éclairs est
 * celui de l'orage (orageMath.ts). Effets réduits : ailes figées, pas de pluie ni d'étincelles, éclair lissé, aucun flash.
 */
import { TEMPETE } from '../content/content';
import { hash2 } from '../sim/rng';
import { genreEclair, planCyclone, reineTempete } from '../sim/tempete';
import type { Creature, GameState, Pt } from '../sim/types';
import { ECLAIR_S, ETINCELLES, TRACE_CAP, eclatEclair, etincelle, flashEcran, traceEclair } from './orageMath';
import type { ModeCouleurs } from './couleurs';
import { cleStyle, styleCourant } from './style';
import type { Style } from './style';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUTLINE = '#170a18';

/** Ce que la silhouette lit de la Reine : résolution, Effets réduits, vulnérable (recharge du Cyclone), genre des éclairs. */
export interface EtatTempete {
  /** pixels par tuile à l'écran (choisit la taille des lutins) ; 0 : 32 px par défaut */
  px: number;
  calm: boolean;
  /** recharge du Cyclone en cours : les veines des ailes pâlissent */
  fragile: boolean;
  genre: number;
}

/** Demi-envergure (tuiles) : sert au cadrage et au rayon de sélection. */
export const TEMPETE_ENVERGURE = 2.8;

/** Couleurs de l'éclair par genre : halo large puis cœur. */
const HALO = ['#7da6ff', '#8fe6ff', '#ff4a26'];
const COEUR = ['#ffffff', '#f2fdff', '#ffe2a8'];
const VEINE = ['#bfe0ff', '#d8fbff', '#ff8a4a'];

function ton(hex: string, k: number): string {
  if (hex.length !== 7 || hex.charCodeAt(0) !== 35) return hex;
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ------------------------------------------------------------------ pièces (repère local : x vers l'avant, 1 unité = k pixels)
/** Aile droite : l'épaule est en (0, 0), la membrane part vers +y. `image` choisit le tracé des veines électriques (0 à 2). */
function pieceAile(g: Ctx, k: number, col: string, image: number, genre: number, encre: boolean): void {
  g.lineJoin = 'round'; g.lineCap = 'round';
  // membrane sombre, bord de fuite festonné
  g.fillStyle = encre ? ton(col, -0.15) : ton(col, -0.62);
  g.strokeStyle = OUTLINE; g.lineWidth = Math.max(0.8, 0.07 * k);
  g.globalAlpha = 0.92;
  g.beginPath();
  g.moveTo(0.35 * k, 0);
  g.quadraticCurveTo(0.95 * k, 0.55 * k, 0.7 * k, 1.3 * k);
  g.quadraticCurveTo(0.55 * k, 2.2 * k, -0.05 * k, 2.75 * k);
  g.quadraticCurveTo(-0.1 * k, 2.25 * k, -0.5 * k, 2.1 * k);
  g.quadraticCurveTo(-0.45 * k, 1.75 * k, -0.95 * k, 1.6 * k);
  g.quadraticCurveTo(-0.8 * k, 1.2 * k, -1.3 * k, 0.95 * k);
  g.quadraticCurveTo(-1.0 * k, 0.6 * k, -1.25 * k, 0.15 * k);
  g.lineTo(-0.5 * k, 0);
  g.closePath(); g.fill();
  g.globalAlpha = 1;
  g.stroke();
  // reflet de la membrane
  g.globalAlpha = 0.22; g.fillStyle = ton(col, 0.25);
  g.beginPath(); g.ellipse(0.05 * k, 1.25 * k, 0.5 * k, 0.9 * k, 0.25, 0, TAU); g.fill();
  g.globalAlpha = 1;
  // doigts de l'aile (nervures)
  g.strokeStyle = encre ? OUTLINE : ton(col, -0.2); g.lineWidth = Math.max(0.7, 0.05 * k);
  g.beginPath();
  g.moveTo(0.3 * k, 0.05 * k); g.quadraticCurveTo(0.75 * k, 0.7 * k, 0.68 * k, 1.3 * k);
  g.moveTo(0.68 * k, 1.3 * k); g.lineTo(-0.05 * k, 2.7 * k);
  g.moveTo(0.68 * k, 1.3 * k); g.lineTo(-0.5 * k, 2.08 * k);
  g.moveTo(0.68 * k, 1.3 * k); g.lineTo(-0.95 * k, 1.58 * k);
  g.moveTo(0.5 * k, 0.7 * k); g.lineTo(-1.28 * k, 0.95 * k);
  g.stroke();
  // veines électriques : deux filets brisés de l'épaule vers les pointes, différents à chaque image
  const fins: number[] = [-0.05, 2.6, -0.5, 2.0, -0.95, 1.5, -1.2, 0.9];
  for (let passe = 0; passe < 2; passe++) {
    g.strokeStyle = passe === 0 ? tc(VEINE[genre]) : '#ffffff';
    g.globalAlpha = passe === 0 ? 0.55 : 0.9;
    g.lineWidth = Math.max(0.6, (passe === 0 ? 0.11 : 0.035) * k);
    g.beginPath();
    for (let v = 0; v < 2; v++) {
      const f = (image + v * 2 + (image === 2 ? 1 : 0)) % 4;
      const ex = fins[f * 2] * k, ey = fins[f * 2 + 1] * k;
      let ax = 0.4 * k, ay = 0.25 * k;
      g.moveTo(ax, ay);
      const pas = 6;
      for (let i = 1; i <= pas; i++) {
        const t = i / pas;
        // le filet suit le coude de l'aile puis file vers sa pointe
        const mx = 0.4 * k + (0.66 * k - 0.4 * k) * Math.min(1, t * 2), my = 0.25 * k + (1.2 * k - 0.25 * k) * Math.min(1, t * 2);
        const bx = t <= 0.5 ? mx : 0.66 * k + (ex - 0.66 * k) * (t - 0.5) * 2, by = t <= 0.5 ? my : 1.2 * k + (ey - 1.2 * k) * (t - 0.5) * 2;
        const j = i === pas ? 0 : (hash2(image * 7 + v, i, 53) - 0.5) * 0.3 * k;
        ax = bx + j; ay = by - j * 0.6;
        g.lineTo(ax, ay);
      }
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** Le corps, tête vers +x, centré en (0, 0) : abdomen annelé, thorax, couronne de cornes, yeux, cœur d'orage sur le dos. */
function pieceCorps(g: Ctx, k: number, col: string, genre: number, encre: boolean): void {
  g.lineJoin = 'round'; g.lineCap = 'round';
  const sombre = encre ? ton(col, -0.1) : ton(col, -0.55), plus = encre ? ton(col, -0.3) : ton(col, -0.72);
  g.strokeStyle = OUTLINE; g.lineWidth = Math.max(0.8, 0.07 * k);
  // queue fourchue
  g.fillStyle = plus;
  g.beginPath();
  g.moveTo(-1.1 * k, 0.22 * k); g.quadraticCurveTo(-1.9 * k, 0.3 * k, -2.35 * k, 0.5 * k);
  g.quadraticCurveTo(-2.0 * k, 0.08 * k, -1.75 * k, 0);
  g.quadraticCurveTo(-2.0 * k, -0.08 * k, -2.35 * k, -0.5 * k);
  g.quadraticCurveTo(-1.9 * k, -0.3 * k, -1.1 * k, -0.22 * k);
  g.closePath(); g.fill(); g.stroke();
  // abdomen
  g.fillStyle = sombre;
  g.beginPath(); g.ellipse(-0.55 * k, 0, 0.95 * k, 0.42 * k, 0, 0, TAU); g.fill(); g.stroke();
  // anneaux
  g.strokeStyle = encre ? OUTLINE : ton(col, -0.05); g.lineWidth = Math.max(0.6, 0.045 * k);
  g.beginPath();
  for (const f of [-1.1, -0.8, -0.5, -0.2]) { const w = 0.4 * Math.sqrt(Math.max(0, 1 - ((f + 0.55) / 0.95) ** 2)); g.moveTo(f * k, -w * k); g.quadraticCurveTo((f - 0.1) * k, 0, f * k, w * k); }
  g.stroke();
  // thorax
  g.strokeStyle = OUTLINE; g.lineWidth = Math.max(0.8, 0.07 * k);
  g.fillStyle = encre ? ton(col, 0.05) : ton(col, -0.4);
  g.beginPath(); g.ellipse(0.42 * k, 0, 0.62 * k, 0.5 * k, 0, 0, TAU); g.fill(); g.stroke();
  // cœur d'orage : un noyau qui luit sur le dos
  g.globalAlpha = 0.5; g.fillStyle = tc(VEINE[genre]);
  g.beginPath(); g.arc(0.35 * k, 0, 0.32 * k, 0, TAU); g.fill();
  g.globalAlpha = 1; g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(0.35 * k, 0, 0.15 * k, 0, TAU); g.fill();
  // tête et couronne de cornes
  g.fillStyle = ton(col, 0.5); g.strokeStyle = OUTLINE; g.lineWidth = Math.max(0.7, 0.05 * k);
  for (const s of [-1, 1]) {
    for (const [bx, by, px, py] of [[1.2, 0.3, 0.75, 0.95], [1.4, 0.2, 1.5, 0.8], [1.55, 0.1, 2.05, 0.4]] as const) {
      g.beginPath();
      g.moveTo((bx - 0.12) * k, s * by * k); g.lineTo(px * k, s * py * k); g.lineTo((bx + 0.12) * k, s * (by - 0.06) * k);
      g.closePath(); g.fill(); g.stroke();
    }
  }
  g.fillStyle = sombre; g.lineWidth = Math.max(0.8, 0.07 * k);
  g.beginPath(); g.ellipse(1.3 * k, 0, 0.42 * k, 0.36 * k, 0, 0, TAU); g.fill(); g.stroke();
  // yeux
  g.fillStyle = tc(VEINE[genre]);
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(1.45 * k, s * 0.17 * k, 0.12 * k, 0.07 * k, s * 0.5, 0, TAU); g.fill(); }
  g.fillStyle = '#ffffff';
  for (const s of [-1, 1]) { g.beginPath(); g.arc(1.48 * k, s * 0.17 * k, 0.035 * k, 0, TAU); g.fill(); }
}

// ------------------------------------------------------------------ lutins
interface Lutin { corps: HTMLCanvasElement; ailes: HTMLCanvasElement[]; k: number }
const lutins = new Map<string, Lutin>();

function toile(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Marges des planches, en unités : l'aile tient dans [-1.5, 1.2] x [-0.1, 2.9], le corps dans [-2.5, 2.2] x [-1.1, 1.1]. */
const AILE = { x0: -1.5, y0: -0.1, w: 2.7, h: 3.0 };
const CORPS = { x0: -2.5, y0: -1.1, w: 4.7, h: 2.2 };

function lutinsPour(col: string, px: number, genre: number): Lutin | null {
  const want = Math.max(8, Math.min(64, px > 0 ? px : 32));
  const k = Math.pow(2, Math.ceil(Math.log2(want)));
  const st = styleCourant();
  const key = col + '|' + k + '|' + genre + cleStyle(st);
  let l = lutins.get(key);
  if (l !== undefined) return l;
  const corps = toile(CORPS.w * k, CORPS.h * k);
  const gc = corps?.getContext('2d');
  if (!corps || !gc) return null;
  gc.translate(-CORPS.x0 * k, -CORPS.y0 * k);
  pieceCorps(gc, k, col, genre, st === 'encre');
  const ailes: HTMLCanvasElement[] = [];
  for (let i = 0; i < 3; i++) {
    const a = toile(AILE.w * k, AILE.h * k);
    const ga = a?.getContext('2d');
    if (!a || !ga) return null;
    ga.translate(-AILE.x0 * k, -AILE.y0 * k);
    pieceAile(ga, k, col, i, genre, st === 'encre');
    ailes.push(a);
  }
  if (lutins.size >= 16) lutins.clear();
  l = { corps, ailes, k };
  lutins.set(key, l);
  return l;
}

/** Vide tous les lutins (changement de teinte, de mode de couleurs ou de style). */
export function purgerLutinsTempete(): void { lutins.clear(); nuages.clear(); spirale = null; }

// ------------------------------------------------------------------ la Reine
/**
 * La Reine des tempêtes. (x, y) : son centre, `u` : pixels par tuile du repère, `ang` : son cap, `t` : horloge (0 : figée).
 * Avec `e` (en jeu), les lutins sont à la taille de l'écran ; sans lui (Codex, bestiaire), le dessin est direct.
 */
export function drawTempete(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, e?: EtatTempete): void {
  const genre = e !== undefined ? e.genre : 0;
  const calm = e !== undefined ? e.calm : false;
  const anime = t !== 0 && !calm;
  const L = e !== undefined ? lutinsPour(col, e.px, genre) : null;
  // ombre portée, très décalée : elle plane haut
  g.fillStyle = 'rgba(8,4,10,0.3)';
  g.beginPath(); g.ellipse(x + 1.0 * u, y + 2.0 * u, 2.3 * u, 0.6 * u, 0, 0, TAU); g.fill();
  // halo électrique
  const p = anime ? 0.5 + Math.sin(t * 2.3) * 0.5 : 0.5;
  g.fillStyle = HALO[genre];
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = 0.05 + p * 0.025;
    g.beginPath(); g.arc(x, y, u * (3.0 + p * 0.12 - i * 0.7), 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  // ailes : battement lent (la membrane se resserre et s'ouvre), veines électriques qui changent d'image
  const flap = anime ? Math.sin(t * 1.5) : 0.2;
  const image = anime ? Math.floor(t * 7) % 3 : 0;
  const veine = e !== undefined && e.fragile ? 0.75 : 1;
  for (let s = -1; s <= 1; s += 2) {
    g.save();
    g.translate(x, y); g.rotate(ang);
    g.translate(0.25 * u, s * 0.28 * u);
    g.rotate(s * (-0.08 + 0.1 * flap));
    g.scale(1, s * (0.9 + 0.1 * flap));
    g.globalAlpha = veine;
    if (L !== null) g.drawImage(L.ailes[image], AILE.x0 * u, AILE.y0 * u, AILE.w * u, AILE.h * u);
    else pieceAile(g, u, col, image, genre, styleCourant() === 'encre');
    g.restore();
  }
  g.globalAlpha = 1;
  g.save();
  g.translate(x, y); g.rotate(ang);
  if (L !== null) g.drawImage(L.corps, CORPS.x0 * u, CORPS.y0 * u, CORPS.w * u, CORPS.h * u);
  else pieceCorps(g, u, col, genre, styleCourant() === 'encre');
  g.restore();
}

// ------------------------------------------------------------------ la tempête
export interface OptsTempete { calme: boolean; lowDetail: boolean; mode: ModeCouleurs; style: Style }

const nuages = new Map<string, HTMLCanvasElement>();
/** Couleur (r, g, b) des nuages par style, puis variante volcanique. */
const NUAGE: Record<Style, string> = { classique: '16,18,32', neon: '22,8,52', encre: '58,46,34' };
const NUAGE_VOLCAN = '44,14,10';

/** Anneau de nuages noirs, pré-rendu : dense au bord, clair au centre (l'œil de la tempête, où plane la Reine). */
function lutinNuage(style: Style, genre: number): HTMLCanvasElement | null {
  const key = style + genre;
  const deja = nuages.get(key);
  if (deja !== undefined) return deja;
  const S = 256;
  const c = toile(S, S);
  const g = c?.getContext('2d');
  if (!c || !g || typeof g.createRadialGradient !== 'function') return null;
  const rgb = genre === 2 && style !== 'encre' ? NUAGE_VOLCAN : NUAGE[style];
  for (let i = 0; i < 46; i++) {
    const a = hash2(i, 3, 71) * TAU;
    const centre = i >= 38;
    const d = centre ? hash2(i, 5, 73) * 0.3 : 0.5 + hash2(i, 5, 73) * 0.36;
    const r = (centre ? 0.2 : 0.13 + hash2(i, 7, 79) * 0.13) * S / 2;
    const cx = S / 2 + Math.cos(a) * d * S / 2, cy = S / 2 + Math.sin(a) * d * S / 2;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, `rgba(${rgb},${centre ? 0.1 : 0.46})`);
    gr.addColorStop(0.55, `rgba(${rgb},${centre ? 0.05 : 0.24})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  }
  if (style === 'neon') {
    // liseré lumineux du bord
    g.strokeStyle = genre === 2 ? 'rgba(255,90,60,0.22)' : 'rgba(60,220,255,0.2)'; g.lineWidth = 3;
    g.beginPath(); g.arc(S / 2, S / 2, S * 0.43, 0, TAU); g.stroke();
  }
  if (nuages.size >= 9) nuages.clear();
  nuages.set(key, c);
  return c;
}

let spirale: HTMLCanvasElement | null = null;
/** Spirale du Cyclone, pré-rendue : trois bras qui s'enroulent vers le centre. */
function lutinSpirale(): HTMLCanvasElement | null {
  if (spirale !== null) return spirale;
  const S = 128;
  const c = toile(S, S);
  const g = c?.getContext('2d');
  if (!c || !g) return null;
  g.lineCap = 'round';
  for (let bras = 0; bras < 3; bras++) {
    for (let i = 0; i < 26; i++) {
      const t0 = i / 26, t1 = (i + 1) / 26;
      const a0 = bras * TAU / 3 + t0 * 4.4, a1 = bras * TAU / 3 + t1 * 4.4;
      const r0 = (0.08 + t0 * 0.4) * S, r1 = (0.08 + t1 * 0.4) * S;
      g.strokeStyle = `rgba(232,240,252,${(0.75 * (1 - t0 * 0.7)).toFixed(3)})`;
      g.lineWidth = 2 + t0 * 9;
      g.beginPath();
      g.moveTo(S / 2 + Math.cos(a0) * r0, S / 2 + Math.sin(a0) * r0);
      g.lineTo(S / 2 + Math.cos(a1) * r1, S / 2 + Math.sin(a1) * r1);
      g.stroke();
    }
  }
  spirale = c;
  return c;
}

/** Tampons du tracé des éclairs et des étincelles (alloués une fois). */
const TRACE = new Float32Array(TRACE_CAP * 5);
const ETIN = new Float32Array(4);
/** Dernier éclair vu : clé (tic et graine) et horloge de dessin à laquelle il est apparu. */
let eclairCle = -1, eclairVu = -1e9;
/** Position lissée du Cyclone (le tourbillon glisse entre deux tics). */
let cyX = 0, cyY = 0, cyVu = -1;

/** Âge (secondes d'horloge de dessin) du dernier éclair de la Reine, ou -1 s'il n'est plus à montrer. Un éclair déjà ancien (sauvegarde rechargée) n'est pas rejoué. */
export function ageEclairTempete(state: GameState, c: Creature, time: number): number {
  const a = c.tp?.arc;
  if (a === undefined || a.p.length < 2) return -1;
  const cle = a.t * 65536 + a.n;
  if (cle !== eclairCle) {
    eclairCle = cle;
    eclairVu = state.tick - a.t > 20 ? -1e9 : time;
  }
  const age = time - eclairVu;
  return age >= 0 && age < 1.5 ? age : -1;
}

/**
 * Opacité du flash d'écran doux de la tempête (0 à 0,09) : un tiers de celui de l'orage, et rien du tout en Effets réduits.
 * `visible` : la Reine est dans la vue.
 */
export function flashTempete(age: number, doux: boolean, visible: boolean): number {
  if (doux || !visible || !(age >= 0)) return 0;
  return flashEcran(age, false) * 0.3;
}

function tracer(g: Ctx, n: number, x0: number, y0: number, x1: number, y1: number, k: number, genre: number, ep: number, z: number, encre: boolean): void {
  const nSeg = traceEclair(n, x0, y0, x1, y1, TRACE);
  const t = TRACE;
  for (let passe = 0; passe < 2; passe++) {
    g.strokeStyle = passe === 0 ? (encre ? '#2a2018' : HALO[genre]) : COEUR[genre];
    g.globalAlpha = (passe === 0 ? (encre ? 0.6 : 0.55) : 0.95) * k;
    g.lineWidth = Math.max((passe === 0 ? 5 : 1.4) / z, passe === 0 ? 0.3 : 0.1) * ep;
    g.beginPath();
    for (let i = 0; i < nSeg; i++) {
      if (passe === 0 && t[i * 5 + 4] <= 0.9) continue;
      g.moveTo(t[i * 5], t[i * 5 + 1]); g.lineTo(t[i * 5 + 2], t[i * 5 + 3]);
    }
    g.stroke();
  }
}

/** L'éclair de la Reine et sa chaîne d'arcs, en coordonnées du monde. */
function eclairs(g: Ctx, c: Creature, age: number, z: number, o: OptsTempete): void {
  const a = c.tp?.arc;
  if (a === undefined) return;
  const k = eclatEclair(age, o.calme);
  if (k <= 0) return;
  const genre = a.k === 1 || a.k === 2 ? a.k : 0;
  const ep = o.mode === 'contraste' ? 1.5 : 1;
  const encre = o.style === 'encre';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const p = a.p;
  // le trait tombe du nuage sur la première cible
  tracer(g, a.n, p[0] + (((a.n % 97) / 97) - 0.5) * 3.2, p[1] - 7, p[0], p[1], k, genre, ep, z, encre);
  // puis les arcs sautent d'une unité à l'autre
  for (let i = 2; i + 1 < p.length; i += 2) tracer(g, a.n + i * 31, p[i - 2], p[i - 1], p[i], p[i + 1], k * 0.85, genre, ep * 0.8, z, encre);
  // impacts : éclat bref, étincelles au premier (pas en Effets réduits)
  if (age < ECLAIR_S) {
    g.fillStyle = COEUR[genre];
    g.globalAlpha = 0.5 * k;
    for (let i = 0; i + 1 < p.length; i += 2) { g.beginPath(); g.arc(p[i], p[i + 1], (i === 0 ? 0.55 : 0.35) * (0.6 + age), 0, TAU); g.fill(); }
    if (!o.calme && !o.lowDetail) {
      g.strokeStyle = genre === 2 ? '#ffb060' : '#ffe9a0';
      g.lineWidth = Math.max(1.4 / z, 0.05);
      for (let i = 0; i < ETINCELLES; i++) {
        etincelle(a.n, i, age, 0.5, ETIN);
        g.globalAlpha = ETIN[3];
        const ex = p[0] + ETIN[0], ey = p[1] + ETIN[1];
        g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - ETIN[2] * 0.5, ey - ETIN[2] * 0.8); g.stroke();
      }
    }
  }
  g.globalAlpha = 1;
}

const PLUIE = ['#c4d6f2', '#ffffff', '#ffb27a'];

/** Pluie battante (ou neige en blizzard, braises sur le volcan) dans le disque de la tempête : un seul tracé. */
function pluie(g: Ctx, cx: number, cy: number, R: number, time: number, z: number, genre: number, o: OptsTempete): void {
  const n = o.lowDetail ? 60 : 150;
  const R2 = R * R;
  const vent = genre === 1 ? 1.5 : 0.45, chute = genre === 1 ? 0.5 : genre === 2 ? 0.8 : 2.2, long = genre === 1 ? 0.12 : genre === 2 ? 0.18 : 0.62;
  g.strokeStyle = o.style === 'encre' ? '#2a2018' : PLUIE[genre];
  g.globalAlpha = o.style === 'encre' ? 0.4 : genre === 0 ? 0.42 : 0.6;
  g.lineWidth = Math.max(1 / z, genre === 0 ? 0.035 : 0.07);
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const hx = hash2(i, 11, 3), hy = hash2(i, 13, 5), sp = 0.7 + hash2(i, 17, 7) * 0.6;
    let ph = hy + time * sp * chute;
    ph -= Math.floor(ph);
    const dx = (hx * 2 - 1) * R - (ph - 0.5) * vent * 2, dy = (ph * 2 - 1) * R;
    if (dx * dx + dy * dy > R2) continue;
    const px = cx + dx, py = cy + dy;
    g.moveTo(px, py); g.lineTo(px - long * vent * 0.5, py + long);
  }
  g.stroke();
  g.globalAlpha = 1;
}

/** Le Cyclone : une spirale empilée qui tourne, un anneau de poussière au sol, quelques débris arrachés. */
function dessinerCyclone(g: Ctx, x: number, y: number, time: number, z: number, o: OptsTempete): void {
  const R = TEMPETE.cyclone.rayon;
  const sp = lutinSpirale();
  // emprise au sol
  g.fillStyle = 'rgba(20,22,36,0.28)';
  g.beginPath(); g.ellipse(x, y + 0.2, R, R * 0.62, 0, 0, TAU); g.fill();
  g.strokeStyle = o.style === 'encre' ? '#2a2018' : '#dfe8f6'; g.globalAlpha = 0.5; g.lineWidth = Math.max(1.5 / z, 0.08);
  g.beginPath(); g.ellipse(x, y + 0.2, R, R * 0.62, 0, 0, TAU); g.stroke();
  const etages = o.calme ? 2 : 4;
  for (let i = 0; i < etages; i++) {
    const r = R * (0.55 + 0.3 * i);
    const rot = o.calme ? i * 0.8 : time * (6.5 - i * 1.1) + i * 1.3;
    g.globalAlpha = 0.85 - i * 0.14;
    g.save();
    g.translate(x + (o.calme ? 0 : Math.sin(time * 3 + i) * 0.12 * i), y - i * 0.85);
    g.scale(1, 0.62);
    g.rotate(rot);
    if (sp !== null) g.drawImage(sp, -r, -r, r * 2, r * 2);
    else { g.strokeStyle = '#e8f0fc'; g.lineWidth = 0.2; g.beginPath(); g.arc(0, 0, r * 0.8, 0, 4.4); g.stroke(); }
    g.restore();
  }
  if (!o.calme && !o.lowDetail) {
    // débris soulevés : des points qui tournent et montent
    g.fillStyle = o.style === 'encre' ? '#2a2018' : '#b8a888';
    g.globalAlpha = 0.85;
    for (let i = 0; i < 12; i++) {
      const h = hash2(i, 29, 61);
      let m = h + time * (0.5 + hash2(i, 31, 67) * 0.5);
      m -= Math.floor(m);
      const a = i * 2.4 + time * (5 + h * 3), r = R * (0.35 + m * 0.75);
      g.beginPath(); g.arc(x + Math.cos(a) * r, y - m * 2.8 + Math.sin(a) * r * 0.62, 0.07 + h * 0.07, 0, TAU); g.fill();
    }
  }
  g.globalAlpha = 1;
}

/**
 * La tempête de chaque Reine en vue : anneau de nuages, pluie, éclairs, Cyclone. Appelée après les unités, en coordonnées
 * du monde (`z` : pixels par tuile). Renvoie l'âge du dernier éclair d'une Reine visible (-1 sinon), pour le flash d'écran.
 */
export function dessinerTempetes(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, z: number, o: OptsTempete): number {
  let age = -1;
  const R = TEMPETE.rayon;
  for (const c of state.creatures.values()) {
    if (c.tp === undefined || c.hp <= 0) continue;
    const cy = c.tp.cy;
    const vue = c.x > x0 - R - 2 && c.x < x1 + R + 2 && c.y > y0 - R - 2 && c.y < y1 + R + 2;
    if (vue) {
      const genre = genreEclair(state);
      const nu = lutinNuage(o.style, genre);
      const D = R * 2.5;
      if (nu !== null) {
        // deux couches qui tournent lentement en sens inverse (une seule, fixe, en Effets réduits)
        g.globalAlpha = o.style === 'encre' ? 0.55 : 0.85;
        g.save(); g.translate(c.x, c.y); g.rotate(o.calme ? 0 : time * 0.035);
        g.drawImage(nu, -D / 2, -D / 2, D, D);
        g.restore();
        if (!o.calme && !o.lowDetail) {
          g.globalAlpha = o.style === 'encre' ? 0.35 : 0.55;
          g.save(); g.translate(c.x + 0.4, c.y - 0.3); g.rotate(2 - time * 0.05);
          g.drawImage(nu, -D * 0.44, -D * 0.44, D * 0.88, D * 0.88);
          g.restore();
        }
        g.globalAlpha = 1;
      } else {
        g.fillStyle = 'rgba(16,18,32,0.25)';
        g.beginPath(); g.arc(c.x, c.y, R, 0, TAU); g.fill();
      }
      if (!o.calme) pluie(g, c.x, c.y, R, time, z, genre, o);
      const a = ageEclairTempete(state, c, time);
      if (a >= 0) { eclairs(g, c, a, z, o); age = a; }
    }
    if (cy !== undefined) {
      // glissement entre deux tics : la position dessinée rattrape celle de la simulation
      if (cyVu !== c.id || Math.abs(cyX - cy.x) + Math.abs(cyY - cy.y) > 3) { cyX = cy.x; cyY = cy.y; cyVu = c.id; }
      else { cyX += (cy.x - cyX) * 0.35; cyY += (cy.y - cyY) * 0.35; }
      const r = TEMPETE.cyclone.rayon + 3;
      if (cyX > x0 - r && cyX < x1 + r && cyY > y0 - r && cyY < y1 + r + 4) dessinerCyclone(g, cyX, cyY, time, z, o);
    } else if (cyVu === c.id) cyVu = -1;
  }
  return age;
}

// ------------------------------------------------------------------ visée du Cyclone
export interface ViseCyclone { to: Pt | null; ok: boolean }

/** Visée du Cyclone : le couloir qu'il balaiera depuis la Reine vers la tuile survolée, et le cercle de portée de la visée. */
export function dessinerViseeCyclone(g: Ctx, state: GameState, v: ViseCyclone, time: number, calm: boolean): void {
  const c = reineTempete(state);
  if (c === undefined) return;
  const C = TEMPETE.cyclone;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  // portée de la visée
  g.strokeStyle = 'rgba(200,225,255,0.5)'; g.lineWidth = 0.08;
  g.setLineDash([0.5, 0.4]); g.lineDashOffset = calm ? 0 : -time * 0.8;
  g.beginPath(); g.arc(c.x, c.y, C.portee, 0, TAU); g.stroke();
  g.setLineDash([]);
  if (v.to !== null) {
    const tx = v.to.x + 0.5, ty = v.to.y + 0.5;
    const d = Math.hypot(tx - c.x, ty - c.y) || 1;
    const dx = (tx - c.x) / d, dy = (ty - c.y) / d;
    const ok = v.ok && planCyclone(state, v.to.x, v.to.y).ok;
    const ex = c.x + dx * C.longueur, ey = c.y + dy * C.longueur;
    const nx = -dy * C.rayon, ny = dx * C.rayon;
    g.fillStyle = ok ? 'rgba(190,225,255,0.16)' : 'rgba(255,90,80,0.14)';
    g.strokeStyle = ok ? 'rgba(220,240,255,0.85)' : 'rgba(255,110,100,0.85)';
    g.lineWidth = 0.1;
    g.beginPath();
    g.moveTo(c.x + nx, c.y + ny); g.lineTo(ex + nx, ey + ny);
    g.arc(ex, ey, C.rayon, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
    g.lineTo(c.x - nx, c.y - ny);
    g.closePath(); g.fill(); g.stroke();
    // flèche du sens de balayage
    g.lineWidth = 0.16;
    g.beginPath();
    g.moveTo(c.x + dx * 2, c.y + dy * 2); g.lineTo(ex, ey);
    g.moveTo(ex, ey); g.lineTo(ex - dx * 1.2 + nx * 0.3, ey - dy * 1.2 + ny * 0.3);
    g.moveTo(ex, ey); g.lineTo(ex - dx * 1.2 - nx * 0.3, ey - dy * 1.2 - ny * 0.3);
    g.stroke();
  }
  g.restore();
}
