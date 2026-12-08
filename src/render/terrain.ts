/**
 * Terrain et tapis vivant, dessinés par morceaux sur des canvas hors écran.
 * Le terrain ne dépend que de la graine : son cache n'est jamais invalidé.
 * Le tapis est redessiné quand la signature de ses tuiles change.
 */
import { CHUNK, ckey, NodeKind, tkey, Terrain } from '../sim/types';
import type { Chunk, GameState } from '../sim/types';
import { bullesDuMorceau, fumerollesDuMorceau, generateChunk, glaceAt, grappesDuMorceau, obsidienneAt, vaseAt } from '../sim/world';
import { biomeOf } from '../content/content';
import { biomeStyle } from './palette';
import { cristauxDeLaGrappe } from './cristal';
import { ajouterFixes, remplirFixes } from './ambiance';
import { semerBords, semerSol } from './eau';
import type { BiomeStyle, DetailKind, TreeShape } from './palette';
import { teinter as tc } from './teintes';
import { couleurArbre, paramsStyle, voilerRgb } from './style';
import type { Style } from './style';
import { tuilePapier } from './postStyle';

/** pixels par tuile dans les caches */
const TP = 16;
const SIZE = CHUNK * TP;
const MAX_TEX = 170;
/** côté (en morceaux) de la fenêtre de calcul des signatures du tapis */
const ACC = 64;

export function hash2(x: number, y: number, s: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const nkey = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);

interface Tex { canvas: HTMLCanvasElement; small: HTMLCanvasElement | null; used: number }
interface TapisTex { canvas: HTMLCanvasElement | null; sig: number; drawn: number; cx: number; cy: number }

type RGB = [number, number, number];
const hexRgb = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const scale = (c: RGB, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, d = 0): string => `rgb(${(c[0] + d) | 0},${(c[1] + d) | 0},${(c[2] + d) | 0})`;

// ------------------------------------------------------------ outils de dessin du terrain
/** pixels par tuile du champ de couleur (agrandi ensuite jusqu'à TP) et côté de ce champ */
const FR = 4;
const FS = CHUNK * FR;
/** échantillons du champ : une par tuile, plus une tuile de marge de chaque côté */
const SG = CHUNK + 2;
/** marge (en tuiles) de la grille de types lue autour du morceau */
const GM = 5;
const GW = CHUNK + 2 * GM;
const padBuf = new Uint8Array(GW * GW);
const depthBuf = new Float32Array(SG * SG);
const sampR = new Float32Array(SG * SG), sampG = new Float32Array(SG * SG), sampB = new Float32Array(SG * SG);
/** pour chaque pixel du champ : indice de l'échantillon à gauche et fraction vers le suivant */
const idxA = new Int32Array(FS), fracA = new Float32Array(FS);
for (let p = 0; p < FS; p++) { const u = (p + 0.5) / FR + 0.5; idxA[p] = Math.floor(u); fracA[p] = u - Math.floor(u); }
let fieldCv: HTMLCanvasElement | null = null;
let fieldCtx: CanvasRenderingContext2D | null = null;
let fieldImg: ImageData | null = null;
function ensureField(): void {
  if (fieldCv) return;
  fieldCv = document.createElement('canvas');
  fieldCv.width = FS; fieldCv.height = FS;
  fieldCtx = fieldCv.getContext('2d')!;
  fieldImg = fieldCtx.createImageData(FS, FS);
}

let grainCv: HTMLCanvasElement | null = null;
/** Grain fin neutre (points clairs et sombres très transparents), 256 pixels de côté = 16 tuiles. */
function grainTex(): HTMLCanvasElement {
  if (grainCv) return grainCv;
  const n = 256;
  grainCv = document.createElement('canvas');
  grainCv.width = n; grainCv.height = n;
  const c = grainCv.getContext('2d')!;
  const img = c.createImageData(n, n);
  const d = img.data;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const h = hash2(x, y, 4242), k = hash2(x, y, 4243);
      const o = (y * n + x) * 4;
      const light = h > 0.5;
      d[o] = d[o + 1] = d[o + 2] = light ? 255 : 0;
      d[o + 3] = Math.round(light ? 6 + k * 10 : 8 + k * 14);
    }
  }
  c.putImageData(img, 0, 0);
  return grainCv;
}

/** Remplissage d'un coin rentrant : carré de rayon r au coin (x, y), moins le disque centré à (x + sx r, y + sy r). */
function fillet(p: Path2D, x: number, y: number, sx: number, sy: number, r: number): void {
  const cx = x + sx * r, cy = y + sy * r;
  p.moveTo(x, y);
  p.lineTo(cx, y);
  p.arc(cx, cy, r, Math.atan2(-sy, 0), Math.atan2(0, -sx), sx * sy > 0);
  p.closePath();
}

/** Un détail de sol, centré à peu près en (x, y) en pixels de la texture ; hh varie la forme. */
function drawDetail(g: CanvasRenderingContext2D, kind: DetailKind, x: number, y: number, hh: number): void {
  switch (kind) {
    case 'tuft': {
      g.strokeStyle = hh > 0.5 ? 'rgba(128,176,84,0.5)' : 'rgba(98,150,66,0.5)'; g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x - 1.5, y + 2); g.lineTo(x - 2.5 - hh, y - 3);
      g.moveTo(x, y + 2); g.lineTo(x + 0.5, y - 4.5 - hh);
      g.moveTo(x + 1.5, y + 2); g.lineTo(x + 3 + hh, y - 2.5);
      g.stroke();
      break;
    }
    case 'drytuft': {
      g.strokeStyle = hh > 0.5 ? 'rgba(196,164,92,0.5)' : 'rgba(170,132,72,0.5)'; g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(x - 1, y + 2); g.lineTo(x - 3.5, y - 3 - hh);
      g.moveTo(x, y + 2); g.lineTo(x - 0.5, y - 5);
      g.moveTo(x + 1, y + 2); g.lineTo(x + 3.5, y - 3);
      g.stroke();
      break;
    }
    case 'flower': {
      g.fillStyle = hh < 0.34 ? 'rgba(236,232,206,0.8)' : hh < 0.67 ? 'rgba(236,200,76,0.8)' : 'rgba(224,128,170,0.8)';
      g.fillRect(x - 1, y - 1, 2.4, 2.4);
      g.fillStyle = 'rgba(70,110,50,0.6)'; g.fillRect(x - 0.4, y + 1.4, 1.2, 2);
      break;
    }
    case 'pebble': {
      g.fillStyle = 'rgba(10,8,8,0.28)'; g.beginPath(); g.ellipse(x + 0.6, y + 1, 2.8, 1.8, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(170,166,156,0.34)'; g.beginPath(); g.ellipse(x, y, 2.4 + hh, 1.6 + hh * 0.5, 0, 0, TAU); g.fill();
      break;
    }
    case 'crack':
    case 'glowcrack': {
      const a = hh * 6.28;
      g.beginPath();
      let px = x, py = y;
      g.moveTo(px, py);
      for (let i = 0; i < 4; i++) { const b = a + (i % 2 ? 0.7 : -0.6) * (0.5 + hh); px += Math.cos(b) * 3.2; py += Math.sin(b) * 3.2; g.lineTo(px, py); }
      g.strokeStyle = kind === 'crack' ? 'rgba(20,10,6,0.5)' : 'rgba(8,4,4,0.7)'; g.lineWidth = 1.2; g.stroke();
      if (kind === 'glowcrack') { g.strokeStyle = 'rgba(236,104,44,0.55)'; g.lineWidth = 0.6; g.stroke(); }
      break;
    }
    case 'puddle': {
      g.fillStyle = 'rgba(14,34,34,0.6)'; g.beginPath(); g.ellipse(x, y, 4.5 + hh * 2.5, 2.6 + hh, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(150,200,196,0.28)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(x, y, 4.5 + hh * 2.5, 2.6 + hh, 0, 0.2, 2.6); g.stroke();
      break;
    }
    case 'reed': {
      g.strokeStyle = 'rgba(112,134,70,0.6)'; g.lineWidth = 1;
      g.beginPath();
      for (let i = -1; i <= 1; i++) { g.moveTo(x + i * 1.8, y + 3); g.lineTo(x + i * 2.6 + (hh - 0.5) * 2, y - 5 - (i === 0 ? 2 : 0) - hh * 2); }
      g.stroke();
      g.fillStyle = 'rgba(96,66,36,0.85)'; g.fillRect(x - 0.6, y - 7.5 - hh * 2, 1.6, 2.6);
      break;
    }
    case 'moss': {
      g.fillStyle = 'rgba(92,140,62,0.26)';
      g.beginPath(); g.ellipse(x, y, 4 + hh * 2, 2.6 + hh, 0.4, 0, TAU); g.ellipse(x + 3, y - 1.5, 2.6, 1.8, 0, 0, TAU); g.fill();
      break;
    }
    case 'scree': {
      g.fillStyle = 'rgba(150,158,176,0.38)';
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const px = x + (i - 1.5) * 2.6 + (hh - 0.5) * 2, py = y + ((i * 7 + 3) % 5 - 2) * 0.9;
        g.moveTo(px - 1.8, py + 1.3); g.lineTo(px - 0.3, py - 1.6); g.lineTo(px + 2, py + 0.4); g.closePath();
      }
      g.fill();
      g.fillStyle = 'rgba(8,10,16,0.25)'; g.fillRect(x - 3, y + 2, 6.5, 1);
      break;
    }
    case 'snow': {
      g.fillStyle = 'rgba(226,236,248,0.4)';
      g.beginPath(); g.ellipse(x, y, 4 + hh * 3.5, 2.2 + hh * 1.6, 0.15, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(x - 1, y - 0.8, 2 + hh, 1, 0.15, 0, TAU); g.fill();
      break;
    }
    case 'leaf': {
      const rot = hh * 3.14;
      g.fillStyle = 'rgba(88,168,64,0.42)';
      g.beginPath(); g.ellipse(x, y, 5.2, 2.4, rot, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(180,230,120,0.34)'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(x - Math.cos(rot) * 4.6, y - Math.sin(rot) * 4.6); g.lineTo(x + Math.cos(rot) * 4.6, y + Math.sin(rot) * 4.6); g.stroke();
      break;
    }
    case 'fern': {
      g.strokeStyle = 'rgba(104,186,72,0.5)'; g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 5; i++) { const a = -2.5 + i * 0.5 + hh * 0.3; g.moveTo(x, y + 2); g.lineTo(x + Math.cos(a) * 6, y + 2 + Math.sin(a) * 6); }
      g.stroke();
      break;
    }
    case 'mushroom': {
      g.fillStyle = 'rgba(232,224,200,0.7)'; g.fillRect(x - 0.6, y, 1.4, 2.4);
      g.fillStyle = hh > 0.5 ? 'rgba(214,70,104,0.9)' : 'rgba(232,150,60,0.9)';
      g.beginPath(); g.arc(x, y, 2.6, Math.PI, 0); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,248,230,0.85)'; g.fillRect(x - 1.2, y - 1.6, 1, 1); g.fillRect(x + 0.6, y - 0.9, 0.9, 0.9);
      break;
    }
    case 'ash': {
      g.fillStyle = 'rgba(176,168,170,0.22)';
      g.beginPath(); g.ellipse(x, y, 4 + hh * 3, 2.4 + hh, 0.3, 0, TAU); g.ellipse(x + 2.5, y + 1.5, 2.6, 1.6, 0, 0, TAU); g.fill();
      break;
    }
    case 'scar': {
      g.fillStyle = 'rgba(6,4,6,0.34)';
      g.beginPath(); g.ellipse(x, y, 3.8 + hh * 2.5, 2.4 + hh, hh * 3, 0, TAU); g.fill();
      break;
    }
    case 'ember': {
      g.fillStyle = 'rgba(255,120,40,0.16)'; g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill();
      g.fillStyle = hh > 0.5 ? 'rgba(255,170,70,0.9)' : 'rgba(255,110,40,0.9)'; g.fillRect(x - 0.8, y - 0.8, 1.7, 1.7);
      break;
    }
    case 'ripple': {
      g.strokeStyle = 'rgba(232,176,112,0.32)'; g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 6, y); g.quadraticCurveTo(x - 2, y - 2.4 - hh * 2, x + 1, y); g.quadraticCurveTo(x + 4, y + 2.2, x + 7, y);
      g.moveTo(x - 4, y + 4); g.quadraticCurveTo(x, y + 2, x + 3, y + 4);
      g.stroke();
      g.strokeStyle = 'rgba(30,12,6,0.25)'; g.beginPath(); g.moveTo(x - 5, y + 1.6); g.quadraticCurveTo(x - 1, y - 1, x + 2, y + 1.6); g.stroke();
      break;
    }
    case 'shard': {
      // éclats de cristal posés sur le sol : trois petites pointes claires, une ombre bleue
      g.fillStyle = 'rgba(8,6,24,0.3)'; g.fillRect(x - 3, y + 2, 7, 1.2);
      g.fillStyle = hh > 0.5 ? 'rgba(150,132,255,0.8)' : 'rgba(120,200,255,0.75)';
      g.beginPath();
      g.moveTo(x - 2.6, y + 2); g.lineTo(x - 1.6, y - 2.4 - hh * 2); g.lineTo(x - 0.4, y + 2);
      g.moveTo(x - 0.2, y + 2); g.lineTo(x + 1.2, y - 3.6 - hh * 2); g.lineTo(x + 2.4, y + 2);
      g.moveTo(x + 2, y + 2); g.lineTo(x + 3, y - 1.2); g.lineTo(x + 3.9, y + 2);
      g.fill();
      g.fillStyle = 'rgba(236,230,255,0.7)'; g.fillRect(x - 1.8, y - 1.4 - hh * 2, 0.7, 2.6); g.fillRect(x + 1, y - 2.4 - hh * 2, 0.7, 3.2);
      break;
    }
    case 'scum': {
      // film d'algues vertes sur l'eau croupie : une plaque irrégulière, quelques grosses bulles claires
      g.fillStyle = 'rgba(150,176,52,0.3)';
      g.beginPath(); g.ellipse(x, y, 4.6 + hh * 3, 2.7 + hh * 1.4, hh * 3, 0, TAU); g.ellipse(x + 3.2, y + 1.6, 2.8, 1.7, 0.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(214,232,120,0.4)';
      g.beginPath(); g.arc(x - 1, y - 0.6, 0.9, 0, TAU); g.arc(x + 2.2, y + 0.9, 0.7, 0, TAU); g.fill();
      break;
    }
    case 'mud': {
      g.fillStyle = 'rgba(16,26,18,0.32)'; g.beginPath(); g.ellipse(x, y, 5 + hh * 3, 3 + hh * 1.5, hh, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(140,180,120,0.2)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(x, y, 5 + hh * 3, 3 + hh * 1.5, hh, 3.4, 5.6); g.stroke();
      break;
    }
    case 'strata': {
      g.strokeStyle = 'rgba(190,206,236,0.3)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x - 6, y - 2); g.lineTo(x + 5 + hh * 2, y - 2.6); g.moveTo(x - 4, y + 1); g.lineTo(x + 7, y + 0.6); g.moveTo(x - 5, y + 4); g.lineTo(x + 2, y + 4.3); g.stroke();
      g.strokeStyle = 'rgba(6,10,24,0.3)'; g.beginPath(); g.moveTo(x - 6, y - 1); g.lineTo(x + 5, y - 1.6); g.moveTo(x - 4, y + 2); g.lineTo(x + 7, y + 1.6); g.stroke();
      break;
    }
    case 'litter': {
      const rot = hh * 3.14;
      g.fillStyle = hh > 0.5 ? 'rgba(10,40,24,0.4)' : 'rgba(90,200,110,0.2)';
      g.beginPath(); g.ellipse(x, y, 3.6, 1.7, rot, 0, TAU); g.ellipse(x + 3.5, y + 2.5, 3, 1.4, rot + 1.1, 0, TAU); g.ellipse(x - 3, y + 2, 2.6, 1.3, rot + 2, 0, TAU); g.fill();
      break;
    }
    case 'dust': {
      g.fillStyle = 'rgba(216,170,120,0.16)';
      g.beginPath(); g.ellipse(x, y, 5 + hh * 3, 2.6 + hh, 0, 0, TAU); g.fill();
      break;
    }
  }
}

const tapisHas = new Uint8Array((CHUNK + 6) * (CHUNK + 6));
const iceBuf = new Uint8Array((CHUNK + 6) * (CHUNK + 6));
const TAU = Math.PI * 2;

/** Motif de hachures à la plume (diagonales fines, raccord parfait d'une tuile à l'autre) pour le sol de l'Encre. */
function hachurePattern(g: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  const n = TP / 2; // divise la taille du morceau : les hachures se raccordent d'un morceau à l'autre
  const c = document.createElement('canvas');
  c.width = n; c.height = n;
  const h = c.getContext('2d');
  if (!h) return null;
  h.strokeStyle = 'rgba(120,96,62,0.55)';
  h.lineWidth = Math.max(1, TP / 40);
  h.beginPath();
  h.moveTo(-1, n + 1); h.lineTo(n + 1, -1);
  h.moveTo(-1, 1); h.lineTo(1, -1);
  h.moveTo(n - 1, n + 1); h.lineTo(n + 1, n - 1);
  h.stroke();
  return g.createPattern(c, 'repeat');
}

export class ChunkCache {
  seed = 0;
  /** planète courante : elle fixe le biome, donc la génération et les couleurs */
  planet = 1;
  private solA: RGB = [57, 53, 38]; private solB: RGB = [66, 71, 44]; private solC: RGB = [80, 63, 43];
  private rocheA: RGB = [92, 86, 80]; private rocheB: RGB = [70, 66, 66];
  private eauA: RGB = [30, 62, 68]; private eauB: RGB = [18, 38, 48]; private eauShallow: RGB = [44, 86, 90];
  private style: BiomeStyle = biomeStyle('prairie');
  /** couleur de fond (sol moyen) et teintes des arbres, lues dans la palette du biome */
  solCss = 'rgb(60,57,40)';
  treeDark = '#28572b'; treeMid = '#3a7636'; treeLight = '#5c9549';
  /** silhouette des arbres du biome */
  treeShape: TreeShape = 'round';
  private data = new Map<string, Chunk>();
  private nodeLists = new Map<string, Uint16Array>();
  private otherLists = new Map<string, Uint16Array>();
  private tex = new Map<string, Tex>();
  private tapis = new Map<number, TapisTex>();
  private frame = 0;
  private built = 0;
  private tapisBuilt = 0;
  private lastTapisRef: Set<number> | null = null;
  private lastTapisSize = -1;
  private lastScan = -100;
  private acc = new Uint32Array(ACC * ACC);
  private accUsed = new Uint8Array(ACC * ACC);
  private accList: number[] = [];

  /** brume d'ambiance dessinée ou non ; un changement refait les textures du sol */
  hazeOn = true;
  setHaze(on: boolean): void {
    if (on === this.hazeOn) return;
    this.hazeOn = on;
    this.tex.clear();
  }

  /** vrai : les lichens du Massif ne sont pas cuits dans le sol, la passe animée (lichens.ts) les dessine et les fait onduler */
  lichensVivants = false;
  /** Retourne vrai si le réglage a changé (textures vidées : le décor composé doit être refait). */
  setLichensVivants(on: boolean): boolean {
    if (on === this.lichensVivants) return false;
    this.lichensVivants = on;
    this.tex.clear();
    return true;
  }
  /**
   * Couleur (r, g, b) d'un lichen telle qu'elle aurait été cuite dans le sol : le vert d'origine, voilé par la brume
   * d'ambiance, puis par la désaturation et le voile du style (Néon, Encre), comme le reste de la texture.
   */
  teinteLichen(out: number[]): void {
    let r = 156, g = 174, b = 106;
    const hz = this.style.haze;
    if (this.hazeOn) { r += (hz[0] - r) * hz[3]; g += (hz[1] - g) * hz[3]; b += (hz[2] - b) * hz[3]; }
    const ps = paramsStyle(this.styleId);
    if (ps.sol.desat > 0) { const l = 0.299 * r + 0.587 * g + 0.114 * b, k = 1 - ps.sol.desat; r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k; }
    const v = ps.sol.voile;
    r += (v[0] - r) * v[3]; g += (v[1] - g) * v[3]; b += (v[2] - b) * v[3];
    out[0] = Math.round(r); out[1] = Math.round(g); out[2] = Math.round(b);
  }

  /** détails fixes soignés (eau trouble du marais, rives irrégulières, cailloux, feuilles) ; faux en qualité Basse */
  jolie = false;
  private biomeId = 'prairie';
  /** Retourne vrai si le réglage a changé (les textures du sol sont alors refaites : le décor composé doit l'être aussi). */
  setJolie(on: boolean): boolean {
    if (on === this.jolie) return false;
    this.jolie = on;
    this.tex.clear();
    return true;
  }

  /** style visuel en vigueur (voir style.ts) */
  styleId: Style = 'classique';
  /** Change le style : couleurs de fond et d'arbres refaites, textures du sol vidées. Vrai si le style a changé. */
  setStyle(s: Style): boolean {
    if (s === this.styleId) return false;
    this.styleId = s;
    this.tex.clear(); this.hachure = null; this.papier = null;
    this.reset(this.seed, this.planet);
    return true;
  }
  private hachure: CanvasPattern | null = null;
  private papier: CanvasPattern | null = null;

  reset(seed: number, planet = 1): void {
    this.seed = seed;
    this.planet = planet;
    try {
      const biome = biomeOf(planet);
      const pal = biome.palette;
      this.style = biomeStyle(biome.id);
      this.biomeId = biome.id;
      this.treeShape = this.style.tree;
      const sol = hexRgb(pal.sol), sol2 = hexRgb(pal.sol2), roche = hexRgb(pal.roche), eau = hexRgb(pal.eau), arbre = hexRgb(pal.arbre);
      this.solA = scale(sol, 1.12); this.solB = scale(sol2, 1.12);
      this.solC = mix(this.solA, this.style.tone, 0.4);
      this.rocheA = scale(roche, 1.1); this.rocheB = scale(roche, 0.82);
      this.eauA = eau; this.eauB = scale(eau, 0.68); this.eauShallow = mix(scale(eau, 1.05), this.style.foam, 0.1);
      // style visuel : le fond uni suit le voile posé sur les textures, les arbres changent de teinte
      this.solCss = css(voilerRgb(this.styleId, mix(this.solA, this.solB, 0.5)));
      this.treeDark = css(couleurArbre(this.styleId, scale(arbre, 0.66), 0.66)); this.treeMid = css(couleurArbre(this.styleId, scale(arbre, 0.9), 0.9)); this.treeLight = css(couleurArbre(this.styleId, mix(arbre, [235, 245, 190], 0.28), 1.2));
      // volcan : arbres calcinés, charbon et cœur de braise
      // caverne de cristal : champignons violets aux reflets bleu pâle
      if (this.treeShape === 'fungus') this.treeLight = css(couleurArbre(this.styleId, [150, 226, 255], 1.2));
      if (this.treeShape === 'charred') {
        this.treeDark = css(couleurArbre(this.styleId, [18, 12, 12], 0.5)); this.treeMid = css(couleurArbre(this.styleId, [70, 54, 50], 0.9)); this.treeLight = css(couleurArbre(this.styleId, [236, 110, 44], 1.4));
      }
    } catch { /* palette absente : couleurs par défaut */ }
    this.data.clear(); this.nodeLists.clear(); this.otherLists.clear(); this.tex.clear(); this.tapis.clear();
    this.lastTapisRef = null; this.lastTapisSize = -1; this.lastScan = -100;
  }

  beginFrame(): void { this.frame++; this.built = 0; this.tapisBuilt = 0; }

  /** Données du morceau : celles de l'état si chargé (quantités à jour), sinon générées. */
  chunk(state: GameState, cx: number, cy: number): Chunk {
    const k = ckey(cx, cy);
    const live = state.chunks.get(k);
    if (live) return live;
    let c = this.data.get(k);
    if (!c) {
      c = generateChunk(this.seed, cx, cy, this.planet);
      this.data.set(k, c);
      if (this.data.size > 600) {
        // purge grossière des plus anciens
        let n = 0;
        for (const kk of this.data.keys()) { this.data.delete(kk); this.nodeLists.delete(kk); this.otherLists.delete(kk); if (++n > 200) break; }
      }
    }
    return c;
  }

  /** Index des tuiles du morceau qui portent un nœud à la génération. */
  nodeList(cx: number, cy: number, c: Chunk): Uint16Array {
    const k = ckey(cx, cy);
    let l = this.nodeLists.get(k);
    if (!l) {
      const tmp: number[] = [];
      // d'après la génération d'origine : un arbre épuisé peut repousser plus tard
      const base = generateChunk(this.seed, cx, cy, this.planet);
      for (let i = 0; i < c.nodeKind.length; i++) if (c.nodeKind[i] !== 0 || base.nodeKind[i] !== 0) tmp.push(i);
      l = Uint16Array.from(tmp);
      this.nodeLists.set(k, l);
    }
    return l;
  }

  /** Index des tuiles du morceau qui portent un nœud autre qu'un arbre (gisements, veines, évents). */
  nodeOthers(cx: number, cy: number, c: Chunk): Uint16Array {
    const k = ckey(cx, cy);
    let l = this.otherLists.get(k);
    if (!l) {
      const all = this.nodeList(cx, cy, c);
      const base = generateChunk(this.seed, cx, cy, this.planet);
      const tmp: number[] = [];
      for (let n = 0; n < all.length; n++) {
        const i = all[n];
        const a = c.nodeKind[i], b = base.nodeKind[i];
        if ((a !== 0 && a !== NodeKind.Arbre) || (b !== 0 && b !== NodeKind.Arbre)) tmp.push(i);
      }
      l = Uint16Array.from(tmp);
      this.otherLists.set(k, l);
    }
    return l;
  }

  terrainAt(state: GameState, x: number, y: number): Terrain {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    const c = this.chunk(state, cx, cy);
    return c.terrain[(y - cy * CHUNK) * CHUNK + (x - cx * CHUNK)] as Terrain;
  }

  nodeAt(state: GameState, x: number, y: number): { kind: number; amount: number } | null {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    const c = this.chunk(state, cx, cy);
    const i = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
    return c.nodeKind[i] ? { kind: c.nodeKind[i], amount: c.nodeAmount[i] } : null;
  }

  private vnoise(x: number, y: number, s: number): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  /** Texture du terrain d'un morceau, ou null si le budget de l'image est épuisé. */
  terrainTex(state: GameState, cx: number, cy: number, small = false): HTMLCanvasElement | null {
    const k = ckey(cx, cy);
    let t = this.tex.get(k);
    if (!t) {
      if (this.built >= 2) return null;
      this.built++;
      t = { canvas: this.buildTerrain(state, cx, cy), small: null, used: this.frame };
      this.tex.set(k, t);
      this.trim();
    }
    t.used = this.frame;
    if (small) {
      // version réduite pour la vue éloignée : moins de pixels à rééchantillonner
      if (!t.small) {
        const c = document.createElement('canvas');
        c.width = SIZE / 2; c.height = SIZE / 2;
        const g = c.getContext('2d', { alpha: false })!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(t.canvas, 0, 0, SIZE / 2, SIZE / 2);
        t.small = c;
      }
      return t.small;
    }
    return t.canvas;
  }

  private trim(): void {
    if (this.tex.size > MAX_TEX) {
      let oldK = '', old = Infinity;
      for (const [kk, v] of this.tex) if (v.used < old) { old = v.used; oldK = kk; }
      this.tex.delete(oldK);
    }
  }

  /**
   * Texture d'un morceau : champ de couleur doux du sol (taches de 6 à 12 tuiles, calculé à 4 pixels par
   * tuile puis agrandi), détails du biome, eau en dégradé de profondeur, roche en relief, rives et falaises
   * à coins arrondis (tracés en coordonnées monde : aucune couture entre morceaux), grain fin.
   */
  private buildTerrain(state: GameState, cx: number, cy: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE; canvas.height = SIZE;
    // toile opaque (tout le morceau est peint) : les recopies à l'écran se mélangent plus vite
    const g = canvas.getContext('2d', { alpha: false })!;
    const s = this.seed;
    const ox = cx * CHUNK, oy = cy * CHUNK;
    // types de tuiles du morceau et d'une bordure de GM tuiles (les huit morceaux voisins)
    const G = this.padded(state, cx, cy);
    const gt = (lx: number, ly: number): number => G[(ly + GM) * GW + lx + GM];
    let hasWater = false, hasRock = false, hasLava = false;
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      const t = gt(lx, ly);
      if (t === Terrain.Eau) hasWater = true; else if (t === Terrain.Roche) hasRock = true; else if (t === Terrain.Lave) hasLava = true;
    }
    const st = this.style;
    g.imageSmoothingEnabled = true;

    // 1. sol : champ de couleur continu
    const solA = this.solA, solB = this.solB, solC = this.solC, acc = st.accent, accAmt = st.accentAmt;
    this.paintField(ox, oy, (i, j, wx, wy, out) => {
      const n1 = this.vnoise(wx / 9, wy / 9, s) * 0.65 + this.vnoise(wx / 3.3 + 13, wy / 3.3 + 5, s + 3) * 0.35;
      const n2 = this.vnoise(wx / 13 + 40, wy / 13 - 17, s + 5);
      const n3 = this.vnoise(wx / 8 + 200, wy / 8 + 90, s + 11) * 0.7 + this.vnoise(wx / 3 + 1, wy / 3, s + 12) * 0.3;
      let r = solA[0] + (solB[0] - solA[0]) * n1, gg = solA[1] + (solB[1] - solA[1]) * n1, b = solA[2] + (solB[2] - solA[2]) * n1;
      const t3 = Math.min(1, Math.max(0, (n2 - 0.5) * 2.2)) * 0.8;
      r += (solC[0] - r) * t3; gg += (solC[1] - gg) * t3; b += (solC[2] - b) * t3;
      const ta = Math.min(1, Math.max(0, (n3 - 0.58) / 0.26)); const a = ta * ta * (3 - 2 * ta) * accAmt;
      out[0] = r + (acc[0] - r) * a; out[1] = gg + (acc[1] - gg) * a; out[2] = b + (acc[2] - b) * a;
    });
    g.drawImage(fieldCv!, 0, 0, SIZE, SIZE);

    // 2. grille très discrète (le sol constructible seulement : eau et roche la recouvrent)
    g.fillStyle = 'rgba(0,0,0,0.04)';
    for (let i = 0; i < CHUNK; i++) { g.fillRect(i * TP, 0, 1, SIZE); g.fillRect(0, i * TP, SIZE, 1); }

    // 3. détails du biome sur les tuiles de sol
    this.drawDetails(g, cx, cy, gt);

    // 3b. banquise : plaques de glace par-dessus la neige (sous les arbres, les gisements et le tapis)
    if (this.biomeId === 'banquise') this.drawGlace(g, ox, oy, gt);
    // 3c. volcan : champs d'obsidienne (verre noir) et cratères des fumerolles
    if (this.biomeId === 'volcan') this.drawObsidienne(g, ox, oy, gt);
    // 3d. marais toxique : nappes de vase, puis bulles de gaz (le sol d'une bulle est nu, voir drawBulles)
    if (this.biomeId === 'toxique') this.drawVase(g, ox, oy, gt);
    // 4. eau
    if (hasWater) this.drawWater(g, ox, oy, G, gt);
    // 4b. volcan : coulées de lave
    if (hasLava) this.drawLave(g, ox, oy, gt);
    // 5. roche
    if (hasRock) this.drawRock(g, ox, oy, gt);
    if (this.biomeId === 'volcan') this.drawCrateres(g, cx, cy);
    // 5a. caverne de cristal : grappes de grands cristaux (leur lueur et leur résonance sont animées, voir cristal.ts)
    if (this.biomeId === 'cristal') this.drawGrappes(g, cx, cy);
    // 5b. détails fixes du biome (lichens et cailloux du massif, nénuphars du marais), cuits dans la texture
    {
      const bi = biomeOf(this.planet).id;
      const fa = new Path2D(), fb = new Path2D(), fc = new Path2D();
      if (ajouterFixes(this, state, cx, cy, bi, fa, fb, fc, this.lichensVivants) > 0) {
        g.save();
        g.setTransform(TP, 0, 0, TP, -ox * TP, -oy * TP);
        remplirFixes(g, bi, fa, fb, fc);
        g.restore();
      }
    }

    // 5c. rives irrégulières, cailloux et feuilles mortes (qualité au-dessus de Basse)
    if (this.jolie) this.drawBords(g, state, cx, cy, gt);

    // 6. grain fin, périodique sur 16 tuiles : se raccorde d'un morceau à l'autre
    const pat = g.createPattern(grainTex(), 'repeat');
    if (pat) { g.fillStyle = pat; g.fillRect(0, 0, SIZE, SIZE); }
    // 7. brume d'ambiance du biome : une teinte légère sur le sol, l'eau et la roche (les arbres, le tapis et les
    // organes sont dessinés par-dessus, donc restent francs)
    const hz = st.haze;
    if (this.hazeOn) {
      g.fillStyle = `rgba(${hz[0]},${hz[1]},${hz[2]},${hz[3]})`;
      g.fillRect(0, 0, SIZE, SIZE);
    }
    this.habillerStyle(g);
    return canvas;
  }

  /**
   * Style visuel : le terrain fini est voilé une fois pour toutes (Néon : nuit bleue où les motifs
   * s'effacent ; Encre : papier crème lavé, hachures légères). Cuit dans la texture, donc gratuit à l'écran.
   */
  private habillerStyle(g: CanvasRenderingContext2D): void {
    const ps = paramsStyle(this.styleId);
    if (ps.id === 'classique') return;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (ps.sol.desat > 0) {
      g.globalCompositeOperation = 'saturation'; g.globalAlpha = ps.sol.desat; g.fillStyle = '#808080';
      g.fillRect(0, 0, SIZE, SIZE);
    }
    const v = ps.sol.voile;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = v[3]; g.fillStyle = `rgb(${v[0]},${v[1]},${v[2]})`;
    g.fillRect(0, 0, SIZE, SIZE);
    if (ps.sol.hachure) {
      if (!this.papier) { const t = tuilePapier(); this.papier = t ? g.createPattern(t, 'repeat') : null; }
      if (this.papier) {
        g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; g.fillStyle = this.papier;
        g.fillRect(0, 0, SIZE, SIZE);
      }
      if (!this.hachure) this.hachure = hachurePattern(g);
      if (this.hachure) {
        g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; g.fillStyle = this.hachure;
        g.fillRect(0, 0, SIZE, SIZE);
      }
    }
    g.restore();
  }

  /** Types de terrain du morceau et de ses voisins, avec GM tuiles de marge, lus une seule fois. */
  private padded(state: GameState, cx: number, cy: number): Uint8Array {
    const G = padBuf;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const t = this.chunk(state, cx + dx, cy + dy).terrain;
      // plage de tuiles monde-locales couvertes par ce voisin dans la grille
      const x0 = dx < 0 ? -GM : dx > 0 ? CHUNK : 0, x1 = dx < 0 ? 0 : dx > 0 ? CHUNK + GM : CHUNK;
      const y0 = dy < 0 ? -GM : dy > 0 ? CHUNK : 0, y1 = dy < 0 ? 0 : dy > 0 ? CHUNK + GM : CHUNK;
      for (let ly = y0; ly < y1; ly++) {
        const row = (ly + GM) * GW + GM;
        const sy = ly - dy * CHUNK;
        for (let lx = x0; lx < x1; lx++) G[row + lx] = t[sy * CHUNK + lx - dx * CHUNK];
      }
    }
    return G;
  }

  /**
   * Remplit fieldCv (FS x FS) avec un champ de couleur : fn est évaluée au centre de chaque tuile (marge
   * d'une tuile comprise), puis l'interpolation bilinéaire donne un dégradé continu sans marche de tuile.
   */
  private paintField(ox: number, oy: number, fn: (i: number, j: number, wx: number, wy: number, out: RGB) => void): void {
    ensureField();
    const out: RGB = [0, 0, 0];
    for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) {
      fn(i, j, ox + i - 1, oy + j - 1, out);
      const k = j * SG + i;
      sampR[k] = out[0]; sampG[k] = out[1]; sampB[k] = out[2];
    }
    const data = fieldImg!.data;
    let o = 0;
    for (let py = 0; py < FS; py++) {
      const j0 = idxA[py], fy = fracA[py], fy1 = 1 - fy;
      for (let px = 0; px < FS; px++) {
        const i0 = idxA[px], fx = fracA[px], fx1 = 1 - fx;
        const a = j0 * SG + i0, b = a + 1, c = a + SG, d = c + 1;
        const w00 = fx1 * fy1, w10 = fx * fy1, w01 = fx1 * fy, w11 = fx * fy;
        data[o] = sampR[a] * w00 + sampR[b] * w10 + sampR[c] * w01 + sampR[d] * w11;
        data[o + 1] = sampG[a] * w00 + sampG[b] * w10 + sampG[c] * w01 + sampG[d] * w11;
        data[o + 2] = sampB[a] * w00 + sampB[b] * w10 + sampB[c] * w01 + sampB[d] * w11;
        data[o + 3] = 255;
        o += 4;
      }
    }
    fieldCtx!.putImageData(fieldImg!, 0, 0);
  }

  /** Tracé des tuiles de type `kind` (marge d'une tuile comprise), coins convexes arrondis, coins rentrants adoucis. */
  private shapePath(gt: (lx: number, ly: number) => number, kind: number, ox: number, oy: number): Path2D {
    const p = new Path2D();
    const s = this.seed;
    const is = (lx: number, ly: number): boolean => gt(lx, ly) === kind;
    const rad = (wx: number, wy: number, c: number): number => TP * (0.17 + 0.08 * hash2(wx * 4 + c, wy, s + 61));
    for (let ly = -1; ly <= CHUNK; ly++) {
      let run = -99;
      for (let lx = -1; lx <= CHUNK + 1; lx++) {
        const here = lx <= CHUNK && is(lx, ly);
        const n = here && is(lx, ly - 1), so = here && is(lx, ly + 1), w = here && is(lx - 1, ly), e = here && is(lx + 1, ly);
        const nw = n && w && is(lx - 1, ly - 1), ne = n && e && is(lx + 1, ly - 1), sw = so && w && is(lx - 1, ly + 1), se = so && e && is(lx + 1, ly + 1);
        const plain = here && nw && ne && sw && se;
        if (plain) { if (run < -90) run = lx; continue; }
        if (run > -90) { p.rect(run * TP, ly * TP, (lx - run) * TP, TP); run = -99; }
        if (!here) continue;
        const wx = ox + lx, wy = oy + ly;
        const x0 = lx * TP, y0 = ly * TP, x1 = x0 + TP, y1 = y0 + TP;
        const rNW = !n && !w ? rad(wx, wy, 0) : 0, rNE = !n && !e ? rad(wx, wy, 1) : 0;
        const rSE = !so && !e ? rad(wx, wy, 2) : 0, rSW = !so && !w ? rad(wx, wy, 3) : 0;
        // côtés de bordure légèrement bombés (jusqu'à un huitième de tuile) : plus de marches rectilignes
        const bw = (k: number): number => (hash2(wx * 4 + k, wy, s + 65) - 0.5) * 0.5 * TP;
        p.moveTo(x0 + rNW, y0);
        if (n) p.lineTo(x1 - rNE, y0); else p.quadraticCurveTo((x0 + rNW + x1 - rNE) / 2, y0 + bw(0), x1 - rNE, y0);
        if (rNE) p.arcTo(x1, y0, x1, y0 + rNE, rNE);
        if (e) p.lineTo(x1, y1 - rSE); else p.quadraticCurveTo(x1 + bw(1), (y0 + rNE + y1 - rSE) / 2, x1, y1 - rSE);
        if (rSE) p.arcTo(x1, y1, x1 - rSE, y1, rSE);
        if (so) p.lineTo(x0 + rSW, y1); else p.quadraticCurveTo((x0 + rSW + x1 - rSE) / 2, y1 + bw(2), x0 + rSW, y1);
        if (rSW) p.arcTo(x0, y1, x0, y1 - rSW, rSW);
        if (w) p.lineTo(x0, y0 + rNW); else p.quadraticCurveTo(x0 + bw(3), (y0 + rNW + y1 - rSW) / 2, x0, y0 + rNW);
        if (rNW) p.arcTo(x0, y0, x0 + rNW, y0, rNW);
        p.closePath();
        // coins rentrants : la matière déborde d'au plus un quart de tuile dans la case en diagonale
        if (n && w && !nw) fillet(p, x0, y0, -1, -1, rad(wx - 1, wy - 1, 4));
        if (n && e && !ne) fillet(p, x1, y0, 1, -1, rad(wx + 1, wy - 1, 5));
        if (so && e && !se) fillet(p, x1, y1, 1, 1, rad(wx + 1, wy + 1, 6));
        if (so && w && !sw) fillet(p, x0, y1, -1, 1, rad(wx - 1, wy + 1, 7));
      }
    }
    return p;
  }

  /** Copie décalée d'un tracé, réunie à l'original : remplie en pair-impair dans un clip, elle donne un liseré. */
  private doubled(p: Path2D, dx: number, dy: number): Path2D {
    const q = new Path2D();
    q.addPath(p); q.addPath(p, { e: dx, f: dy });
    return q;
  }

  private drawWater(g: CanvasRenderingContext2D, ox: number, oy: number, G: Uint8Array, gt: (lx: number, ly: number) => number): void {
    const s = this.seed;
    const water = this.shapePath(gt, Terrain.Eau, ox, oy);
    // ombre de la berge, douce, sur le sol autour de l'eau
    g.save();
    g.shadowColor = 'rgba(4,8,6,0.5)'; g.shadowBlur = 6;
    g.fillStyle = '#000'; g.fill(water);
    g.restore();
    // profondeur : distance (en tuiles) à la tuile non liquide la plus proche, sur 3 tuiles
    depthBuf.fill(0);
    for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) {
      const lx = i - 1, ly = j - 1;
      if (gt(lx, ly) !== Terrain.Eau) continue;
      let best = 4;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (gt(lx + dx, ly + dy) === Terrain.Eau) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < best) best = d;
      }
      depthBuf[j * SG + i] = best;
    }
    const sh = this.eauShallow, dp = this.eauB;
    const jolie = this.jolie, murk = jolie && (this.biomeId === 'marais' || this.biomeId === 'toxique');
    const tox = this.biomeId === 'toxique';
    this.paintField(ox, oy, (i, j, wx, wy, out) => {
      const d = depthBuf[j * SG + i];
      const t = d === 0 ? 0 : Math.min(1, Math.max(0, (d - 1) / 2.4));
      let m = 0.94 + this.vnoise(wx / 3.5 + 7, wy / 3.5 - 3, s + 8) * 0.12;
      if (jolie) m = 0.88 + this.vnoise(wx / 3.5 + 7, wy / 3.5 - 3, s + 8) * 0.14 + this.vnoise(wx / 1.7 + 3, wy / 1.7 + 11, s + 9) * 0.1;
      out[0] = (sh[0] + (dp[0] - sh[0]) * t) * m; out[1] = (sh[1] + (dp[1] - sh[1]) * t) * m; out[2] = (sh[2] + (dp[2] - sh[2]) * t) * m;
      if (murk) {
        // eau trouble : vers un vert-brun de vase, plus fort en profondeur
        const q = 0.12 + 0.22 * this.vnoise(wx / 5 + 31, wy / 5 - 8, s + 10) + 0.1 * t;
        if (tox) { out[0] += (70 * m - out[0]) * q; out[1] += (92 * m - out[1]) * q; out[2] += (30 * m - out[2]) * q; }
        else { out[0] += (50 * m - out[0]) * q; out[1] += (74 * m - out[1]) * q; out[2] += (52 * m - out[2]) * q; }
      }
    });
    g.save();
    g.clip(water);
    g.drawImage(fieldCv!, 0, 0, SIZE, SIZE);
    // côté nord et ouest : l'ombre de la berge ; côté sud et est : l'écume claire
    g.fillStyle = 'rgba(4,12,16,0.34)';
    g.fill(this.doubled(water, 3, 3), 'evenodd');
    const f = this.style.foam;
    g.fillStyle = `rgba(${f[0]},${f[1]},${f[2]},0.4)`;
    g.fill(this.doubled(water, -2, -2), 'evenodd');
    if (murk) {
      // vase en suspension et lentilles d'eau
      const vase = new Path2D(), lent = new Path2D();
      for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
        if (gt(lx, ly) !== Terrain.Eau) continue;
        const wx = ox + lx, wy = oy + ly;
        const h = hash2(wx, wy, s + 171);
        if (h < 0.22) { const x = (lx + hash2(wx, wy, s + 172)) * TP, y = (ly + hash2(wx, wy, s + 173)) * TP, r = 4 + h * 22; vase.moveTo(x + r, y); vase.ellipse(x, y, r, r * 0.6, h * 6, 0, TAU); }
        const h2 = hash2(wx, wy, s + 174);
        if (h2 < 0.12) {
          const x = (lx + 0.2 + hash2(wx, wy, s + 175) * 0.6) * TP, y = (ly + 0.2 + hash2(wx, wy, s + 176) * 0.6) * TP;
          for (let q = 0; q < 4; q++) lent.rect(x + (hash2(wx, wy, s + 177 + q) - 0.5) * 9, y + (hash2(wx, wy, s + 181 + q) - 0.5) * 6, 2.2, 1.6);
        }
      }
      g.fillStyle = tox ? 'rgba(34,44,10,0.28)' : 'rgba(30,46,18,0.2)'; g.fill(vase);
      g.fillStyle = tox ? 'rgba(190,206,70,0.55)' : 'rgba(150,180,80,0.5)'; g.fill(lent);
    }
    // quelques reflets, loin des rives
    g.strokeStyle = `rgba(${f[0]},${f[1]},${f[2]},0.2)`; g.lineWidth = 1;
    g.beginPath();
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (gt(lx, ly) !== Terrain.Eau) continue;
      const h = hash2(ox + lx, oy + ly, s + 71);
      if (h > 0.1) continue;
      const x = lx * TP + 2 + hash2(ox + lx, oy + ly, s + 72) * 6, y = ly * TP + 3 + hash2(ox + lx, oy + ly, s + 73) * 9;
      const len = 4 + h * 50;
      g.moveTo(x, y); g.lineTo(x + len, y);
      g.moveTo(x + 2, y + 3); g.lineTo(x + len - 1, y + 3);
    }
    g.stroke();
    g.restore();
  }

  /**
   * Coulées de lave du volcan : une croûte sombre sur les bords qui s'échauffe vers le centre en orange puis en jaune, des plaques de
   * refroidissement, un liseré incandescent et une lueur sur le sol voisin. Cuit dans la texture : l'animation (courants qui
   * pulsent) est un calque léger par-dessus, voir lave.ts.
   */
  private drawLave(g: CanvasRenderingContext2D, ox: number, oy: number, gt: (lx: number, ly: number) => number): void {
    const s = this.seed;
    const lave = this.shapePath(gt, Terrain.Lave, ox, oy);
    // lueur sur le sol autour de la lave
    g.save();
    g.shadowColor = 'rgba(255,92,24,0.6)'; g.shadowBlur = 14;
    g.fillStyle = '#000'; g.fill(lave);
    g.restore();
    depthBuf.fill(0);
    for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) {
      const lx = i - 1, ly = j - 1;
      if (gt(lx, ly) !== Terrain.Lave) continue;
      let best = 4;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (gt(lx + dx, ly + dy) === Terrain.Lave) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < best) best = d;
      }
      depthBuf[j * SG + i] = best;
    }
    const chaud = this.eauA, tiede = this.eauB;
    this.paintField(ox, oy, (i, j, wx, wy, out) => {
      const d = depthBuf[j * SG + i];
      const t = d === 0 ? 1 : Math.min(1, Math.max(0, (d - 0.5) / 2.2));
      const n = this.vnoise(wx / 1.9 + 5, wy / 1.9 - 9, s + 21) * 0.6 + this.vnoise(wx / 0.9 + 1, wy / 0.9, s + 22) * 0.4;
      // de la croûte (brun rouge sombre) au cœur (orange vif puis jaune)
      const mr = tiede[0] + (255 - tiede[0]) * n * t, mg = tiede[1] + (200 - tiede[1]) * n * n * t, mb = tiede[2] + (60 - tiede[2]) * n * n * t;
      const k = t * t * (3 - 2 * t);
      out[0] = 52 + (mr - 52) * k; out[1] = 20 + (mg * 0.9 + chaud[1] * 0.1 - 20) * k; out[2] = 18 + (mb - 18) * k;
    });
    g.save();
    g.clip(lave);
    g.drawImage(fieldCv!, 0, 0, SIZE, SIZE);
    // plaques de croûte qui flottent, avec un filet chaud tout autour
    const plaques = new Path2D();
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (gt(lx, ly) !== Terrain.Lave) continue;
      const wx = ox + lx, wy = oy + ly;
      const h = hash2(wx, wy, s + 231);
      if (h > 0.4) continue;
      const x = (lx + 0.15 + hash2(wx, wy, s + 232) * 0.7) * TP, y = (ly + 0.15 + hash2(wx, wy, s + 233) * 0.7) * TP;
      const rx = (0.16 + h * 0.5) * TP, ry = rx * (0.5 + hash2(wx, wy, s + 234) * 0.4);
      plaques.moveTo(x + rx, y); plaques.ellipse(x, y, rx, ry, h * 9, 0, TAU);
    }
    g.fillStyle = 'rgba(34,12,12,0.62)'; g.fill(plaques);
    g.strokeStyle = 'rgba(255,150,50,0.45)'; g.lineWidth = 1.1; g.stroke(plaques);
    // relief : bord sombre au nord-ouest, liseré incandescent tout autour
    g.fillStyle = 'rgba(20,6,6,0.5)';
    g.fill(this.doubled(lave, 3, 3), 'evenodd');
    // liseré incandescent : deux copies décalées en pair-impair (un trait sur l'union laisserait voir les joints des tuiles)
    g.fillStyle = 'rgba(255,170,60,0.55)';
    g.fill(this.doubled(lave, -2, -2), 'evenodd');
    g.fill(this.doubled(lave, 2, 2), 'evenodd');
    g.restore();
  }

  /**
   * Champs d'obsidienne du volcan : du verre noir aux reflets violets, une arête claire au nord-ouest, des éclats et des
   * facettes qui accrochent la lumière. Les gisements de fer et d'or qui y poussent se dessinent par-dessus. Cuit dans la texture.
   */
  private drawObsidienne(g: CanvasRenderingContext2D, ox: number, oy: number, gt: (lx: number, ly: number) => number): void {
    const s = this.seed, W = CHUNK + 6;
    const obs = iceBuf;
    for (let ly = -3; ly < CHUNK + 3; ly++) for (let lx = -3; lx < CHUNK + 3; lx++) {
      obs[(ly + 3) * W + lx + 3] = gt(lx, ly) === Terrain.Sol && obsidienneAt(s, this.planet, ox + lx, oy + ly) ? 1 : 0;
    }
    const at = (lx: number, ly: number): number => (lx < -3 || ly < -3 || lx >= CHUNK + 3 || ly >= CHUNK + 3 ? 0 : obs[(ly + 3) * W + lx + 3]);
    let any = false;
    for (let ly = -1; ly <= CHUNK && !any; ly++) for (let lx = -1; lx <= CHUNK; lx++) if (at(lx, ly)) { any = true; break; }
    if (!any) return;
    const path = this.shapePath((lx, ly) => at(lx, ly), 1, ox, oy);
    g.save();
    g.fillStyle = 'rgba(12,6,20,0.92)'; g.fill(path);
    g.clip(path);
    g.fillStyle = 'rgba(88,58,140,0.38)';
    g.fill(this.doubled(path, 5, 5), 'evenodd');
    g.fillStyle = 'rgba(190,160,255,0.42)';
    g.fill(this.doubled(path, 2.5, 2.5), 'evenodd');
    g.fillStyle = 'rgba(4,2,10,0.45)';
    g.fill(this.doubled(path, -3, -3), 'evenodd');
    // facettes : triangles et traits clairs
    const facette = new Path2D(), eclat = new Path2D();
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (!at(lx, ly)) continue;
      const wx = ox + lx, wy = oy + ly;
      const h = hash2(wx, wy, s + 241);
      const px = lx * TP, py = ly * TP;
      if (h < 0.34) {
        const x = px + 2 + hash2(wx, wy, s + 242) * (TP - 8), y = py + 2 + hash2(wx, wy, s + 243) * (TP - 8), l = 4 + h * 22;
        facette.moveTo(x, y + l * 0.6); facette.lineTo(x + l * 0.5, y - l * 0.2); facette.lineTo(x + l * 0.9, y + l * 0.5); facette.closePath();
      }
      if (h > 0.8) {
        const x = px + hash2(wx, wy, s + 244) * TP, y = py + hash2(wx, wy, s + 245) * TP;
        eclat.moveTo(x, y); eclat.lineTo(x + 5, y - 3); eclat.moveTo(x + 2, y + 1); eclat.lineTo(x + 8, y - 1);
      }
    }
    g.fillStyle = 'rgba(120,90,190,0.35)'; g.fill(facette);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(235,225,255,0.65)'; g.lineWidth = 1; g.stroke(eclat);
    g.restore();
  }

  /** Cratères des fumerolles du morceau : cuvette sombre, couronne de soufre et lueur au fond. */
  private drawCrateres(g: CanvasRenderingContext2D, cx: number, cy: number): void {
    const ox = cx * CHUNK, oy = cy * CHUNK;
    for (const f of fumerollesDuMorceau(this.seed, this.planet, cx, cy)) {
      const x = (f.x - ox + 0.5) * TP, y = (f.y - oy + 0.5) * TP;
      g.fillStyle = 'rgba(214,190,70,0.4)'; g.beginPath(); g.ellipse(x, y, 0.5 * TP, 0.4 * TP, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(60,46,40,0.9)'; g.beginPath(); g.ellipse(x, y, 0.4 * TP, 0.3 * TP, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(8,4,4,0.95)'; g.beginPath(); g.ellipse(x, y + 0.02 * TP, 0.27 * TP, 0.18 * TP, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,120,40,0.45)'; g.beginPath(); g.ellipse(x, y + 0.04 * TP, 0.12 * TP, 0.07 * TP, 0, 0, TAU); g.fill();
    }
  }

  /**
   * Plaques de glace de la banquise : formes arrondies d'un bleu pâle, liseré clair au nord-ouest et bleu sombre
   * au sud-est, reflets obliques qui accrochent la lumière, quelques fissures blanches. Cuit dans la texture.
   */
  private drawGlace(g: CanvasRenderingContext2D, ox: number, oy: number, gt: (lx: number, ly: number) => number): void {
    const s = this.seed, W = CHUNK + 6;
    const ice = iceBuf;
    for (let ly = -3; ly < CHUNK + 3; ly++) for (let lx = -3; lx < CHUNK + 3; lx++) {
      ice[(ly + 3) * W + lx + 3] = gt(lx, ly) === Terrain.Sol && glaceAt(s, this.planet, ox + lx, oy + ly) ? 1 : 0;
    }
    const at = (lx: number, ly: number): number => (lx < -3 || ly < -3 || lx >= CHUNK + 3 || ly >= CHUNK + 3 ? 0 : (ice[(ly + 3) * W + lx + 3] === 1 ? 1 : 0));
    let any = false;
    for (let ly = -1; ly <= CHUNK && !any; ly++) for (let lx = -1; lx <= CHUNK; lx++) if (at(lx, ly)) { any = true; break; }
    if (!any) return;
    const path = this.shapePath((lx, ly) => at(lx, ly), 1, ox, oy);
    g.save();
    g.fillStyle = 'rgba(88,150,200,0.55)'; g.fill(path);
    g.clip(path);
    // dégradé de teinte : plus profond au centre des plaques, plus clair au bord
    g.fillStyle = 'rgba(40,110,176,0.22)';
    g.fill(this.doubled(path, 6, 6), 'evenodd');
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fill(this.doubled(path, 3, 3), 'evenodd');
    g.fillStyle = 'rgba(20,60,110,0.3)';
    g.fill(this.doubled(path, -2, -2), 'evenodd');
    // reflets : traits obliques clairs, fissures blanches
    const refl = new Path2D(), fiss = new Path2D();
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (!at(lx, ly)) continue;
      const wx = ox + lx, wy = oy + ly;
      const h = hash2(wx, wy, s + 121);
      const px = lx * TP, py = ly * TP;
      if (h < 0.4) {
        const x = px + 2 + hash2(wx, wy, s + 122) * 8, y = py + 2 + hash2(wx, wy, s + 123) * 8, l = 5 + h * 18;
        refl.moveTo(x, y + l * 0.5); refl.lineTo(x + l * 0.6, y - l * 0.3);
        refl.moveTo(x + 2.5, y + l * 0.5 + 2); refl.lineTo(x + l * 0.4, y + 1);
      }
      if (h > 0.9) {
        const x = px + hash2(wx, wy, s + 124) * TP, y = py + hash2(wx, wy, s + 125) * TP;
        fiss.moveTo(x, y); fiss.lineTo(x + 6, y + 4); fiss.lineTo(x + 9, y + 3); fiss.moveTo(x + 6, y + 4); fiss.lineTo(x + 7, y + 10);
      }
    }
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.4; g.stroke(refl);
    g.strokeStyle = 'rgba(240,250,255,0.7)'; g.lineWidth = 0.8; g.stroke(fiss);
    g.restore();
  }

  /**
   * Nappes de vase du marais toxique : une boue brun-vert luisante, liseré sombre au sud-est et reflet jaunâtre au nord-ouest,
   * quelques ronds de bulles figées et des traces de pas. Cuit dans la texture (la brume et les nuages sont animés, voir toxique.ts).
   */
  private drawVase(g: CanvasRenderingContext2D, ox: number, oy: number, gt: (lx: number, ly: number) => number): void {
    const s = this.seed, W = CHUNK + 6;
    const vs = iceBuf;
    for (let ly = -3; ly < CHUNK + 3; ly++) for (let lx = -3; lx < CHUNK + 3; lx++) {
      vs[(ly + 3) * W + lx + 3] = gt(lx, ly) === Terrain.Sol && vaseAt(s, this.planet, ox + lx, oy + ly) ? 1 : 0;
    }
    const at = (lx: number, ly: number): number => (lx < -3 || ly < -3 || lx >= CHUNK + 3 || ly >= CHUNK + 3 ? 0 : (vs[(ly + 3) * W + lx + 3] === 1 ? 1 : 0));
    let any = false;
    for (let ly = -1; ly <= CHUNK && !any; ly++) for (let lx = -1; lx <= CHUNK; lx++) if (at(lx, ly)) { any = true; break; }
    if (!any) return;
    const path = this.shapePath((lx, ly) => at(lx, ly), 1, ox, oy);
    g.save();
    g.fillStyle = 'rgba(66,58,28,0.7)'; g.fill(path);
    g.clip(path);
    // dégradé : plus sombre et plus humide au centre, plus clair et verdâtre au bord
    g.fillStyle = 'rgba(30,34,12,0.3)';
    g.fill(this.doubled(path, 6, 6), 'evenodd');
    g.fillStyle = 'rgba(176,176,84,0.28)';
    g.fill(this.doubled(path, -3, -3), 'evenodd');
    g.fillStyle = 'rgba(20,18,8,0.34)';
    g.fill(this.doubled(path, 2, 2), 'evenodd');
    const rond = new Path2D(), reflet = new Path2D(), trace = new Path2D();
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (!at(lx, ly)) continue;
      const wx = ox + lx, wy = oy + ly;
      const h = hash2(wx, wy, s + 141);
      const px = lx * TP, py = ly * TP;
      if (h < 0.22) {
        const x = px + 3 + hash2(wx, wy, s + 142) * 10, y = py + 3 + hash2(wx, wy, s + 143) * 10, r = 1.6 + h * 9;
        rond.moveTo(x + r, y); rond.ellipse(x, y, r, r * 0.7, 0, 0, TAU);
        reflet.moveTo(x - r * 0.5, y - r * 0.2); reflet.lineTo(x - r * 0.1, y - r * 0.5);
      }
      if (h > 0.86) {
        const x = px + hash2(wx, wy, s + 144) * TP, y = py + hash2(wx, wy, s + 145) * TP;
        trace.moveTo(x, y); trace.quadraticCurveTo(x + 5, y - 2, x + 9, y + 1);
      }
    }
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(16,16,6,0.45)'; g.lineWidth = 1.2; g.stroke(rond);
    g.strokeStyle = 'rgba(214,220,120,0.5)'; g.lineWidth = 0.9; g.stroke(reflet);
    g.strokeStyle = 'rgba(14,12,6,0.3)'; g.lineWidth = 1.6; g.stroke(trace);
    g.restore();
    // bulles de gaz du morceau : un petit cratère de boue où elles naissent
    const bulles = bullesDuMorceau(s, this.planet, Math.floor(ox / CHUNK), Math.floor(oy / CHUNK));
    for (const b of bulles) {
      const x = (b.x - ox + 0.5) * TP, y = (b.y - oy + 0.5) * TP;
      g.fillStyle = 'rgba(40,36,14,0.55)'; g.beginPath(); g.ellipse(x, y + 1, 0.42 * TP, 0.3 * TP, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(120,128,50,0.5)'; g.beginPath(); g.ellipse(x, y, 0.3 * TP, 0.2 * TP, 0, 0, TAU); g.fill();
    }
  }

  /**
   * Grappes de cristaux de la caverne : une ombre bleue au sol, une lueur au pied, puis les cristaux du fond vers l'avant
   * (facette gauche claire, facette droite sombre, arête vive, pointe blanche). Cuit dans la texture. Qualité Basse :
   * trois cristaux, sans reflets.
   */
  private drawGrappes(g: CanvasRenderingContext2D, cx: number, cy: number): void {
    const ox = cx * CHUNK, oy = cy * CHUNK;
    for (const gr of grappesDuMorceau(this.seed, this.planet, cx, cy)) {
      const x = (gr.x - ox + 0.5) * TP, y = (gr.y - oy + 0.5) * TP;
      g.fillStyle = 'rgba(10,6,30,0.42)'; g.beginPath(); g.ellipse(x + 2, y + 2.5, 0.95 * TP, 0.45 * TP, 0, 0, TAU); g.fill();
      if (this.jolie) {
        const lueur = g.createRadialGradient(x, y, 0, x, y, 1.4 * TP);
        lueur.addColorStop(0, 'rgba(120,100,255,0.34)'); lueur.addColorStop(1, 'rgba(120,100,255,0)');
        g.fillStyle = lueur; g.beginPath(); g.arc(x, y, 1.4 * TP, 0, TAU); g.fill();
      }
      for (const c of cristauxDeLaGrappe(gr.graine, this.jolie ? 5 : 3)) {
        const bx = x + c.dx * TP, by = y + c.dy * TP, w = c.w * TP, h = c.h * TP, l = c.lean * TP;
        const ax = bx + l, ay = by - h;
        g.fillStyle = '#7a66e6';
        g.beginPath(); g.moveTo(bx - w, by); g.lineTo(bx - w * 0.9 + l, by - h * 0.72); g.lineTo(ax, ay); g.lineTo(bx, by); g.closePath(); g.fill();
        g.fillStyle = '#42339a';
        g.beginPath(); g.moveTo(bx, by); g.lineTo(ax, ay); g.lineTo(bx + w * 0.9 + l, by - h * 0.72); g.lineTo(bx + w, by); g.closePath(); g.fill();
        if (this.jolie) {
          g.fillStyle = 'rgba(190,176,255,0.55)';
          g.beginPath(); g.moveTo(bx - w * 0.62, by - h * 0.12); g.lineTo(bx - w * 0.55 + l * 0.9, by - h * 0.66); g.lineTo(ax - w * 0.1, ay + h * 0.1); g.lineTo(bx - w * 0.2, by - h * 0.1); g.closePath(); g.fill();
          g.fillStyle = 'rgba(238,232,255,0.9)';
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax - w * 0.32, ay + h * 0.2); g.lineTo(ax + w * 0.32, ay + h * 0.2); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(16,10,46,0.55)'; g.lineWidth = 0.8;
          g.beginPath(); g.moveTo(bx - w, by); g.lineTo(bx - w * 0.9 + l, by - h * 0.72); g.lineTo(ax, ay); g.lineTo(bx + w * 0.9 + l, by - h * 0.72); g.lineTo(bx + w, by); g.stroke();
        }
      }
    }
  }

  /** Taches de terre humide et petits cailloux le long des rives et de la roche, puis cailloux et feuilles du sol nu. */
  private drawBords(g: CanvasRenderingContext2D, state: GameState, cx: number, cy: number, gt: (lx: number, ly: number) => number): void {
    const s = this.seed, ox = cx * CHUNK, oy = cy * CHUNK;
    const type = (x: number, y: number): number => gt(x - ox, y - oy);
    const b = semerBords(type, ox, oy, CHUNK, s);
    const sombre = new Path2D(), humide = new Path2D(), clair = new Path2D();
    const pt = (p: Path2D, x: number, y: number, rx: number, ry: number, rot: number): void => { p.moveTo((x - ox) * TP + rx * TP, (y - oy) * TP); p.ellipse((x - ox) * TP, (y - oy) * TP, rx * TP, ry * TP, rot, 0, TAU); };
    for (let i = 0; i < b.length; i += 5) {
      const x = b[i], y = b[i + 1], r = b[i + 2], k = b[i + 3], v = b[i + 4];
      if (k === 0) pt(humide, x, y, r, r * 0.65, v * 3);
      else if (k === 1) pt(clair, x, y, r, r * 0.7, v * 3);
      else pt(sombre, x, y, r, r * 0.7, v * 3);
    }
    g.fillStyle = 'rgba(28,24,12,0.22)'; g.fill(humide);
    g.fillStyle = 'rgba(14,12,10,0.34)'; g.fill(sombre);
    g.fillStyle = 'rgba(206,196,164,0.5)'; g.fill(clair);
    // sol nu : quelques cailloux (avec ombre) et feuilles mortes selon le biome
    const ch = this.chunk(state, cx, cy);
    const id = this.biomeId;
    const feuilles = id === 'prairie' || id === 'marais' || id === 'jungle' || id === 'toxique';
    const cailloux = id === 'massif' ? 0.03 : id === 'cendres' ? 0.015 : 0.022;
    const nu = (x: number, y: number): boolean => ch.nodeKind[(y - oy) * CHUNK + (x - ox)] === 0;
    const l = semerSol(type, nu, ox, oy, CHUNK, s, feuilles, cailloux);
    const ombre = new Path2D(), pierre = new Path2D(), vert = new Path2D(), brun = new Path2D();
    for (let i = 0; i < l.length; i += 5) {
      const x = l[i], y = l[i + 1], t = l[i + 2], sz = l[i + 3], v = l[i + 4];
      if (t === 0) { pt(ombre, x + 0.02, y + 0.03, sz * 1.1, sz * 0.7, 0); pt(pierre, x, y, sz, sz * 0.68, v * 3); }
      else pt(v < 0.5 ? vert : brun, x, y, sz, sz * 0.4, v * 6);
    }
    g.fillStyle = 'rgba(8,6,6,0.3)'; g.fill(ombre);
    g.fillStyle = id === 'massif' ? 'rgba(176,184,200,0.5)' : 'rgba(176,170,156,0.45)'; g.fill(pierre);
    g.fillStyle = id === 'jungle' ? 'rgba(96,170,70,0.42)' : 'rgba(128,150,60,0.4)'; g.fill(vert);
    g.fillStyle = 'rgba(160,104,48,0.42)'; g.fill(brun);
  }

  private drawRock(g: CanvasRenderingContext2D, ox: number, oy: number, gt: (lx: number, ly: number) => number): void {
    const s = this.seed;
    const rock = this.shapePath(gt, Terrain.Roche, ox, oy);
    // ombre portée de 3 à 4 pixels vers le bas et la droite, sur le sol voisin
    g.save();
    g.shadowColor = 'rgba(4,3,8,0.55)'; g.shadowBlur = 3; g.shadowOffsetX = 3.5; g.shadowOffsetY = 4;
    g.fillStyle = '#000'; g.fill(rock);
    g.restore();
    const A = this.rocheA, B = this.rocheB, tn = this.style.tone;
    this.paintField(ox, oy, (i, j, wx, wy, out) => {
      const n = this.vnoise(wx / 6 + 90, wy / 6 + 30, s + 3);
      const m = 0.9 + this.vnoise(wx / 2.1 + 3, wy / 2.1 + 9, s + 4) * 0.2;
      out[0] = (B[0] + (A[0] - B[0]) * n) * m + tn[0] * 0.03; out[1] = (B[1] + (A[1] - B[1]) * n) * m + tn[1] * 0.03; out[2] = (B[2] + (A[2] - B[2]) * n) * m + tn[2] * 0.03;
    });
    g.save();
    g.clip(rock);
    g.drawImage(fieldCv!, 0, 0, SIZE, SIZE);
    // relief : arête claire en haut à gauche, face sombre en bas à droite
    g.fillStyle = 'rgba(232,226,214,0.30)';
    g.fill(this.doubled(rock, 3, 3), 'evenodd');
    // banquise : un givre blanc coiffe les rochers
    if (this.biomeId === 'banquise') { g.fillStyle = 'rgba(244,250,255,0.42)'; g.fill(this.doubled(rock, 6, 6), 'evenodd'); }
    g.fillStyle = 'rgba(8,6,12,0.40)';
    g.fill(this.doubled(rock, -3, -3), 'evenodd');
    // facettes claires et fissures rares
    g.beginPath();
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (gt(lx, ly) !== Terrain.Roche) continue;
      const wx = ox + lx, wy = oy + ly;
      const h1 = hash2(wx, wy, s + 24), h2 = hash2(wx, wy, s + 25), h3 = hash2(wx, wy, s + 26);
      const px = lx * TP, py = ly * TP;
      if (h3 < 0.22) {
        g.moveTo(px + 2 + h1 * 5, py + 3 + h2 * 3);
        g.lineTo(px + 8 + h2 * 5, py + 2 + h1 * 4);
        g.lineTo(px + 6 + h1 * 6, py + 8 + h3 * 10);
        g.closePath();
      }
    }
    g.fillStyle = 'rgba(220,214,204,0.09)'; g.fill();
    g.strokeStyle = 'rgba(14,11,16,0.42)'; g.lineWidth = 1;
    g.beginPath();
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (gt(lx, ly) !== Terrain.Roche) continue;
      const wx = ox + lx, wy = oy + ly;
      if (hash2(wx, wy, s + 27) > 0.12) continue;
      const h1 = hash2(wx, wy, s + 28), h2 = hash2(wx, wy, s + 29);
      const px = lx * TP + 2 + h1 * 4, py = ly * TP + 2 + h2 * 3;
      g.moveTo(px, py); g.lineTo(px + 3 + h2 * 3, py + 4 + h1 * 2); g.lineTo(px + 2 + h1 * 4, py + 9 + h2 * 3); g.lineTo(px + 6 + h2 * 3, py + 12 + h1 * 2);
    }
    g.stroke();
    g.restore();
  }

  /** Petits détails clairsemés du biome, sur les tuiles de sol, groupés en amas par un bruit de grande échelle. */
  private drawDetails(g: CanvasRenderingContext2D, cx: number, cy: number, gt: (lx: number, ly: number) => number): void {
    const s = this.seed, ox = cx * CHUNK, oy = cy * CHUNK;
    const rules = this.style.details;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // une tuile de marge : un détail qui déborde du morceau est dessiné des deux côtés, sans couture
    for (let ly = -1; ly <= CHUNK; ly++) {
      for (let lx = -1; lx <= CHUNK; lx++) {
        if (gt(lx, ly) !== Terrain.Sol) continue;
        const wx = ox + lx, wy = oy + ly;
        let cl = -1;
        for (let r = 0; r < rules.length; r++) {
          const rule = rules[r];
          let p = rule.p;
          if (rule.clump) {
            if (cl < 0) cl = this.vnoise(wx / 4.5 + 51 + r * 7, wy / 4.5 - 23, s + 31 + r);
            p *= Math.min(2.6, Math.max(0, (cl - 0.28) * 3.2));
          }
          if (hash2(wx, wy, s + 50 + r) >= p) continue;
          const hh = hash2(wx, wy, s + 60 + r);
          const x = lx * TP + 2 + hash2(wx, wy, s + 80 + r) * (TP - 4), y = ly * TP + 2 + hash2(wx, wy, s + 90 + r) * (TP - 4);
          drawDetail(g, rule.kind, x, y, hh);
          break;
        }
      }
    }
    g.lineCap = 'butt';
  }

  // ------------------------------------------------------------ tapis vivant
  /** Oublie les textures de tapis (changement de teinte) : elles se refont au prochain balayage. */
  viderTapis(): void { this.tapis.clear(); this.lastTapisRef = null; this.lastScan = -100; }

  /** Recalcule (pas à chaque image) la signature du tapis par morceau. */
  scanTapis(state: GameState): void {
    const tp = state.tapis;
    const changed = tp !== this.lastTapisRef || tp.size !== this.lastTapisSize;
    if (!changed && this.frame - this.lastScan < 20) return;
    if (changed && this.frame - this.lastScan < 3) return;
    this.lastScan = this.frame; this.lastTapisRef = tp; this.lastTapisSize = tp.size;
    // sommes par morceau dans un tableau (fenêtre de ACC x ACC morceaux autour du cerveau), une Map
    // seulement pour ce qui en sort : des milliers de tuiles, pas d'accès à une Map pour chacune
    const acc = this.acc, used = this.accUsed, list = this.accList;
    const bcx = Math.floor(state.brain.x / CHUNK) - (ACC >> 1), bcy = Math.floor(state.brain.y / CHUNK) - (ACC >> 1);
    let extra: Map<number, number> | null = null;
    const add = (cx: number, cy: number, h: number): void => {
      const ix = cx - bcx, iy = cy - bcy;
      if (ix >= 0 && iy >= 0 && ix < ACC && iy < ACC) {
        const i = iy * ACC + ix;
        if (!used[i]) { used[i] = 1; acc[i] = 0; list.push(i); }
        acc[i] += h; // tableau d'entiers non signés de 32 bits : même somme que (s + h) >>> 0
        return;
      }
      if (!extra) extra = new Map();
      const k = nkey(cx, cy);
      extra.set(k, ((extra.get(k) ?? 0) + h) >>> 0);
    };
    for (const k of tp) {
      const x = Math.floor(k / 65536) - 32768, y = (k % 65536) - 32768;
      const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
      const lx = x - cx * CHUNK, ly = y - cy * CHUNK;
      const h = (Math.imul((k | 0) ^ (k >>> 16), 2654435761) >>> 0) + 1;
      add(cx, cy, h);
      const ex = lx === 0 ? -1 : lx === CHUNK - 1 ? 1 : 0;
      const ey = ly === 0 ? -1 : ly === CHUNK - 1 ? 1 : 0;
      if (ex) add(cx + ex, cy, h);
      if (ey) add(cx, cy + ey, h);
      if (ex && ey) add(cx + ex, cy + ey, h);
    }
    const sigs: Map<number, number> = extra ?? new Map<number, number>();
    for (const i of list) { sigs.set(nkey(bcx + (i % ACC), bcy + Math.floor(i / ACC)), acc[i] >>> 0); used[i] = 0; }
    list.length = 0;
    for (const [k, t] of this.tapis) if (!sigs.has(k)) { this.tapis.delete(k); void t; }
    for (const [k, sig] of sigs) {
      const t = this.tapis.get(k);
      if (!t) this.tapis.set(k, { canvas: null, sig, drawn: -1, cx: Math.floor(k / 8192) - 4096, cy: (k % 8192) - 4096 });
      else t.sig = sig;
    }
  }

  /** Signature de ce que montre la texture de tapis du morceau (0 s'il n'y en a pas) : sert au décor composé. */
  tapisDrawn(cx: number, cy: number): number {
    const t = this.tapis.get(nkey(cx, cy));
    return t && t.canvas ? (t.drawn >>> 0) || 1 : 0;
  }

  /** Signature visée du tapis du morceau (0 s'il n'y en a pas) : change dès que le tapis change, avant que sa texture soit refaite. */
  tapisSig(cx: number, cy: number): number {
    const t = this.tapis.get(nkey(cx, cy));
    return t ? t.sig >>> 0 : 0;
  }

  /** Vrai si la texture de tapis du morceau montre bien sa signature visée. */
  tapisAJour(cx: number, cy: number): boolean {
    const t = this.tapis.get(nkey(cx, cy));
    return !t || t.drawn === t.sig;
  }

  tapisTex(state: GameState, cx: number, cy: number): HTMLCanvasElement | null {
    const t = this.tapis.get(nkey(cx, cy));
    if (!t) return null;
    if (t.drawn !== t.sig && (this.tapisBuilt < 3 || !t.canvas)) {
      this.tapisBuilt++;
      t.canvas = this.buildTapis(state, cx, cy, t.canvas);
      t.drawn = t.sig;
    }
    return t.canvas;
  }

  /**
   * Tapis vivant d'un morceau : chair sombre et unie (pour que tentacules et organes ressortent), bord festonné
   * avec liseré sombre et fin halo, coeur plus dense, fibres orientées vers le cerveau, pustules et pores.
   */
  private buildTapis(state: GameState, cx: number, cy: number, reuse: HTMLCanvasElement | null): HTMLCanvasElement {
    const canvas = reuse ?? document.createElement('canvas');
    if (!reuse) { canvas.width = SIZE; canvas.height = SIZE; }
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, SIZE, SIZE);
    const ox = cx * CHUNK, oy = cy * CHUNK, s = this.seed;
    const tp = state.tapis;
    // présence du tapis sur le morceau et trois tuiles autour (bord et coeur)
    const W = CHUNK + 6;
    const has = tapisHas;
    for (let ly = -3; ly < CHUNK + 3; ly++) for (let lx = -3; lx < CHUNK + 3; lx++) has[(ly + 3) * W + lx + 3] = tp.has(tkey(ox + lx, oy + ly)) && this.terrainAt(state, ox + lx, oy + ly) !== Terrain.Roche ? 1 : 0;
    const at = (lx: number, ly: number): number => has[(ly + 3) * W + lx + 3];
    const tiles: number[] = [];
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) if (at(lx, ly)) tiles.push(lx, ly);
    if (!tiles.length) return canvas;
    // festons : petites bosses sur les côtés ouverts, ajoutées aux disques
    const bumps: number[] = [];
    const core: number[] = [];
    for (let i = 0; i < tiles.length; i += 2) {
      const lx = tiles[i], ly = tiles[i + 1], wx = ox + lx, wy = oy + ly;
      const h = hash2(wx, wy, s + 34);
      const sides: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      let open = 0;
      for (let k = 0; k < 4; k++) {
        const [dx, dy] = sides[k];
        if (at(lx + dx, ly + dy)) continue;
        open++;
        const hk = hash2(wx * 4 + k, wy, s + 35);
        if (hk < 0.75) {
          const along = (hash2(wx * 4 + k, wy, s + 36) - 0.5) * 0.7;
          bumps.push(lx + 0.5 + dx * 0.5 + (dy ? along : 0), ly + 0.5 + dy * 0.5 + (dx ? along : 0), 0.22 + hk * 0.22);
        }
      }
      if (!open) {
        let all = true;
        for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2; dx++) if (!at(lx + dx, ly + dy)) { all = false; break; }
        if (all) core.push(lx, ly);
      }
      void h;
    }
    const pass = (extra: number, bumpExtra: number, fill: string, list: number[], scaleR = 1): void => {
      g.fillStyle = fill;
      g.beginPath();
      for (let i = 0; i < list.length; i += 2) {
        const lx = list[i], ly = list[i + 1], wx = ox + lx, wy = oy + ly;
        const r = (0.8 + hash2(wx, wy, s + 31) * 0.17 + extra) * TP * scaleR;
        const x = (lx + 0.5 + (hash2(wx, wy, s + 32) - 0.5) * 0.14) * TP;
        const y = (ly + 0.5 + (hash2(wx, wy, s + 33) - 0.5) * 0.14) * TP;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, TAU);
      }
      if (scaleR === 1) {
        for (let i = 0; i < bumps.length; i += 3) {
          const r = (bumps[i + 2] + bumpExtra) * TP;
          g.moveTo(bumps[i] * TP + r, bumps[i + 1] * TP);
          g.arc(bumps[i] * TP, bumps[i + 1] * TP, r, 0, TAU);
        }
      }
      g.fill();
    };
    // banquise : la chaleur de la colonie fait fondre la neige autour du tapis (neige fondue, bleu sombre)
    if (this.biomeId === 'banquise') { pass(0.62, 0.55, 'rgba(70,98,140,0.16)', tiles); pass(0.48, 0.42, 'rgba(60,84,124,0.2)', tiles); }
    pass(0.34, 0.3, 'rgba(18,5,22,0.15)', tiles);
    pass(0.2, 0.17, 'rgba(18,5,22,0.22)', tiles);
    pass(0.1, 0.09, '#12070f', tiles);
    pass(0, 0, tc('#2b1330'), tiles);
    if (core.length) pass(-0.1, 0, tc('#321638'), core, 0.92);
    // fibres orientées vers le cerveau, pustules et pores
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    const fibers = new Path2D(), fibersDark = new Path2D(), pust = new Path2D(), pores = new Path2D();
    for (let i = 0; i < tiles.length; i += 2) {
      const lx = tiles[i], ly = tiles[i + 1], wx = ox + lx, wy = oy + ly;
      const h1 = hash2(wx, wy, s + 41), h2 = hash2(wx, wy, s + 42), h3 = hash2(wx, wy, s + 43);
      const px = lx * TP, py = ly * TP;
      if (h1 > 0.3) {
        const x0 = px + (0.2 + h2 * 0.6) * TP, y0 = py + (0.2 + h3 * 0.6) * TP;
        const dxw = bx - (wx + 0.5), dyw = by - (wy + 0.5);
        const a = Math.atan2(dyw, dxw) + (h3 - 0.5) * 0.9;
        const len = (0.55 + h1 * 0.5) * TP;
        const bend = (h2 - 0.5) * 0.9;
        const mx = x0 + Math.cos(a + bend) * len * 0.5, my = y0 + Math.sin(a + bend) * len * 0.5;
        const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
        fibersDark.moveTo(x0 + 0.6, y0 + 0.8); fibersDark.quadraticCurveTo(mx + 0.6, my + 0.8, x1 + 0.6, y1 + 0.8);
        fibers.moveTo(x0, y0); fibers.quadraticCurveTo(mx, my, x1, y1);
        if (h1 > 0.78) {
          const bx2 = mx + Math.cos(a + 0.9) * len * 0.4, by2 = my + Math.sin(a + 0.9) * len * 0.4;
          fibers.moveTo(mx, my); fibers.lineTo(bx2, by2);
        }
      }
      if (h3 > 0.78) { const x = px + h1 * TP, y = py + h2 * TP, r = 1.4 + h3; pust.moveTo(x + r, y); pust.arc(x, y, r, 0, TAU); }
      else if (h3 < 0.2) { const x = px + h2 * TP, y = py + h1 * TP; pores.moveTo(x + 2, y); pores.arc(x, y, 2, 0, TAU); }
    }
    g.lineCap = 'round';
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(10,3,14,0.35)'; g.stroke(fibersDark);
    g.lineWidth = 1.1; g.strokeStyle = tc('rgba(104,46,112,0.5)'); g.stroke(fibers);
    g.lineCap = 'butt';
    g.fillStyle = tc('rgba(140,58,118,0.3)'); g.fill(pust);
    g.fillStyle = 'rgba(10,4,12,0.4)'; g.fill(pores);
    // la roche n'est jamais couverte (les disques débordent sur les tuiles voisines) ; l'eau reste couverte
    // mais teintée de bleu-gris à rayures : même règle que la pose (seul le sol se construit)
    const rock = new Path2D(), water = new Path2D();
    let anyRock = false, anyWater = false;
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      const t = this.terrainAt(state, ox + lx, oy + ly);
      if (t === Terrain.Roche) { rock.rect(lx * TP, ly * TP, TP, TP); anyRock = true; }
      else if (t === Terrain.Eau) { water.rect(lx * TP, ly * TP, TP, TP); anyWater = true; }
    }
    if (anyRock) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(rock); }
    if (anyWater) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(70,120,160,0.62)'; g.fill(water);
      g.save(); g.clip(water);
      g.strokeStyle = 'rgba(190,220,235,0.4)'; g.lineWidth = 1.2;
      g.beginPath();
      for (let d = -SIZE; d < SIZE * 2; d += 7) { g.moveTo(d, 0); g.lineTo(d + SIZE, SIZE); }
      g.stroke();
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
    this.habillerTapis(g);
    return canvas;
  }

  /** Style visuel : le tapis vivant (transparent par endroits) est assombri en Néon, lavé et hachuré en Encre. */
  private habillerTapis(g: CanvasRenderingContext2D): void {
    const id = this.styleId;
    if (id === 'classique') return;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = id === 'neon' ? 'rgba(4,6,28,0.55)' : 'rgba(214,198,166,0.42)';
    g.fillRect(0, 0, SIZE, SIZE);
    if (id === 'encre') {
      if (!this.hachure) this.hachure = hachurePattern(g);
      if (this.hachure) { g.fillStyle = this.hachure; g.fillRect(0, 0, SIZE, SIZE); }
    }
    g.restore();
  }
}
