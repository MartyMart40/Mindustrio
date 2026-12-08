/**
 * Lichens du Massif qui ondulent au vent. Rendu seulement, rien dans la simulation.
 *
 * Avant, les lichens étaient cuits dans le sol (cache du décor) et ne bougeaient pas. Quand les animations sont
 * permises (ni Effets réduits, ni mouvement réduit, ni qualité Basse), ils sortent du cache : cette passe les dessine
 * par-dessus le sol, seulement ceux de l'écran. Chaque tache est un lutin pré-rendu (planche de petits canvas :
 * quatre tailles, neuf états d'ondulation), choisi selon la rafale (rafaleVent, ambianceBiomeMath.ts) et la phase de
 * la tuile. Aucune allocation par image : les lots (positions) sont calculés une fois par morceau, la planche une
 * fois par teinte. Positions et tailles sont celles du dessin cuit (mêmes hachages), la couleur suit le style.
 *
 * Qualité Basse ou Effets réduits : cette passe n'est pas appelée et les lichens restent cuits, immobiles, comme avant.
 */
import { CHUNK, tkey } from '../sim/types';
import type { GameState } from '../sim/types';
import type { ChunkCache } from './terrain';
import { hash2 } from './terrain';
import { detailFixe } from './ambiance';
import { rafaleVent } from './ambianceBiomeMath';

const TAU = Math.PI * 2;
/** tailles pré-rendues (rayon 0,06 + 0,01 par cran, comme le dessin cuit) et états d'ondulation (de -1 à 1) */
const NB_TAILLES = 4;
const NB_ETATS = 9;
/** côté d'un lutin en tuiles, et en pixels de la planche */
const COTE = 0.56;
const PX = 24;
/** opacité du dessin cuit */
const ALPHA = 0.5;
/** au-dessous de ce zoom (pixels par tuile), plus de lichens ; ils se raréfient entre ce zoom et ZOOM_PLEIN */
export const ZOOM_LICHEN_MIN = 5;
export const ZOOM_PLEIN = 12;
/** nombre maximal de lichens dessinés par image */
const MAX_PAR_IMAGE = 1400;
const LOT_PAR_IMAGE = 6;

interface Lot { n: number; x: Float32Array; y: Float32Array; taille: Uint8Array; ph: Float32Array; rang: Float32Array }

/** Contexte de l'image fourni par le rendu. */
export interface ContexteLichens { biome: string; zoom: number; bx: number; by: number; br: number; teinte: number[] }

/** Indice d'état d'ondulation (0 à NB_ETATS - 1) pour une onde s de -1 à 1. */
export function etatOndulation(s: number): number {
  const e = Math.round((Math.max(-1, Math.min(1, s)) + 1) * 0.5 * (NB_ETATS - 1));
  return e < 0 ? 0 : e > NB_ETATS - 1 ? NB_ETATS - 1 : e;
}

/** Proportion de lichens gardés selon le zoom : tous au-dessus de ZOOM_PLEIN, aucun au-dessous de ZOOM_LICHEN_MIN. */
export function densiteLichens(zoom: number): number {
  if (zoom >= ZOOM_PLEIN) return 1;
  if (zoom <= ZOOM_LICHEN_MIN) return 0;
  return (zoom - ZOOM_LICHEN_MIN) / (ZOOM_PLEIN - ZOOM_LICHEN_MIN);
}

export class Lichens {
  private lots = new Map<number, Lot>();
  private planche: HTMLCanvasElement | null = null;
  private cleTeinte = '';
  private seed = -1;
  private planet = -1;
  private built = 0;
  /** lichens dessinés à l'image précédente (mesures) */
  dessines = 0;

  reset(): void { this.lots.clear(); this.seed = -1; }

  /** Planche de lutins : une ligne par taille, une colonne par état d'ondulation. null sans canvas. */
  private construirePlanche(rgb: number[]): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const cle = rgb[0] + ',' + rgb[1] + ',' + rgb[2];
    if (this.planche !== null && cle === this.cleTeinte) return this.planche;
    let cv = this.planche;
    if (cv === null) { cv = document.createElement('canvas'); cv.width = PX * NB_ETATS; cv.height = PX * NB_TAILLES; }
    const g = cv.getContext('2d');
    if (g === null) return null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgb(' + cle + ')';
    const k = PX / COTE;
    for (let t = 0; t < NB_TAILLES; t++) for (let e = 0; e < NB_ETATS; e++) {
      const s = (e / (NB_ETATS - 1)) * 2 - 1;
      const r = 0.065 + t * 0.01;
      // trois disques serrés comme le dessin cuit ; les deux petits se balancent, le grand s'étire à peine
      g.setTransform(k, 0, 0, k, e * PX + PX / 2, t * PX + PX / 2);
      g.beginPath();
      g.ellipse(s * 0.012, 0, r * (1 + 0.1 * s), r * (1 - 0.05 * s), 0, 0, TAU);
      const r1 = r * 0.7, x1 = 0.07 + 0.045 * s, y1 = 0.03 - 0.012 * Math.abs(s);
      g.moveTo(x1 + r1, y1); g.ellipse(x1, y1, r1, r1, 0, 0, TAU);
      const r2 = r * 0.6, x2 = -0.05 + 0.03 * s, y2 = 0.06 + 0.01 * s;
      g.moveTo(x2 + r2, y2); g.ellipse(x2, y2, r2, r2, 0, 0, TAU);
      g.fill();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.planche = cv; this.cleTeinte = cle;
    return cv;
  }

  private lot(chunks: ChunkCache, state: GameState, cx: number, cy: number): Lot | null {
    const k = (cx + 4096) * 8192 + (cy + 4096);
    const l = this.lots.get(k);
    if (l) return l;
    if (this.built >= LOT_PAR_IMAGE) return null;
    this.built++;
    const ch = chunks.chunk(state, cx, cy);
    const ox = cx * CHUNK, oy = cy * CHUNK;
    const cap = CHUNK * CHUNK;
    const x = new Float32Array(cap), y = new Float32Array(cap), taille = new Uint8Array(cap), ph = new Float32Array(cap), rang = new Float32Array(cap);
    let n = 0;
    for (let i = 0; i < cap; i++) {
      if (ch.nodeKind[i] !== 0) continue;
      const lx = i % CHUNK, ly = (i - lx) / CHUNK;
      const wx = ox + lx, wy = oy + ly;
      if (detailFixe('massif', ch.terrain[i], hash2(wx, wy, 93)) !== 'lichen') continue;
      const u = hash2(wx, wy, 94), v = hash2(wx, wy, 95);
      x[n] = wx + 0.2 + u * 0.6; y[n] = wy + 0.2 + v * 0.6;
      taille[n] = Math.min(NB_TAILLES - 1, Math.floor(u * NB_TAILLES));
      ph[n] = hash2(wx, wy, 98); rang[n] = hash2(wx, wy, 99);
      n++;
    }
    const lot: Lot = { n, x: x.slice(0, n), y: y.slice(0, n), taille: taille.slice(0, n), ph: ph.slice(0, n), rang: rang.slice(0, n) };
    this.lots.set(k, lot);
    if (this.lots.size > 120) { let c = 0; for (const kk of this.lots.keys()) { this.lots.delete(kk); if (++c > 40) break; } }
    return lot;
  }

  /** Dessine les lichens de l'écran (repère monde, une unité = une tuile). */
  draw(g: CanvasRenderingContext2D, chunks: ChunkCache, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, c: ContexteLichens): void {
    this.dessines = 0;
    if (c.biome !== 'massif') return;
    const dens = densiteLichens(c.zoom);
    if (dens <= 0) return;
    if (this.seed !== state.seed || this.planet !== state.planet) { this.lots.clear(); this.seed = state.seed; this.planet = state.planet; }
    chunks.teinteLichen(c.teinte);
    const planche = this.construirePlanche(c.teinte);
    if (planche === null) return;
    this.built = 0;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    const raf = rafaleVent(time);
    // le fond ondule à peine, les coups de vent amplifient
    const amp = 0.3 + 0.7 * raf;
    const t1 = time * 1.15;
    const bx = c.bx, by = c.by, br2 = (c.br + 1.2) * (c.br + 1.2);
    const tapis = state.tapis, organAt = state.organAt, segs = state.segments;
    let left = MAX_PAR_IMAGE;
    const demi = COTE / 2;
    g.save();
    g.globalAlpha = ALPHA;
    for (let cy = cy0; cy <= cy1 && left > 0; cy++) for (let cx = cx0; cx <= cx1 && left > 0; cx++) {
      const lot = this.lot(chunks, state, cx, cy);
      if (!lot) continue;
      for (let j = 0; j < lot.n; j++) {
        const x = lot.x[j], y = lot.y[j];
        if (x < x0 - 0.5 || x > x1 + 0.5 || y < y0 - 0.5 || y > y1 + 0.5) continue;
        if (lot.rang[j] >= dens) continue;
        const ddx = x - bx, ddy = y - by;
        if (ddx * ddx + ddy * ddy < br2) continue;
        const key = tkey(Math.floor(x), Math.floor(y));
        if (segs.has(key) || tapis.has(key) || organAt.has(key)) continue;
        if (left-- <= 0) break;
        const e = etatOndulation(Math.sin(t1 + lot.ph[j] * TAU + x * 0.4) * amp);
        g.drawImage(planche, e * PX, lot.taille[j] * PX, PX, PX, x - demi, y - demi, COTE, COTE);
      }
    }
    this.dessines = MAX_PAR_IMAGE - Math.max(0, left);
    g.restore();
  }
}
