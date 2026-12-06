/**
 * Dessin du Serpent céleste : une tête et jusqu'à 13 anneaux écailleux irisés, de longues nageoires membraneuses qui ondulent
 * le long du corps, une ombre étirée au sol, une traînée quand il plonge.
 *
 * Les anneaux, les nageoires et la tête sont pré-rendus en lutins (une image par taille et par couleur, taille arrondie à une
 * puissance de deux) : une image ne fait que poser ces lutins, sans rien allouer. Sans canvas (tests), le même dessin vectoriel
 * se fait directement. Toutes les teintes partent de la couleur reçue (déjà teintée par la colonie ou le mode de couleurs) :
 * l'irisation n'est qu'un jeu de clartés et de reflets teintés par `teinter`.
 */
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUTLINE = '#170a18';

/** Ce que la silhouette lit du serpent : positions des anneaux (tuiles, de la tête vers la queue), nombre visible, altitude, plongeon, résolution. */
export interface EtatSerpent {
  /** x, y à plat des anneaux derrière la tête (coordonnées du monde) */
  ring: number[];
  /** nombre d'anneaux visibles (le corps raccourcit avec la vie) */
  n: number;
  /** 1 en croisière, proche de 0 en plein plongeon */
  alt: number;
  /** plongeon en cours : traînée */
  dive: boolean;
  /** pixels par tuile à l'écran (choisit la taille des lutins) ; 0 : 64 px par défaut */
  px: number;
  /** décalage d'interpolation de la tête, appliqué à tout le corps */
  dx: number;
  dy: number;
  /** Effets réduits : pas de traînée de vent */
  calm: boolean;
}

/** Diamètre de l'anneau le plus large, en tuiles. */
export const SERPENT_D = 2.7;
/** Nombre d'anneaux de l'icône du Codex. */
const ICONE_N = 10;
const iconeRing = new Float64Array(2 * ICONE_N);

function ton(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Dégradé linéaire vertical entre y0 et y1 ; une couleur unie (la médiane) si le contexte ne sait pas en faire. */
function degrade(g: Ctx, y0: number, y1: number, cx: number, stops: [number, string][]): CanvasGradient | string {
  const gr = typeof g.createLinearGradient === 'function' ? g.createLinearGradient(cx, y0, cx, y1) : undefined;
  if (!gr || typeof gr.addColorStop !== 'function') return stops[Math.floor(stops.length / 2)][1];
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

// ------------------------------------------------------------------ pièces (tracées au centre (cx, cy), d = diamètre)
/** Un anneau, de face vers l'est : disque aux flancs sombres et au dos irisé, trois chevrons d'écailles, arête dorsale. */
function pieceCorps(g: Ctx, cx: number, cy: number, d: number, col: string): void {
  const r = d / 2;
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = OUTLINE;
  g.beginPath(); g.ellipse(cx, cy, r, r * 0.97, 0, 0, TAU); g.fill();
  const gr = degrade(g, cy - r, cy + r, cx, [[0, ton(col, -0.4)], [0.22, ton(col, -0.05)], [0.42, tc('#52e6ff')], [0.58, ton(col, 0.32)], [0.78, tc('#ff8fe0')], [1, ton(col, -0.4)]]);
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(cx, cy, r * 0.9, r * 0.86, 0, 0, TAU); g.fill();
  // reflet doré qui glisse sur le dos
  g.globalAlpha = 0.35; g.fillStyle = tc('#ffe9a0');
  g.beginPath(); g.ellipse(cx - r * 0.12, cy - r * 0.22, r * 0.5, r * 0.18, -0.2, 0, TAU); g.fill();
  g.globalAlpha = 1;
  // chevrons d'écailles
  g.strokeStyle = ton(col, -0.5); g.lineWidth = Math.max(0.6, d * 0.035);
  g.beginPath();
  for (const f of [-0.45, 0.05, 0.5]) { g.moveTo(cx + r * f, cy - r * 0.62); g.quadraticCurveTo(cx + r * (f + 0.4), cy, cx + r * f, cy + r * 0.62); }
  g.stroke();
  // arête dorsale
  g.strokeStyle = ton(col, -0.55); g.lineWidth = Math.max(0.8, d * 0.06);
  g.beginPath(); g.moveTo(cx - r * 0.78, cy); g.lineTo(cx + r * 0.78, cy); g.stroke();
}

/** Nageoire du flanc droit : la base est au centre du lutin (cx, cy), la membrane part vers +x ; trois nervures, bord festonné. */
function pieceNageoire(g: Ctx, cx: number, cy: number, d: number, col: string): void {
  const L = d * 1.0, W = d * 0.6;
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = ton(col, 0.45); g.globalAlpha = 0.62;
  g.beginPath();
  g.moveTo(cx, cy - W * 0.08);
  g.quadraticCurveTo(cx + L * 0.5, cy - W * 0.75, cx + L, cy - W * 0.2);
  g.quadraticCurveTo(cx + L * 0.82, cy + W * 0.02, cx + L * 0.92, cy + W * 0.3);
  g.quadraticCurveTo(cx + L * 0.6, cy + W * 0.14, cx + L * 0.55, cy + W * 0.55);
  g.quadraticCurveTo(cx + L * 0.3, cy + W * 0.28, cx, cy + W * 0.2);
  g.closePath(); g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = ton(col, -0.35); g.lineWidth = Math.max(0.6, d * 0.03);
  g.stroke();
  g.beginPath();
  g.moveTo(cx, cy); g.lineTo(cx + L * 0.98, cy - W * 0.2);
  g.moveTo(cx, cy + W * 0.04); g.lineTo(cx + L * 0.9, cy + W * 0.3);
  g.moveTo(cx, cy + W * 0.1); g.lineTo(cx + L * 0.55, cy + W * 0.55);
  g.stroke();
  // reflet irisé sur la membrane
  g.globalAlpha = 0.28; g.fillStyle = tc('#7af0ff');
  g.beginPath(); g.ellipse(cx + L * 0.5, cy - W * 0.1, L * 0.3, W * 0.12, -0.2, 0, TAU); g.fill();
  g.globalAlpha = 1;
}

/** La tête, de face vers l'est : crâne en museau, deux cornes balayées vers l'arrière, crête, yeux lumineux, narines. d = diamètre du plus gros anneau. */
function pieceTete(g: Ctx, cx: number, cy: number, d: number, col: string): void {
  const k = d * 0.62;
  const P = (fx: number, fy: number): [number, number] => [cx + fx * k, cy + fy * k];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // cornes
  g.fillStyle = ton(col, 0.55); g.strokeStyle = OUTLINE; g.lineWidth = Math.max(0.8, d * 0.045);
  for (const s of [-1, 1]) {
    g.beginPath();
    const a = P(0.25, s * 0.5), b = P(-0.55, s * 1.05), c = P(-1.0, s * 0.92), e = P(-0.4, s * 0.62);
    g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], c[0], c[1]); g.quadraticCurveTo(e[0], e[1], a[0], a[1]);
    g.closePath(); g.fill(); g.stroke();
  }
  // crâne
  const gr = degrade(g, cy - k * 0.8, cy + k * 0.8, cx, [[0, ton(col, -0.35)], [0.35, tc('#52e6ff')], [0.55, ton(col, 0.3)], [0.8, tc('#ff8fe0')], [1, ton(col, -0.35)]]);
  g.fillStyle = gr;
  g.beginPath();
  const p0 = P(1.35, 0), p1 = P(0.6, -0.62), p2 = P(-0.5, -0.78), p3 = P(-0.9, 0), p4 = P(-0.5, 0.78), p5 = P(0.6, 0.62);
  g.moveTo(p0[0], p0[1]);
  g.quadraticCurveTo(P(1.05, -0.5)[0], P(1.05, -0.5)[1], p1[0], p1[1]);
  g.quadraticCurveTo(P(0.1, -0.85)[0], P(0.1, -0.85)[1], p2[0], p2[1]);
  g.quadraticCurveTo(p3[0], p3[1], p4[0], p4[1]);
  g.quadraticCurveTo(P(0.1, 0.85)[0], P(0.1, 0.85)[1], p5[0], p5[1]);
  g.quadraticCurveTo(P(1.05, 0.5)[0], P(1.05, 0.5)[1], p0[0], p0[1]);
  g.closePath(); g.fill(); g.stroke();
  // crête médiane
  g.strokeStyle = ton(col, -0.55); g.lineWidth = Math.max(0.8, d * 0.06);
  g.beginPath(); const c0 = P(1.0, 0), c1 = P(-0.7, 0); g.moveTo(c0[0], c0[1]); g.lineTo(c1[0], c1[1]); g.stroke();
  // narines
  g.fillStyle = OUTLINE;
  for (const s of [-1, 1]) { const n = P(1.15, s * 0.14); g.beginPath(); g.arc(n[0], n[1], k * 0.045, 0, TAU); g.fill(); }
  // yeux : fente lumineuse
  for (const s of [-1, 1]) {
    const e = P(0.45, s * 0.42);
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(e[0], e[1], k * 0.2, k * 0.12, s * 0.5, 0, TAU); g.fill();
    g.fillStyle = tc('#fff0a0'); g.beginPath(); g.ellipse(e[0] + k * 0.02, e[1], k * 0.13, k * 0.06, s * 0.5, 0, TAU); g.fill();
    g.fillStyle = '#d6203a'; g.beginPath(); g.arc(e[0] + k * 0.05, e[1], k * 0.035, 0, TAU); g.fill();
  }
}

// ------------------------------------------------------------------ lutins
interface Lutin { corps: HTMLCanvasElement; nageoire: HTMLCanvasElement; tete: HTMLCanvasElement; s: number }
const lutins = new Map<string, Lutin>();

function toile(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Les trois lutins de cette taille (puissance de deux, 16 à 128 px pour un anneau) et cette couleur ; null sans canvas. */
function lutinsPour(col: string, px: number): Lutin | null {
  const want = Math.max(16, Math.min(128, (px > 0 ? px : 34) * SERPENT_D));
  const s = Math.pow(2, Math.ceil(Math.log2(want)));
  const key = col + '|' + s;
  let l = lutins.get(key);
  if (l !== undefined) return l;
  const corps = toile(s, s), nag = toile(s * 2, s * 2), tete = toile(s * 2, s * 2);
  const gc = corps?.getContext('2d'), gn = nag?.getContext('2d'), gt = tete?.getContext('2d');
  if (!corps || !nag || !tete || !gc || !gn || !gt) return null;
  pieceCorps(gc, s / 2, s / 2, s * 0.98, col);
  pieceNageoire(gn, s * 0.1, s, s * 0.96, col);
  pieceTete(gt, s, s, s * 1.0, col);
  if (lutins.size >= 24) lutins.clear();
  l = { corps, nageoire: nag, tete, s };
  lutins.set(key, l);
  return l;
}

/** Vide les lutins (changement de teinte ou de mode : les couleurs passent par `teinter`). */
export function purgerLutinsSerpent(): void { lutins.clear(); }

/** Taille (diamètre en tuiles) de l'anneau i (1 : près de la tête) sur n visibles : il s'affine vers la queue. */
export function tailleAnneau(i: number, n: number): number {
  const f = n <= 1 ? 0 : (i - 1) / (n - 1);
  return SERPENT_D * (1 - 0.55 * Math.pow(f, 0.85));
}

// ------------------------------------------------------------------ dessin
/**
 * Le serpent tout entier. (x, y) : la tête, `ang` : son cap, `t` : horloge des nageoires (0 : figées). Avec `e`, le corps suit les
 * positions des anneaux (coordonnées du monde, u vaut 1) ; sans lui (icône du Codex), un corps ondulé est tendu derrière la tête.
 */
export function drawSerpent(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, e?: EtatSerpent): void {
  let ring: ArrayLike<number>, n: number, alt = 1, dive = false, px = 0, dx = 0, dy = 0, calm = false;
  if (e !== undefined) { ring = e.ring; n = Math.min(e.n, ring.length >> 1); alt = e.alt; dive = e.dive; px = e.px; dx = e.dx; dy = e.dy; calm = e.calm; }
  else {
    // icône : un corps en S derrière la tête
    n = ICONE_N;
    x += Math.cos(ang) * 5 * u; y += Math.sin(ang) * 5 * u; // centré : la tête avance, le corps suit
    let hx = x, hy = y;
    for (let i = 0; i < n; i++) {
      const a = ang + Math.PI + Math.sin(i * 0.7) * 0.5;
      hx += Math.cos(a) * 1.05 * u; hy += Math.sin(a) * 1.05 * u;
      iconeRing[2 * i] = hx; iconeRing[2 * i + 1] = hy;
    }
    ring = iconeRing;
  }
  const k = e !== undefined ? 1 : u;
  const L = lutinsPour(col, px);
  // ombre longue au sol : une bande décalée qui suit le corps (d'autant plus loin qu'il vole haut)
  const ox = 0.3 + 0.9 * alt, oy = 0.5 + 1.7 * alt;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = `rgba(8,4,10,${(0.42 - 0.16 * alt).toFixed(3)})`;
  g.lineWidth = SERPENT_D * 0.62 * k;
  g.beginPath(); g.moveTo(x + ox * k, y + oy * k);
  for (let i = 0; i < n; i++) g.lineTo(ring[2 * i] + dx + ox * k, ring[2 * i + 1] + dy + oy * k);
  g.stroke();
  // traînée de plongeon : un long ruban pâle le long du corps et quelques traits de vent
  if (dive) {
    g.strokeStyle = 'rgba(190,225,255,0.2)'; g.lineWidth = SERPENT_D * 1.35 * k;
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < n; i++) g.lineTo(ring[2 * i] + dx, ring[2 * i + 1] + dy);
    g.stroke();
    if (!calm) {
      g.strokeStyle = 'rgba(235,245,255,0.5)'; g.lineWidth = 0.07 * k;
      const c = Math.cos(ang), s = Math.sin(ang);
      g.beginPath();
      for (let j = -2; j <= 2; j++) {
        const lx = -c * 1.2 - s * j * 0.8, ly = -s * 1.2 + c * j * 0.8;
        g.moveTo(x + lx * k, y + ly * k); g.lineTo(x + (lx - c * (2.5 + (j & 1))) * k, y + (ly - s * (2.5 + (j & 1))) * k);
      }
      g.stroke();
    }
  }
  g.restore();
  // le corps, de la queue vers la tête : les anneaux, puis par-dessus les nageoires qui ondulent le long des flancs
  const bump = 1 + (1 - alt) * 0.1; // plus près du sol, il paraît plus gros
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n; i >= 1; i--) {
      if (pass === 1 && !(i % 2 === 1 || i === n)) continue;
      const rx = ring[2 * (i - 1)] + dx, ry = ring[2 * (i - 1) + 1] + dy;
      const px0 = i === 1 ? x : ring[2 * (i - 2)] + dx, py0 = i === 1 ? y : ring[2 * (i - 2) + 1] + dy;
      const nx = i === n ? rx : ring[2 * i] + dx, ny = i === n ? ry : ring[2 * i + 1] + dy;
      const a = Math.atan2(py0 - ny, px0 - nx);
      const d = tailleAnneau(i, n) * k * bump;
      if (pass === 1) {
        const wave = t === 0 ? 0 : Math.sin(t * 2.4 - i * 0.6);
        for (const s of [-1, 1]) {
          g.save(); g.translate(rx, ry); g.rotate(a + s * (2.0 + wave * 0.3)); g.scale(1, s);
          if (L !== null) g.drawImage(L.nageoire, -0.1 * d, -d, d * 2, d * 2); else pieceNageoire(g, 0, 0, d, col);
          g.restore();
        }
      } else {
        g.save(); g.translate(rx, ry); g.rotate(a);
        if (L !== null) g.drawImage(L.corps, -d / 2, -d / 2, d, d); else pieceCorps(g, 0, 0, d * 0.98, col);
        g.restore();
      }
    }
  }
  // halo et tête
  const halo = (t === 0 ? 0.5 : 0.5 + Math.sin(t * 2) * 0.5);
  for (let i = 0; i < 3; i++) {
    g.fillStyle = `rgba(150,200,255,${(0.06 + halo * 0.03).toFixed(3)})`;
    g.beginPath(); g.arc(x, y, SERPENT_D * k * (1.6 + halo * 0.1 - i * 0.4), 0, TAU); g.fill();
  }
  const dd = SERPENT_D * k * bump;
  g.save(); g.translate(x, y); g.rotate(ang);
  if (L !== null) g.drawImage(L.tete, -dd, -dd, dd * 2, dd * 2);
  else pieceTete(g, 0, 0, dd, col);
  g.restore();
}

/** Vue éloignée : rayon de l'anneau i (0 : juste derrière la tête) sur n, en part du rayon de la tête ; le corps s'amenuise vers la queue. */
export function rayonAnneauLointain(i: number, n: number): number {
  if (!(n > 0)) return 0.5;
  const k = Math.max(0, Math.min(1, i / n));
  return 0.82 - 0.46 * k;
}
