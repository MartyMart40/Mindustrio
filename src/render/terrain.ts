/**
 * Terrain et tapis vivant, dessinés par morceaux sur des canvas hors écran.
 * Le terrain ne dépend que de la graine : son cache n'est jamais invalidé.
 * Le tapis est redessiné quand la signature de ses tuiles change.
 */
import { CHUNK, ckey, NodeKind, tkey, Terrain } from '../sim/types';
import type { Chunk, GameState } from '../sim/types';
import { generateChunk } from '../sim/world';
import { biomeOf } from '../content/content';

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

export class ChunkCache {
  seed = 0;
  /** planète courante : elle fixe le biome, donc la génération et les couleurs */
  planet = 1;
  private solA: RGB = [57, 53, 38]; private solB: RGB = [66, 71, 44]; private solC: RGB = [80, 63, 43];
  private rocheA: RGB = [92, 86, 80]; private rocheB: RGB = [70, 66, 66];
  private eauA: RGB = [30, 62, 68]; private eauB: RGB = [22, 44, 56];
  /** couleur de fond (sol moyen) et teintes des arbres, lues dans la palette du biome */
  solCss = 'rgb(60,57,40)';
  treeDark = '#28572b'; treeMid = '#3a7636'; treeLight = '#5c9549';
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

  reset(seed: number, planet = 1): void {
    this.seed = seed;
    this.planet = planet;
    try {
      const pal = biomeOf(planet).palette;
      const sol = hexRgb(pal.sol), sol2 = hexRgb(pal.sol2), roche = hexRgb(pal.roche), eau = hexRgb(pal.eau), arbre = hexRgb(pal.arbre);
      this.solA = scale(sol, 1.12); this.solB = scale(sol2, 1.12);
      this.solC = mix(this.solA, [112, 84, 56], 0.4);
      this.rocheA = scale(roche, 1.1); this.rocheB = scale(roche, 0.82);
      this.eauA = eau; this.eauB = scale(eau, 0.72);
      this.solCss = css(mix(this.solA, this.solB, 0.5));
      this.treeDark = css(scale(arbre, 0.66)); this.treeMid = css(scale(arbre, 0.9)); this.treeLight = css(mix(arbre, [235, 245, 190], 0.28));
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
        const g = c.getContext('2d')!;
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

  private buildTerrain(state: GameState, cx: number, cy: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE; canvas.height = SIZE;
    const g = canvas.getContext('2d')!;
    const c = this.chunk(state, cx, cy);
    const s = this.seed;
    const ox = cx * CHUNK, oy = cy * CHUNK;
    const at = (lx: number, ly: number): number => {
      if (lx >= 0 && ly >= 0 && lx < CHUNK && ly < CHUNK) return c.terrain[ly * CHUNK + lx];
      return this.terrainAt(state, ox + lx, oy + ly);
    };
    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const wx = ox + lx, wy = oy + ly;
        const t = c.terrain[ly * CHUNK + lx];
        const n1 = this.vnoise(wx / 7, wy / 7, s);
        const n2 = this.vnoise(wx / 2.6 + 40, wy / 2.6 - 17, s + 5);
        const j = (hash2(wx, wy, s + 9) - 0.5) * 7;
        let col: RGB;
        if (t === Terrain.Eau) col = mix(this.eauA, this.eauB, n1);
        else if (t === Terrain.Roche) col = mix(this.rocheA, this.rocheB, n2);
        else col = mix(mix(this.solA, this.solB, n1), this.solC, Math.max(0, n2 - 0.55) * 1.6);
        g.fillStyle = css(col, t === Terrain.Eau ? j * 0.4 : j);
        g.fillRect(lx * TP, ly * TP, TP, TP);
      }
    }
    // détails et bordures
    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const wx = ox + lx, wy = oy + ly;
        const t = c.terrain[ly * CHUNK + lx];
        const px = lx * TP, py = ly * TP;
        const h1 = hash2(wx, wy, s + 21), h2 = hash2(wx, wy, s + 22), h3 = hash2(wx, wy, s + 23);
        if (t === Terrain.Sol) {
          g.fillStyle = h3 > 0.5 ? 'rgba(20,18,10,0.22)' : 'rgba(150,150,96,0.13)';
          g.fillRect(px + ((h1 * 13) | 0), py + ((h2 * 13) | 0), 2, 2);
          if (h3 > 0.72) {
            g.fillStyle = 'rgba(112,128,70,0.22)';
            g.fillRect(px + ((h2 * 12) | 0), py + ((h1 * 11) | 0), 1, 4);
            g.fillRect(px + ((h2 * 12) | 0) + 2, py + ((h1 * 11) | 0) + 1, 1, 3);
          }
        } else if (t === Terrain.Roche) {
          const up = at(lx, ly - 1) !== Terrain.Roche, dn = at(lx, ly + 1) !== Terrain.Roche;
          const le = at(lx - 1, ly) !== Terrain.Roche, ri = at(lx + 1, ly) !== Terrain.Roche;
          g.fillStyle = 'rgba(200,190,175,0.20)';
          if (up) g.fillRect(px, py, TP, 3);
          if (le) g.fillRect(px, py, 2, TP);
          g.fillStyle = 'rgba(12,10,12,0.50)';
          if (dn) g.fillRect(px, py + TP - 4, TP, 4);
          if (ri) g.fillRect(px + TP - 3, py, 3, TP);
          g.strokeStyle = 'rgba(25,22,24,0.35)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(px + 2 + h1 * 6, py + 3 + h2 * 4);
          g.lineTo(px + 7 + h2 * 5, py + 8 + h3 * 3);
          g.lineTo(px + 6 + h3 * 8, py + 13);
          g.stroke();
        } else {
          const up = at(lx, ly - 1) !== Terrain.Eau, dn = at(lx, ly + 1) !== Terrain.Eau;
          const le = at(lx - 1, ly) !== Terrain.Eau, ri = at(lx + 1, ly) !== Terrain.Eau;
          g.fillStyle = 'rgba(8,14,18,0.45)';
          if (up) g.fillRect(px, py, TP, 3);
          if (le) g.fillRect(px, py, 3, TP);
          g.fillStyle = 'rgba(150,190,170,0.20)';
          if (dn) g.fillRect(px, py + TP - 2, TP, 2);
          if (ri) g.fillRect(px + TP - 2, py, 2, TP);
          if (h3 > 0.6) {
            g.strokeStyle = 'rgba(150,200,200,0.16)';
            g.lineWidth = 1;
            g.beginPath();
            g.arc(px + 4 + h1 * 8, py + 6 + h2 * 8, 3.5, Math.PI * 1.15, Math.PI * 1.85);
            g.stroke();
          }
        }
      }
    }
    // grille très discrète
    g.fillStyle = 'rgba(0,0,0,0.07)';
    for (let i = 0; i < CHUNK; i++) { g.fillRect(i * TP, 0, 1, SIZE); g.fillRect(0, i * TP, SIZE, 1); }
    return canvas;
  }

  // ------------------------------------------------------------ tapis vivant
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

  private buildTapis(state: GameState, cx: number, cy: number, reuse: HTMLCanvasElement | null): HTMLCanvasElement {
    const canvas = reuse ?? document.createElement('canvas');
    if (!reuse) { canvas.width = SIZE; canvas.height = SIZE; }
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, SIZE, SIZE);
    const ox = cx * CHUNK, oy = cy * CHUNK, s = this.seed;
    const tp = state.tapis;
    const tiles: number[] = [];
    for (let ly = -1; ly <= CHUNK; ly++) for (let lx = -1; lx <= CHUNK; lx++) {
      if (tp.has(tkey(ox + lx, oy + ly))) tiles.push(lx, ly);
    }
    const pass = (extra: number, fill: string): void => {
      g.fillStyle = fill;
      g.beginPath();
      for (let i = 0; i < tiles.length; i += 2) {
        const lx = tiles[i], ly = tiles[i + 1], wx = ox + lx, wy = oy + ly;
        const r = (0.8 + hash2(wx, wy, s + 31) * 0.17 + extra) * TP;
        const x = (lx + 0.5 + (hash2(wx, wy, s + 32) - 0.5) * 0.14) * TP;
        const y = (ly + 0.5 + (hash2(wx, wy, s + 33) - 0.5) * 0.14) * TP;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, Math.PI * 2);
      }
      g.fill();
    };
    pass(0.13, '#12070f');
    pass(0, '#2b1330');
    // texture charnue : veines et pustules
    g.lineWidth = 1.2;
    for (let i = 0; i < tiles.length; i += 2) {
      const lx = tiles[i], ly = tiles[i + 1], wx = ox + lx, wy = oy + ly;
      const h1 = hash2(wx, wy, s + 41), h2 = hash2(wx, wy, s + 42), h3 = hash2(wx, wy, s + 43);
      const px = lx * TP, py = ly * TP;
      if (h1 > 0.45) {
        g.strokeStyle = 'rgba(120,48,110,0.42)';
        g.beginPath();
        g.moveTo(px + h2 * TP, py + h3 * TP);
        g.quadraticCurveTo(px + TP * (0.5 + (h3 - 0.5)), py + TP * 0.5, px + h3 * TP + 6, py + h2 * TP + 7);
        g.stroke();
      }
      if (h3 > 0.7) {
        g.fillStyle = 'rgba(176,64,128,0.32)';
        g.beginPath(); g.arc(px + h1 * TP, py + h2 * TP, 1.6 + h3, 0, Math.PI * 2); g.fill();
      } else if (h3 < 0.25) {
        g.fillStyle = 'rgba(10,4,12,0.4)';
        g.beginPath(); g.arc(px + h2 * TP, py + h1 * TP, 2.2, 0, Math.PI * 2); g.fill();
      }
    }
    return canvas;
  }
}
