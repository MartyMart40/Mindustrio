/**
 * Eau et sol vivants. Rendu seulement, rien dans la simulation.
 *
 * Deux familles, comme pour l'ambiance :
 *  - le décor statique (terrain.ts, mis en cache par morceau) reçoit des détails fixes : eau trouble du
 *    marais, bords de rive irréguliers, petits cailloux et feuilles mortes. Les fonctions « semer... » de
 *    ce fichier en donnent les positions (hachage de la tuile, jamais Math.random) ;
 *  - ce qui bouge est dessiné en direct, seulement dans la vue, en très peu d'appels : des motifs
 *    pré-rendus (ridules, ombres de vagues, reflets du ciel, trouble du marais) remplis dans un tracé par
 *    morceau d'eau et déplacés par la matrice du motif, une écume qui court le long des berges (tracé
 *    pointillé), et des touffes d'herbe en lutins pré-rendus qui se penchent au vent (qualité Haute).
 *
 * Le tracé d'eau d'un morceau laisse de côté les tuiles prises par le tapis vivant et les tentacules :
 * la colonie qui avance reste franche par-dessus l'eau. Il est refait seulement quand cela change.
 */
import { CHUNK, tkey, tkeyX, tkeyY } from '../sim/types';
import type { GameState } from '../sim/types';
import type { ChunkCache } from './terrain';
import { hash2 } from './terrain';
import { biomeStyle } from './palette';
import type { SegBucket } from './segindex';
import type { ChampFoulee, LectureHerbe } from './herbeFoulee';

const SOL = 0, ROCHE = 1, EAU = 2;
const TAU = Math.PI * 2;

// ------------------------------------------------------------ réglages (logique pure)

export interface ReglagesEau {
  /** 0 : rendu d'avant (Basse) ; 1 : eau animée sobre (Moyenne) ; 2 : tout (Haute) */
  niveau: 0 | 1 | 2;
  /** animations en direct permises (faux en Effets réduits ou mouvement réduit) */
  anim: boolean;
  /** touffes d'herbe qui ondulent (Haute, animations permises) */
  herbe: boolean;
  /** détails fixes plus soignés dans le décor statique (toutes les qualités sauf Basse) */
  jolie: boolean;
}

/** Réglages selon les préférences ; en Auto, le mode simplifié (résolution adaptative baissée) passe à Moyenne. */
export function reglagesEau(qualite: string, effets: string, mouvementReduit: boolean, simplifie: boolean): ReglagesEau {
  const niveau: 0 | 1 | 2 = qualite === 'basse' ? 0 : qualite === 'moyenne' ? 1 : qualite === 'haute' ? 2 : simplifie ? 1 : 2;
  const anim = effets !== 'reduits' && !mouvementReduit && niveau > 0;
  return { niveau, anim, herbe: anim && niveau === 2, jolie: niveau > 0 };
}

/** Zoom minimal (pixels par tuile) : motifs de l'eau, écume, herbe. */
export const ZOOM_EAU = 8;
export const ZOOM_ECUME = 12;
export const ZOOM_HERBE = 14;
/** nombre maximal de touffes dessinées par image */
export const HERBE_MAX = 90;

/** Reflets du ciel sur l'eau : 1 en plein jour, 0 la nuit. */
export function refletsCiel(nuit: number): number {
  return Math.max(0, Math.min(1, (0.75 - nuit) / 0.45));
}

/** Force de la crue 0 à 1 : l'eau est un peu plus claire et plus animée, l'écume plus large. */
export function echelleCrue(force: number): number {
  return 1 + 0.6 * Math.max(0, Math.min(1, force));
}

/** Inclinaison d'une touffe, en cinq crans de 0 (penchée à gauche) à 4 (à droite) : brise, rafales qui passent, frémissement. */
export function cranHerbe(time: number, wx: number, wy: number, ph: number, vent: number): number {
  const rafale = Math.sin(time * 0.55 - (wx * 0.11 + wy * 0.07));
  const fin = Math.sin(time * 1.9 + ph * TAU);
  const v = 0.2 * vent + 0.5 * rafale * (0.6 + 0.4 * vent) + 0.22 * fin;
  const c = Math.round((Math.max(-1, Math.min(1, v)) + 1) * 2);
  return c < 0 ? 0 : c > 4 ? 4 : c;
}

/** Cran d'une touffe couchée : le cran du vent déplacé vers le côté poussé (`pente` -1 à 1), de 0 à 4. */
export function cranCouche(cran: number, pente: number): number {
  const c = Math.round(cran + pente * 2.4);
  return c <= 0 ? 0 : c > 4 ? 4 : c;
}

// ------------------------------------------------------------ géométrie de l'eau d'un morceau (pure)

export interface GeoEau {
  /** rectangles x, y, largeur, hauteur (en tuiles) : l'eau libre, reculée de 0,2 tuile des rives */
  rects: number[];
  /** arcs de rive : x0, y0, cx, cy, x1, y1 (courbe quadratique), à 0,1 tuile dans l'eau */
  rive: number[];
  /** nombre de tuiles d'eau libre */
  tuiles: number;
}

const RECUL = 0.2;

/**
 * Eau d'un morceau de n x n tuiles dont le coin est (ox, oy).
 * `libre` : tuile d'eau sans tapis ni tentacule ; `eau` : tuile d'eau (couverte ou non), pour que
 * l'écume ne longe que les vraies berges, pas le tapis qui avance sur l'eau.
 */
/**
 * Arcs de rive d'une tuile d'eau : pour chaque côté ouvert (nord, est, sud, ouest), une ligne à D tuiles dans
 * l'eau, en deux courbes opposées ; aux coins convexes (deux côtés ouverts), les lignes sont raccourcies et
 * reliées par un arrondi. Courbes de six nombres : x0, y0, cx, cy, x1, y1.
 */
function arcsRive(out: number[], wx: number, wy: number, ex: boolean[], graine: number): void {
  const D = 0.13, RC = 0.28;
  // côté k (sens horaire) : départ, direction
  const X0 = [wx, wx + 1 - D, wx + 1, wx + D], Y0 = [wy + D, wy, wy + 1 - D, wy + 1];
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  for (let k = 0; k < 4; k++) {
    if (!ex[k]) continue;
    const debut = ex[(k + 3) % 4] ? RC : 0, fin = ex[(k + 1) % 4] ? RC : 0;
    const ax = X0[k] + DX[k] * debut, ay = Y0[k] + DY[k] * debut;
    const bx = X0[k] + DX[k] * (1 - fin), by = Y0[k] + DY[k] * (1 - fin);
    const j = (hash2(wx * 4 + k, wy, graine + 141) - 0.5) * 0.2, j2 = (hash2(wx * 4 + k, wy, graine + 142) - 0.5) * 0.2;
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const nx = -DY[k], ny = DX[k];
    out.push(ax, ay, (ax + mx) / 2 + nx * j, (ay + my) / 2 + ny * j, mx, my);
    out.push(mx, my, (mx + bx) / 2 + nx * j2, (my + by) / 2 + ny * j2, bx, by);
    if (fin > 0) {
      const k2 = (k + 1) % 4;
      const cx = k % 2 === 0 ? X0[k2] : X0[k], cy = k % 2 === 0 ? Y0[k] : Y0[k2];
      out.push(bx, by, cx, cy, X0[k2] + DX[k2] * RC, Y0[k2] + DY[k2] * RC);
    }
  }
}

export function construireEau(libre: (x: number, y: number) => boolean, eau: (x: number, y: number) => boolean, ox: number, oy: number, n: number, graine: number): GeoEau {
  const rects: number[] = [], rive: number[] = [];
  let tuiles = 0;
  for (let ly = 0; ly < n; ly++) {
    const wy = oy + ly;
    let run = -1, haut = false, bas = false;
    for (let lx = 0; lx <= n; lx++) {
      const wx = ox + lx;
      let ok = false, h = false, b = false;
      if (lx < n && libre(wx, wy)) {
        ok = true; tuiles++;
        h = !libre(wx, wy - 1); b = !libre(wx, wy + 1);
        // arcs de rive : seulement contre la terre ferme
        const ex = [!eau(wx, wy - 1), !eau(wx + 1, wy), !eau(wx, wy + 1), !eau(wx - 1, wy)];
        if (ex[0] || ex[1] || ex[2] || ex[3]) arcsRive(rive, wx, wy, ex, graine);
      }
      if (run >= 0 && (!ok || h !== haut || b !== bas)) {
        const gi = !libre(ox + run - 1, wy) ? RECUL : 0;
        const di = !libre(wx, wy) ? RECUL : 0;
        const y0 = wy + (haut ? RECUL : 0), hh = 1 - (haut ? RECUL : 0) - (bas ? RECUL : 0);
        const w = lx - run - gi - di;
        if (w > 0 && hh > 0) rects.push(ox + run + gi, y0, w, hh);
        run = -1;
      }
      if (ok && run < 0) { run = lx; haut = h; bas = b; }
    }
  }
  return { rects, rive, tuiles };
}

// ------------------------------------------------------------ détails fixes du décor statique (purs)

/**
 * Bords de rive irréguliers : taches sur la terre ferme le long de l'eau et de la roche.
 * Par groupes de cinq : x, y (en tuiles monde), rayon, type (0 terre humide, 1 caillou clair, 2 gravier sombre), variante 0 à 1.
 * `type(x, y)` donne le terrain (0 sol, 1 roche, 2 eau). Une tuile de marge est lue (même résultat des deux côtés d'une couture).
 */
export function semerBords(type: (x: number, y: number) => number, ox: number, oy: number, n: number, graine: number): number[] {
  const out: number[] = [];
  const dx = [0, 1, 0, -1], dy = [-1, 0, 1, 0];
  for (let ly = -1; ly <= n; ly++) for (let lx = -1; lx <= n; lx++) {
    const wx = ox + lx, wy = oy + ly;
    if (type(wx, wy) !== SOL) continue;
    for (let s = 0; s < 4; s++) {
      const voisin = type(wx + dx[s], wy + dy[s]);
      if (voisin === SOL) continue;
      const eau = voisin === EAU;
      const nb = 1 + (hash2(wx * 4 + s, wy, graine + 151) < (eau ? 0.7 : 0.45) ? 1 : 0) + (hash2(wx * 4 + s, wy, graine + 152) < 0.3 ? 1 : 0);
      for (let k = 0; k < nb; k++) {
        const t = 0.08 + 0.84 * hash2(wx * 4 + s, wy * 3 + k, graine + 153);
        const d = 0.02 + 0.3 * hash2(wx * 4 + s, wy * 3 + k, graine + 154);
        const v = hash2(wx * 4 + s, wy * 3 + k, graine + 155);
        // point sur le côté s de la tuile, rentré de d dans la terre ferme
        let x = wx, y = wy;
        if (s === 0) { x = wx + t; y = wy + d; } else if (s === 2) { x = wx + t; y = wy + 1 - d; }
        else if (s === 1) { x = wx + 1 - d; y = wy + t; } else { x = wx + d; y = wy + t; }
        if (eau) {
          if (k === 0) out.push(x, y, 0.07 + 0.07 * v, 0, v);
          else out.push(x, y, 0.025 + 0.025 * v, 1, v);
        } else {
          out.push(x, y, 0.03 + 0.04 * v, 2, v);
        }
      }
    }
  }
  return out;
}

/**
 * Cailloux et feuilles mortes éparpillés sur le sol nu du morceau (tuiles sans arbre ni gisement).
 * Par groupes de cinq : x, y, type (0 caillou, 1 feuille), taille (en tuiles), variante 0 à 1.
 */
export function semerSol(type: (x: number, y: number) => number, nu: (x: number, y: number) => boolean, ox: number, oy: number, n: number, graine: number, feuilles: boolean, cailloux: number): number[] {
  const out: number[] = [];
  for (let ly = 0; ly < n; ly++) for (let lx = 0; lx < n; lx++) {
    const wx = ox + lx, wy = oy + ly;
    const h = hash2(wx, wy, graine + 161);
    if (h >= cailloux + (feuilles ? 0.035 : 0)) continue;
    if (type(wx, wy) !== SOL || !nu(wx, wy)) continue;
    const v = hash2(wx, wy, graine + 162);
    const x = wx + 0.15 + 0.7 * hash2(wx, wy, graine + 163), y = wy + 0.15 + 0.7 * hash2(wx, wy, graine + 164);
    if (h < cailloux) out.push(x, y, 0, 0.04 + 0.04 * v, v);
    else out.push(x, y, 1, 0.07 + 0.04 * v, v);
  }
  return out;
}

/**
 * Touffes d'herbe d'un morceau : sur le bord des tuiles de sol (plus nombreuses contre l'eau et la roche,
 * par plaques), jamais là où l'herbe pousserait sur de l'eau. Par groupes de quatre : x, y (pied de la touffe), variante 0 à 2, phase 0 à 1.
 */
export function semerHerbe(type: (x: number, y: number) => number, nu: (x: number, y: number) => boolean, ox: number, oy: number, n: number, graine: number, cap: number): number[] {
  const out: number[] = [];
  for (let ly = 0; ly < n; ly++) for (let lx = 0; lx < n; lx++) {
    if (out.length >= cap * 4) return out;
    const wx = ox + lx, wy = oy + ly;
    const h = hash2(wx, wy, graine + 121);
    if (h > 0.45) continue;
    if (type(wx, wy) !== SOL || !nu(wx, wy) || type(wx, wy - 1) !== SOL) continue;
    const rive = type(wx - 1, wy) !== SOL || type(wx + 1, wy) !== SOL || type(wx, wy + 1) !== SOL;
    const plaque = hash2(wx >> 2, wy >> 2, graine + 122) < 0.55 ? 1.6 : 0.3;
    if (h >= (rive ? 0.24 : 0.06) * plaque) continue;
    const side = Math.floor(hash2(wx, wy, graine + 123) * 4);
    const t = 0.12 + 0.76 * hash2(wx, wy, graine + 124);
    let x = wx + t, y = wy + 0.96;
    if (side === 0) y = wy + 0.05; else if (side === 1) { x = wx + 0.95; y = wy + t; } else if (side === 3) { x = wx + 0.05; y = wy + t; }
    out.push(x, y, Math.floor(hash2(wx, wy, graine + 125) * 3), hash2(wx, wy, graine + 126));
  }
  return out;
}

type RGBt = [number, number, number];
const mixc = (a: RGBt, b: RGBt, t: number): RGBt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c: RGBt, a: number): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ------------------------------------------------------------ lutins pré-rendus

const TAU_ = TAU;
/** planche de l'eau : cellules de 64 x 16 pixels, 3 images de vague (colonnes) ; lignes : ridule courte, ridule longue, double ridule, reflet */
const RW = 64, RH = 16, RF = 3;

function fabriquerEau(biome: string, neon = false): HTMLCanvasElement {
  // Néon : l'eau scintille en cyan électrique (voir aussi le tracé additif dans Eau.draw)
  const foam = (neon ? [90, 230, 255] : biomeStyle(biome).foam) as RGBt;
  const clair = mixc(foam, [255, 255, 255], 0.55);
  const c = document.createElement('canvas');
  c.width = RW * RF; c.height = RH * 4;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (let f = 0; f < RF; f++) {
    const ph = (f / RF) * TAU_;
    const x0 = f * RW;
    const ligne = (row: number, xa: number, xb: number, amp: number, freq: number, dy: number, w: number, a: number): void => {
      g.beginPath();
      for (let x = xa; x <= xb; x += 2) {
        // l'amplitude s'éteint vers les bouts : la ridule se fond dans l'eau
        const k = Math.sin(((x - xa) / (xb - xa)) * Math.PI);
        const y = row * RH + RH / 2 + dy + Math.sin((x / RW) * TAU_ * freq + ph) * amp * k;
        if (x === xa) g.moveTo(x0 + x, y); else g.lineTo(x0 + x, y);
      }
      g.strokeStyle = rgba(foam, a); g.lineWidth = w; g.stroke();
    };
    ligne(0, 14, 50, 2.4, 1.5, 0, 1.6, 0.95);
    ligne(1, 4, 60, 2.8, 2, 0, 1.6, 0.9);
    ligne(2, 8, 56, 2.4, 1.5, -2.5, 1.5, 0.9);
    ligne(2, 18, 46, 2, 1.5, 3, 1.1, 0.6);
    // reflet : éclat allongé, plus vif au milieu
    g.save(); g.translate(x0 + RW / 2, 3 * RH + RH / 2); g.scale(1, 0.24);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, RW * 0.46);
    gr.addColorStop(0, rgba(clair, 0.95)); gr.addColorStop(0.5, rgba(clair, 0.45)); gr.addColorStop(1, rgba(clair, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, RW * 0.46, 0, TAU_); g.fill();
    g.restore();
    g.fillStyle = rgba(clair, 0.9);
    g.fillRect(x0 + RW / 2 - 1.2 + Math.sin(ph) * 3, 3 * RH + RH / 2 - 0.6, 2.4, 1.2);
  }
  return c;
}

// ------------------------------------------------------------ lutins d'herbe

const CELL = 48;
const CRANS = 5;

/** Planche de touffes : 3 variantes (lignes) x 5 inclinaisons (colonnes), tracées une fois. */
function fabriquerHerbier(clair: string, fonce: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CELL * CRANS; c.height = CELL * 3;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  const VAR = [
    [[-7, 17], [-3, 25], [1, 29], [5, 23], [8, 15]],
    [[-9, 14], [-5, 21], [-2, 27], [1, 31], [4, 26], [7, 20], [10, 13]],
    [[-4, 24], [0, 32], [4, 22], [8, 28]],
  ];
  for (let v = 0; v < 3; v++) for (let f = 0; f < CRANS; f++) {
    const sw = (f - 2) / 2;
    const bx = f * CELL + CELL / 2, by = v * CELL + CELL - 5;
    const lames = VAR[v];
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? fonce : clair;
      g.lineWidth = pass === 0 ? 3.2 : 1.9;
      g.globalAlpha = pass === 0 ? 0.55 : 0.8;
      g.beginPath();
      for (const [dx, hh] of lames) {
        const x0 = bx + dx * 0.55, tip = x0 + dx * 0.35 + sw * hh * 0.42;
        g.moveTo(x0, by); g.quadraticCurveTo(x0 + dx * 0.15 + sw * hh * 0.1, by - hh * 0.6, tip, by - hh);
      }
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  return c;
}

// ------------------------------------------------------------ dessin en direct

/** Ridules et reflets d'un morceau : x, y, phase, type (0 à 3 : ligne de la planche), rang 0 à 1 (densité). */
interface LotEau {
  /** terrain du morceau et d'une tuile de marge : (CHUNK + 2)^2, 1 = eau */
  eauGrille: Uint8Array;
  nEau: number;
  /** ondes : groupes de cinq (x, y, phase, type, rang) */
  ondes: number[];
  rive: Path2D | null;
  sig: number;
}
interface LotHerbe { n: number; xyvp: number[] }

export interface ContexteEau {
  biome: string;
  /** style Néon : ondes cyan et additives, reflets permanents */
  neon?: boolean;
  /** 0 (jour) à 1 (nuit) */
  nuit: number;
  /** 1 calme, jusqu'à 3 en tempête */
  vent: number;
  /** force de la crue 0 à 1 */
  crue: number;
  /** pixels par tuile */
  zoom: number;
  /** segments de tentacule par morceau (voir SegIndex) */
  segs: Map<number, SegBucket>;
  /** cerveau : centre et rayon, en tuiles */
  bx: number; by: number; br: number;
  /** couleurs de l'herbe du biome (clair, foncé) */
  herbe: [string, string];
  /** herbe couchée au passage des unités (voir herbeFoulee.ts) ; absent : les touffes restent debout */
  foulee?: ChampFoulee;
}

const cle = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);
/** plafond d'ondes dessinées par image */
export const ONDES_MAX = 90;
export const ONDES_MOYENNE = 40;

/**
 * Vie d'une onde : fraction u (0 à 1) du cycle et opacité (0 à 1, en cloche). Chaque onde naît, glisse, puis s'efface.
 * `vit` : cycles par seconde.
 */
export function cycleOnde(time: number, phase: number, vit: number): number {
  const u = (time * vit + phase) % 1;
  return u < 0 ? u + 1 : u;
}
export function opaciteOnde(u: number): number {
  const s = Math.sin(Math.PI * u);
  return s * s;
}

export class Eau {
  reglages: ReglagesEau = { niveau: 2, anim: true, herbe: true, jolie: true };
  private lots = new Map<number, LotEau>();
  private herbes = new Map<number, LotHerbe>();
  private planche: HTMLCanvasElement | null = null;
  private plancheNeon = false;
  private herbier: HTMLCanvasElement | null = null;
  private herbierCle = '';
  private biome = '';
  private seed = -1;
  private built = 0;
  /** morceaux d'eau, ondes et touffes dessinés à l'image précédente (mesures) */
  morceaux = 0;
  ondes = 0;
  touffes = 0;
  private lec: LectureHerbe = { pente: 0, plat: 0 };

  reset(): void { this.lots.clear(); this.herbes.clear(); this.planche = null; this.herbier = null; this.herbierCle = ''; this.biome = ''; }

  /** Lot d'un morceau : ondes fixes (selon le terrain) et tracé de l'écume, à jour pour le tapis et les tentacules sur l'eau ; null sans eau. */
  private lot(chunks: ChunkCache, state: GameState, cx: number, cy: number, segs: Map<number, SegBucket>, ecume: boolean): LotEau | null {
    const k = cle(cx, cy);
    let l = this.lots.get(k);
    const N = CHUNK + 2;
    const ox = cx * CHUNK, oy = cy * CHUNK;
    if (!l) {
      const grille = new Uint8Array(N * N);
      let nEau = 0;
      const own = chunks.chunk(state, cx, cy).terrain;
      for (let j = -1; j <= CHUNK; j++) for (let i = -1; i <= CHUNK; i++) {
        const dedans = i >= 0 && j >= 0 && i < CHUNK && j < CHUNK;
        const t = dedans ? own[j * CHUNK + i] : chunks.terrainAt(state, ox + i, oy + j);
        if (t === EAU) { grille[(j + 1) * N + i + 1] = 1; if (dedans) nEau++; }
      }
      const ondes: number[] = [];
      for (let ly = 0; ly < CHUNK && nEau > 0; ly++) for (let lx = 0; lx < CHUNK; lx++) {
        if (grille[(ly + 1) * N + lx + 1] !== 1) continue;
        const wx = ox + lx, wy = oy + ly, h = hash2(wx, wy, this.seed + 131);
        if (h > 0.5) continue;
        // pas contre la rive : l'écume y est
        const rive = grille[ly * N + lx + 1] !== 1 || grille[(ly + 2) * N + lx + 1] !== 1 || grille[(ly + 1) * N + lx] !== 1 || grille[(ly + 1) * N + lx + 2] !== 1;
        const type = h < 0.14 && !rive ? 3 : Math.floor(hash2(wx, wy, this.seed + 132) * 3);
        ondes.push(wx + 0.5 + (hash2(wx, wy, this.seed + 133) - 0.5) * 0.5, wy + 0.5 + (hash2(wx, wy, this.seed + 134) - 0.5) * 0.5, hash2(wx, wy, this.seed + 135), type, h * 2);
      }
      l = { eauGrille: grille, nEau, ondes, rive: null, sig: -1 };
      this.lots.set(k, l);
      if (this.lots.size > 150) { let n = 0; for (const kk of this.lots.keys()) { this.lots.delete(kk); if (++n > 50) break; } }
    }
    if (l.nEau === 0) return null;
    if (!ecume) return l;
    // écume : signature du tapis dessiné du morceau et des tentacules posés sur l'eau
    let sig = chunks.tapisDrawn(cx, cy);
    const b = segs.get(k);
    if (b && b.keys.length > 0) {
      for (let i = 0; i < b.keys.length; i++) {
        const lx = tkeyX(b.keys[i]) - ox, ly = tkeyY(b.keys[i]) - oy;
        if (lx >= 0 && ly >= 0 && lx < CHUNK && ly < CHUNK && l.eauGrille[(ly + 1) * N + lx + 1] === 1) sig = (Math.imul(sig ^ b.keys[i], 2654435761) + 1) >>> 0;
      }
    }
    if (sig !== l.sig && (l.sig < 0 ? this.built < 3 : this.built < 3)) {
      this.built++;
      const g = l.eauGrille;
      const eau = (x: number, y: number): boolean => {
        const lx = x - ox, ly = y - oy;
        if (lx >= -1 && ly >= -1 && lx <= CHUNK && ly <= CHUNK) return g[(ly + 1) * N + lx + 1] === 1;
        return false;
      };
      const tp = state.tapis, sg = state.segments;
      const libre = (x: number, y: number): boolean => eau(x, y) && !tp.has(tkey(x, y)) && !sg.has(tkey(x, y));
      const geo = construireEau(libre, eau, ox, oy, CHUNK, this.seed);
      const pr = new Path2D();
      const v = geo.rive;
      for (let i = 0; i < v.length; i += 6) { pr.moveTo(v[i], v[i + 1]); pr.quadraticCurveTo(v[i + 2], v[i + 3], v[i + 4], v[i + 5]); }
      l.rive = v.length ? pr : null;
      l.sig = sig;
    }
    return l;
  }

  private lotHerbe(chunks: ChunkCache, state: GameState, cx: number, cy: number): LotHerbe | null {
    const k = cle(cx, cy);
    let l = this.herbes.get(k);
    if (l) return l;
    if (this.built >= 3) return null;
    this.built++;
    const ch = chunks.chunk(state, cx, cy);
    const ox = cx * CHUNK, oy = cy * CHUNK;
    const type = (x: number, y: number): number => {
      const lx = x - ox, ly = y - oy;
      if (lx >= 0 && ly >= 0 && lx < CHUNK && ly < CHUNK) return ch.terrain[ly * CHUNK + lx];
      return chunks.terrainAt(state, x, y);
    };
    const nu = (x: number, y: number): boolean => ch.nodeKind[(y - oy) * CHUNK + (x - ox)] === 0;
    const xyvp = semerHerbe(type, nu, ox, oy, CHUNK, this.seed, 60);
    l = { n: xyvp.length / 4, xyvp };
    this.herbes.set(k, l);
    if (this.herbes.size > 150) { let n = 0; for (const kk of this.herbes.keys()) { this.herbes.delete(kk); if (++n > 50) break; } }
    return l;
  }

  draw(g: CanvasRenderingContext2D, chunks: ChunkCache, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, c: ContexteEau): void {
    const r = this.reglages;
    this.morceaux = 0; this.ondes = 0; this.touffes = 0;
    if (!r.anim || r.niveau === 0 || c.zoom < ZOOM_EAU) return;
    if (this.biome !== c.biome || this.seed !== state.seed) { this.reset(); this.biome = c.biome; this.seed = state.seed; }
    this.built = 0;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    const ecume = c.zoom >= ZOOM_ECUME && r.niveau === 2;
    const vis: LotEau[] = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const l = this.lot(chunks, state, cx, cy, c.segs, ecume);
      if (l) vis.push(l);
    }
    this.morceaux = vis.length;
    g.save();
    // banquise : les crevasses sont mortes, sans ondes ni écume
    if (vis.length > 0 && c.biome !== 'banquise') {
      const haute = r.niveau === 2;
      if (!this.planche || this.plancheNeon !== (c.neon === true)) { this.planche = fabriquerEau(c.biome, c.neon === true); this.plancheNeon = c.neon === true; }
      const at = this.planche;
      const crue = echelleCrue(c.crue);
      // Néon : l'eau scintille jour et nuit, en mode additif
      const reflet = c.neon ? Math.max(0.85, refletsCiel(c.nuit)) : haute ? refletsCiel(c.nuit) : 0;
      if (c.neon) g.globalCompositeOperation = 'lighter';
      // ondes : un lutin par onde, qui naît, glisse en changeant de forme et s'efface
      const dens = (haute ? 1 : 0.55) * Math.min(1, crue);
      const tapis = state.tapis, segs = state.segments;
      const al = haute ? 0.62 : 0.5;
      g.imageSmoothingEnabled = true;
      let left = haute ? ONDES_MAX : ONDES_MOYENNE;
      for (let n = 0; n < vis.length && left > 0; n++) {
        const o = vis[n].ondes;
        for (let i = 0; i < o.length && left > 0; i += 5) {
          const x = o[i], y = o[i + 1], type = o[i + 3];
          if (o[i + 4] > dens || x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;
          const key = tkey(Math.floor(x), Math.floor(y));
          if (tapis.has(key) || segs.has(key)) continue;
          if (type === 3) {
            if (reflet <= 0.02) continue;
            // reflet du ciel : s'allume et s'éteint sur place
            const u = cycleOnde(time, o[i + 2], 0.16);
            left--;
            g.globalAlpha = opaciteOnde(u) * 0.8 * reflet * Math.min(1.4, crue);
            g.drawImage(at, (Math.floor(u * 9) % RF) * RW, 3 * RH, RW, RH, x - 0.45, y - 0.12, 0.9, 0.225);
          } else {
            const u = cycleOnde(time, o[i + 2], 0.13 + 0.05 * o[i + 2]);
            left--;
            g.globalAlpha = opaciteOnde(u) * al * Math.min(1.5, crue);
            const w = type === 1 ? 1.1 : 0.8;
            g.drawImage(at, (Math.floor(u * 7) % RF) * RW, type * RH, RW, RH, x - w / 2 + (u - 0.5) * 0.5, y - w * 0.125, w, w * 0.25);
          }
        }
      }
      this.ondes = (haute ? ONDES_MAX : ONDES_MOYENNE) - left;
      if (c.neon) g.globalCompositeOperation = 'source-over';
      if (ecume && haute) {
        // écume : un souffle qui bat contre la rive, et un pointillé qui court le long
        const foam = biomeStyle(c.biome).foam;
        g.lineCap = 'round';
        g.strokeStyle = `rgb(${foam[0]},${foam[1]},${foam[2]})`;
        const pouls = 0.5 + 0.5 * Math.sin(time * 1.1);
        g.lineWidth = (0.07 + 0.06 * pouls) * crue; g.globalAlpha = (0.1 + 0.1 * pouls) * crue;
        for (let k = 0; k < vis.length; k++) { const e = vis[k].rive; if (e !== null) g.stroke(e); }
        {
          g.setLineDash([0.5, 0.3, 0.2, 0.4]); g.lineDashOffset = -time * 0.18;
          g.lineWidth = 0.04; g.globalAlpha = 0.38;
          for (let k = 0; k < vis.length; k++) { const e = vis[k].rive; if (e !== null) g.stroke(e); }
          g.setLineDash([]);
        }
      }
    }
    if (r.herbe && c.zoom >= ZOOM_HERBE) this.dessinerHerbe(g, chunks, state, x0, y0, x1, y1, time, c, cx0, cy0, cx1, cy1);
    g.restore();
  }

  private dessinerHerbe(g: CanvasRenderingContext2D, chunks: ChunkCache, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, c: ContexteEau, cx0: number, cy0: number, cx1: number, cy1: number): void {
    if (c.biome === 'massif' || c.biome === 'cendres' || c.biome === 'banquise') return;
    const ck = c.herbe[0] + c.herbe[1];
    if (!this.herbier || this.herbierCle !== ck) { this.herbier = fabriquerHerbier(c.herbe[0], c.herbe[1]); this.herbierCle = ck; }
    const at = this.herbier;
    const tapis = state.tapis, organAt = state.organAt, segs = state.segments;
    const br2 = (c.br + 1.4) * (c.br + 1.4);
    let left = HERBE_MAX;
    const foulee = c.foulee !== undefined && c.foulee.actif ? c.foulee : null, lec = this.lec;
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = true;
    for (let cy = cy0; cy <= cy1 && left > 0; cy++) for (let cx = cx0; cx <= cx1 && left > 0; cx++) {
      const lot = this.lotHerbe(chunks, state, cx, cy);
      if (!lot) continue;
      const a = lot.xyvp;
      for (let i = 0; i < a.length && left > 0; i += 4) {
        const x = a[i], y = a[i + 1];
        if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 2) continue;
        const dx = x - c.bx, dy = y - 0.4 - c.by;
        if (dx * dx + dy * dy < br2) continue;
        const tx = Math.floor(x), ty = Math.floor(y - 0.001);
        const k = tkey(tx, ty), ku = tkey(tx, ty - 1);
        if (tapis.has(k) || tapis.has(ku) || segs.has(k) || segs.has(ku) || organAt.has(k) || organAt.has(ku)) continue;
        left--;
        let f = cranHerbe(time, tx, ty, a[i + 3], c.vent), h = 0.7;
        // couchée par le passage d'une unité : penchée du côté opposé (cran extrême) et raccourcie, puis elle se redresse
        if (foulee !== null && foulee.lire(x, y - 0.25, time, lec)) {
          f = cranCouche(f, lec.pente);
          h = 0.7 * (1 - lec.plat * (0.75 + 0.25 * a[i + 3]));
        }
        g.drawImage(at, f * CELL, a[i + 2] * CELL, CELL, CELL, x - 0.35, y + 0.04 - h, 0.7, h);
      }
    }
    this.touffes = HERBE_MAX - left;
  }
}
