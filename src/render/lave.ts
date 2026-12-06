/**
 * Lave vivante du volcan. Rendu seulement, rien dans la simulation.
 *
 * Le sol est cuit dans une texture par morceau (terrain.ts, drawLave) : la lave y a déjà sa croûte, son cœur orange et son
 * liseré. Ce qui bouge est un calque léger par-dessus, jamais un redessin du sol : un motif périodique pré-rendu (huit
 * images de courants et de veines incandescentes, raccord parfait d'une tuile à l'autre) rempli dans UN tracé par morceau
 * (rectangles des tuiles de lave, calculés une fois), que la matrice du motif fait couler, et dont l'image change quelques
 * fois par seconde pour que la lave pulse. Haute : une seconde couche à une autre échelle, qui coule dans l'autre sens, et
 * un fondu entre deux images. Moyenne : une couche. Basse et Effets réduits : rien (la texture cuite suffit).
 *
 * Styles : Classique (additif, orange et jaune), Néon (additif, rose et blanc, la lave reste un tube de lumière malgré le voile
 * de nuit du sol), Encre (traits d'encre sanguine, sans lumière). Contraste élevé : jaune franc.
 * Les lumières de nuit (voir eclairage.ts) sont données par `lumieres` : un point toutes les quatre tuiles, au cœur des coulées.
 */
import { CHUNK } from '../sim/types';
import type { GameState } from '../sim/types';
import type { ChunkCache } from './terrain';
import type { ReglagesEau } from './eau';

const LAVE = 3;
const TAU = Math.PI * 2;
/** taille d'une image du motif en pixels, et nombre de tuiles qu'elle couvre (raccord périodique) */
const P = 128;
const TUILES = 4;
const N = 8;
/** zoom minimal (pixels par tuile) du calque animé */
export const ZOOM_LAVE = 7;

export type VarianteLave = 'classique' | 'neon' | 'encre' | 'contraste';

/** Variante du calque selon le style et le mode de couleurs (le contraste élevé prime). */
export function varianteLave(style: string, mode: string): VarianteLave {
  if (mode === 'contraste') return 'contraste';
  return style === 'neon' ? 'neon' : style === 'encre' ? 'encre' : 'classique';
}

/** Intensité 0 à 1 d'un point du motif (périodique en x et en y sur [0, 1), et en phase sur un tour). Pure, testée. */
export function chaleurMotif(u: number, v: number, phase: number): number {
  const wu = u + 0.05 * Math.sin(TAU * (2 * v) + phase);
  const a = Math.sin(TAU * (2 * wu + v) + phase);
  const b = Math.sin(TAU * (wu - 2 * v) - phase);
  const c = Math.sin(TAU * (3 * wu + 2 * v) + 2 * phase);
  const s = (a + b + 0.6 * c) / 2.6;
  const veine = Math.exp(-s * s * 38);
  const lueur = 0.5 + 0.5 * s;
  return Math.min(1, 0.85 * veine + 0.32 * lueur * lueur);
}

interface Motifs { cv: HTMLCanvasElement[]; pat: (CanvasPattern | null)[] }

function fabriquer(v: VarianteLave): Motifs | null {
  if (typeof document === 'undefined') return null;
  const cv: HTMLCanvasElement[] = [];
  for (let k = 0; k < N; k++) {
    const c = document.createElement('canvas');
    c.width = P; c.height = P;
    const g = c.getContext('2d');
    if (!g) return null;
    const img = g.createImageData(P, P);
    const d = img.data;
    const phase = (TAU * k) / N;
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
      const h = chaleurMotif(x / P, y / P, phase);
      const o = (y * P + x) * 4;
      if (v === 'neon') { d[o] = 255; d[o + 1] = 70 + 150 * h * h; d[o + 2] = 190 + 65 * h; d[o + 3] = 255 * Math.min(1, h * 1.05); }
      // Encre : une encre sanguine (rouge brique) pour que la coulée se lise comme de la lave et non comme un relief de plus
      else if (v === 'encre') { d[o] = 158; d[o + 1] = 40; d[o + 2] = 14; d[o + 3] = 255 * Math.min(0.95, h * 1.15); }
      else if (v === 'contraste') { d[o] = 255; d[o + 1] = 232 + 23 * h; d[o + 2] = 60 + 150 * h * h; d[o + 3] = 255 * Math.min(1, h * 1.1); }
      else { d[o] = 255; d[o + 1] = 110 + 140 * h; d[o + 2] = 18 + 90 * h * h; d[o + 3] = 255 * Math.min(1, h * 0.95); }
    }
    g.putImageData(img, 0, 0);
    cv.push(c);
  }
  return { cv, pat: new Array<CanvasPattern | null>(N).fill(null) };
}

interface Lot {
  /** rectangles des tuiles de lave (un par suite horizontale), reculés de 0,1 tuile des bords libres */
  path: Path2D | null;
  /** centres des lumières de nuit (x, y à plat) */
  spots: number[];
}

const cle = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);

export class Lave {
  reglages: ReglagesEau = { niveau: 2, anim: true, herbe: true, jolie: true };
  private lots = new Map<number, Lot>();
  private motifs = new Map<VarianteLave, Motifs | null>();
  private built = 0;
  private seed = -1;
  /** morceaux dessinés à l'image précédente (mesures) */
  morceaux = 0;

  reset(): void { this.lots.clear(); this.seed = -1; }

  private lot(chunks: ChunkCache, state: GameState, cx: number, cy: number): Lot | null {
    const k = cle(cx, cy);
    const l = this.lots.get(k);
    if (l) return l;
    if (this.built >= 3) return null;
    this.built++;
    const ch = chunks.chunk(state, cx, cy);
    const T = ch.terrain;
    const ox = cx * CHUNK, oy = cy * CHUNK;
    const lave = (lx: number, ly: number): boolean => (lx >= 0 && ly >= 0 && lx < CHUNK && ly < CHUNK ? T[ly * CHUNK + lx] === LAVE : chunks.terrainAt(state, ox + lx, oy + ly) === LAVE);
    const lot: Lot = { path: null, spots: [] };
    const path = new Path2D();
    let any = false;
    const I = 0.1;
    for (let ly = 0; ly < CHUNK; ly++) {
      let run = -1;
      for (let lx = 0; lx <= CHUNK; lx++) {
        const here = lx < CHUNK && T[ly * CHUNK + lx] === LAVE;
        if (here && run < 0) run = lx;
        if (!here && run >= 0) {
          let haut = true, bas = true;
          for (let i = run; i < lx; i++) { if (lave(i, ly - 1)) haut = false; if (lave(i, ly + 1)) bas = false; }
          const gauche = lave(run - 1, ly), droite = lave(lx, ly);
          const x = ox + run + (gauche ? 0 : I), w = lx - run - (gauche ? 0 : I) - (droite ? 0 : I);
          const y = oy + ly + (haut ? I : 0), h = 1 - (haut ? I : 0) - (bas ? I : 0);
          path.rect(x, y, w, h);
          any = true;
          run = -1;
        }
      }
    }
    for (let ly = 0; ly < CHUNK; ly++) for (let lx = 0; lx < CHUNK; lx++) {
      if (((ox + lx) & 3) !== 1 || ((oy + ly) & 3) !== 1 || T[ly * CHUNK + lx] !== LAVE) continue;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (lave(lx + dx, ly + dy)) n++;
      if (n >= 6) lot.spots.push(ox + lx + 0.5, oy + ly + 0.5);
    }
    lot.path = any ? path : null;
    this.lots.set(k, lot);
    if (this.lots.size > 150) { let n = 0; for (const kk of this.lots.keys()) { this.lots.delete(kk); if (++n > 50) break; } }
    return lot;
  }

  private motif(g: CanvasRenderingContext2D, v: VarianteLave, i: number): CanvasPattern | null {
    let m = this.motifs.get(v);
    if (m === undefined) { m = fabriquer(v); this.motifs.set(v, m); }
    if (m === null) return null;
    let p = m.pat[i];
    if (p === null) { p = g.createPattern(m.cv[i], 'repeat'); m.pat[i] = p; }
    return p;
  }

  /** Lumières de nuit des coulées visibles (x, y à plat dans `out`), au plus `cap`. Renvoie le nombre de points. */
  lumieres(chunks: ChunkCache, state: GameState, x0: number, y0: number, x1: number, y1: number, out: number[], cap: number): number {
    out.length = 0;
    this.built = 0;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const l = this.lot(chunks, state, cx, cy);
      if (l === null) continue;
      for (let i = 0; i < l.spots.length && out.length < cap * 2; i += 2) {
        const x = l.spots[i], y = l.spots[i + 1];
        if (x >= x0 - 4 && x <= x1 + 4 && y >= y0 - 4 && y <= y1 + 4) out.push(x, y);
      }
    }
    return out.length / 2;
  }

  /** Dessine le calque animé dans le repère monde (une unité = une tuile), par-dessus le sol cuit, sous les unités. */
  draw(g: CanvasRenderingContext2D, chunks: ChunkCache, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, variante: VarianteLave, nuit: number): void {
    const r = this.reglages;
    this.morceaux = 0;
    if (!r.anim || r.niveau === 0 || zoom < ZOOM_LAVE) return;
    if (this.seed !== state.seed) { this.lots.clear(); this.seed = state.seed; }
    this.built = 0;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    const vis: Lot[] = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const l = this.lot(chunks, state, cx, cy);
      if (l !== null && l.path !== null) vis.push(l);
    }
    this.morceaux = vis.length;
    if (vis.length === 0) return;
    const haute = r.niveau === 2;
    const fi = Math.floor(time * 6) % N;
    const fr = (time * 6) % 1;
    const a = this.motif(g, variante, fi), b = this.motif(g, variante, (fi + 1) % N);
    if (a === null || b === null) return;
    const additif = variante !== 'encre';
    // la nuit la lave brille plus (elle perce l'obscurité) ; le jour elle reste franche
    const force = (variante === 'encre' ? 0.9 : 0.62 + 0.25 * Math.max(0, Math.min(1, nuit))) * (0.86 + 0.14 * Math.sin(time * 1.4));
    const s1 = TUILES / P;
    g.save();
    g.globalCompositeOperation = additif ? 'lighter' : 'source-over';
    // première couche : courants vers le sud-est, fondu entre deux images en Haute
    const m1 = { a: s1, b: 0, c: 0, d: s1, e: time * 0.09, f: time * 0.05 };
    a.setTransform(m1);
    g.fillStyle = a;
    g.globalAlpha = force * (haute ? 1 - fr : 1);
    for (let i = 0; i < vis.length; i++) g.fill(vis[i].path as Path2D);
    if (haute) {
      b.setTransform(m1);
      g.fillStyle = b;
      g.globalAlpha = force * fr;
      for (let i = 0; i < vis.length; i++) g.fill(vis[i].path as Path2D);
      // seconde couche : plus large, qui coule dans l'autre sens, une image décalée
      const c = this.motif(g, variante, (fi + 4) % N);
      if (c !== null) {
        const s2 = 6.5 / P;
        c.setTransform({ a: s2, b: 0, c: 0, d: s2, e: -time * 0.06 + 3, f: time * 0.04 + 1 });
        g.fillStyle = c;
        g.globalAlpha = force * 0.45;
        for (let i = 0; i < vis.length; i++) g.fill(vis[i].path as Path2D);
      }
    }
    g.restore();
  }
}
