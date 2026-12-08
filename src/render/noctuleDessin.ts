/**
 * Noctule (voir sim/noctule.ts) : une chauve-souris organique vue de dessus. Éveillée : un corps de fourrure sombre, une tête à grandes
 * oreilles pointues et des yeux qui luisent la nuit, deux ailes de membrane tendues sur quatre doigts, au bord festonné, qui battent
 * très vite. Endormie (le jour, sous son perchoir) : suspendue la tête en bas, ailes repliées autour du corps comme un cocon, griffes
 * accrochées à la branche, yeux clos, une respiration à peine visible.
 *
 * Styles (style.ts) : Classique (membrane sombre translucide), Néon (membrane violette, contours lumineux et halo additif), Encre
 * (aplats opaques, contours épais, sans halo). Qualité : sans `detail` (qualité Basse), plus de festons, de doigts ni de halo.
 * Effets réduits (t = 0) : ailes ouvertes et respiration figées, yeux sans scintillement.
 * Pas de dégradé : formes pleines et traits, pour rester léger à tracer (et rejouable sans canvas dans les tests).
 */
import { styleCourant } from './style';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const ENCRE = '#170a18';

/** Rayon (tuiles) de la silhouette éveillée, ailes comprises, pour les barres de vie et l'anneau de repli. */
export const RAYON_NOCTULE = 0.38;
/** Grossissement de la silhouette par rapport à ses cotes de dessin (elle reste lisible à l'échelle d'une partie). */
const ECHELLE = 1.3;
/** Battement des ailes (radians par seconde) : très rapide, une noctule fine. */
export const BATTEMENT_NOCTULE = 38;

/**
 * Ce que la silhouette lit de la noctule. `dort` : suspendue sous le perchoir ; `nuit` : force de la nuit (0 à 1), les yeux ne luisent
 * qu'au-dessus de 0,35 ; `ebloui` : un projecteur vient de la frapper (yeux blancs, battements affolés) ; `detail` : faux en qualité Basse ;
 * `seed` : numéro de la bibitte (phase de respiration et de battement).
 */
export interface EtatNoctule { dort?: boolean; nuit?: number; ebloui?: boolean; detail?: boolean; seed?: number }

/** Les yeux luisent : vrai la nuit tombée. */
export function yeuxLuisent(nuit: number | undefined): boolean { return (nuit ?? 0) > 0.35; }

/** Dessine la noctule centrée en (x, y), `u` pixels par tuile, cap `ang` ; `t` secondes (0 : image fixe). */
export function drawNoctule(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, etat?: EtatNoctule): void {
  u *= ECHELLE;
  if (etat?.dort === true) { dessinerDormeuse(g, x, y, u, t, col, etat); return; }
  const st = styleCourant();
  const neon = st === 'neon', encre = st === 'encre';
  const detail = etat?.detail !== false;
  const seed = etat?.seed ?? 0;
  const eblou = etat?.ebloui === true;
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  const fige = t === 0;
  // battement : f dans [-1, 1], 1 = ailes largement ouvertes ; envergure projetée de 0,55 à 1
  const f = fige ? 1 : Math.sin(t * BATTEMENT_NOCTULE * (eblou ? 1.5 : 1) + seed * 1.7);
  const k = 0.775 + 0.225 * f;
  const lueur = neon ? tc('#c89bff') : tc('#ffb0d8');
  const bord = encre ? ENCRE : neon ? tc('#e0c4ff') : ENCRE;
  const membrane = neon ? 'rgba(48,16,92,0.62)' : encre ? col : 'rgba(' + hexRgb(col) + ',0.86)';
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';

  // ombre au sol, petite et très décalée : elle vole
  g.fillStyle = 'rgba(8,4,12,0.26)';
  g.beginPath(); g.ellipse(x + 0.16 * u, y + 0.3 * u, 0.2 * u * (0.7 + 0.3 * k), 0.05 * u, 0, 0, TAU); g.fill();

  // halo derrière les ailes : Néon en permanence, tous les styles la nuit (une lueur rose très légère, pour la détacher de la colonie)
  const nuitForte = yeuxLuisent(etat?.nuit);
  if (detail && !encre && (neon || nuitForte)) {
    g.globalCompositeOperation = 'lighter'; g.fillStyle = lueur;
    g.globalAlpha = neon ? 0.1 : 0.07; g.beginPath(); g.arc(x, y, 0.36 * u, 0, TAU); g.fill();
    if (nuitForte) { g.globalAlpha = neon ? 0.06 : 0.1; g.beginPath(); g.arc(x, y, 0.2 * u, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  // liseré clair sous le trait sombre : il ne reste visible que dehors, un contour net sur la colonie sombre
  const lisere = encre ? 'rgba(255,214,232,0.8)' : neon ? 'rgba(236,214,255,0.75)' : 'rgba(255,200,226,0.62)';
  const epLisere = (detail ? 0.085 : 0.07) * u;

  // ailes : bras (épaule, poignet) puis trois doigts qui s'écartent en éventail, membrane festonnée entre les pointes
  for (const side of [-1, 1] as const) {
    const S = P(0.06, side * 0.05), W = P(0.1, side * 0.25 * k);
    const F1 = P(-0.04, side * 0.45 * k), F2 = P(-0.17, side * 0.36 * k), F3 = P(-0.27, side * 0.21 * k), T = P(-0.2, side * 0.05);
    // festons : le bord de fuite se creuse entre deux doigts, tiré vers le poignet
    const creux = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2 + (W[0] - (a[0] + b[0]) / 2) * 0.28, (a[1] + b[1]) / 2 + (W[1] - (a[1] + b[1]) / 2) * 0.28];
    g.beginPath();
    g.moveTo(S[0], S[1]); g.lineTo(W[0], W[1]); g.lineTo(F1[0], F1[1]);
    if (detail) {
      const m1 = creux(F1, F2), m2 = creux(F2, F3), m3 = creux(F3, T);
      g.quadraticCurveTo(m1[0], m1[1], F2[0], F2[1]);
      g.quadraticCurveTo(m2[0], m2[1], F3[0], F3[1]);
      g.quadraticCurveTo(m3[0], m3[1], T[0], T[1]);
    } else { g.lineTo(F2[0], F2[1]); g.lineTo(F3[0], F3[1]); g.lineTo(T[0], T[1]); }
    g.closePath();
    g.strokeStyle = lisere; g.lineWidth = epLisere; g.stroke();
    g.fillStyle = membrane; g.fill();
    g.strokeStyle = bord; g.lineWidth = (encre ? 0.045 : 0.03) * u; g.stroke();
    if (detail) {
      // doigts et bras : os fins par-dessus la membrane
      g.beginPath();
      g.moveTo(W[0], W[1]); g.lineTo(F1[0], F1[1]);
      g.moveTo(W[0], W[1]); g.lineTo(F2[0], F2[1]);
      g.moveTo(W[0], W[1]); g.lineTo(F3[0], F3[1]);
      g.strokeStyle = neon ? lueur : encre ? ENCRE : 'rgba(23,10,24,0.75)'; g.lineWidth = 0.014 * u; g.stroke();
      g.beginPath(); g.moveTo(S[0], S[1]); g.lineTo(W[0], W[1]);
      g.strokeStyle = bord; g.lineWidth = 0.03 * u; g.stroke();
    }
  }

  // corps : fourrure sombre ; petit museau et deux grandes oreilles pointues
  const B = P(-0.02, 0);
  g.fillStyle = col; g.strokeStyle = bord; g.lineWidth = (encre ? 0.045 : 0.03) * u;
  g.beginPath(); g.ellipse(B[0], B[1], 0.115 * u, 0.065 * u, ang, 0, TAU);
  g.save(); g.strokeStyle = lisere; g.lineWidth = epLisere; g.stroke(); g.restore();
  g.fill(); g.stroke();
  g.fillStyle = 'rgba(12,4,18,0.35)';
  g.beginPath(); g.ellipse(B[0] - c * 0.03 * u, B[1] - s * 0.03 * u, 0.06 * u, 0.04 * u, ang, 0, TAU); g.fill();
  for (const side of [-1, 1] as const) {
    const a = P(0.12, side * 0.025), b = P(0.19, side * 0.1), d = P(0.2, side * 0.015);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.closePath();
    g.save(); g.strokeStyle = lisere; g.lineWidth = epLisere; g.stroke(); g.restore();
    g.fillStyle = col; g.fill(); g.stroke();
    if (detail && !encre) {
      const ia = P(0.14, side * 0.03), ib = P(0.18, side * 0.08), id = P(0.19, side * 0.02);
      g.beginPath(); g.moveTo(ia[0], ia[1]); g.lineTo(ib[0], ib[1]); g.lineTo(id[0], id[1]); g.closePath();
      g.fillStyle = 'rgba(255,170,210,0.45)'; g.fill();
    }
  }
  const H = P(0.14, 0);
  g.beginPath(); g.arc(H[0], H[1], 0.056 * u, 0, TAU);
  g.save(); g.strokeStyle = lisere; g.lineWidth = epLisere; g.stroke(); g.restore();
  g.fillStyle = col; g.fill(); g.stroke();
  const N = P(0.2, 0);
  g.fillStyle = bord; g.beginPath(); g.arc(N[0], N[1], 0.014 * u, 0, TAU); g.fill();

  // yeux : deux points, qui luisent la nuit (halo net, blanc quand elle est éblouie)
  const luit = yeuxLuisent(etat?.nuit);
  const oeil = eblou ? '#ffffff' : luit ? '#ff5a78' : '#ffd0e0';
  for (const side of [-1, 1] as const) {
    const E = P(0.165, side * 0.028);
    if (luit && detail) {
      g.globalCompositeOperation = encre ? 'source-over' : 'lighter';
      const force = Math.min(1, (etat?.nuit ?? 0) - 0.2) * (eblou ? 1.6 : 1);
      g.fillStyle = oeil;
      g.globalAlpha = 0.22 * force; g.beginPath(); g.arc(E[0], E[1], 0.085 * u, 0, TAU); g.fill();
      g.globalAlpha = 0.45 * force; g.beginPath(); g.arc(E[0], E[1], 0.05 * u, 0, TAU); g.fill();
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    g.fillStyle = oeil; g.beginPath(); g.arc(E[0], E[1], luit ? 0.028 * u : 0.02 * u, 0, TAU); g.fill();
    if (luit) { g.fillStyle = '#fff4f6'; g.beginPath(); g.arc(E[0], E[1], 0.012 * u, 0, TAU); g.fill(); }
  }
  g.restore();
}

/** Noctule endormie : suspendue la tête en bas, ailes repliées en cocon, griffes à la branche (au-dessus du centre), yeux clos. */
function dessinerDormeuse(g: Ctx, x: number, y: number, u: number, t: number, col: string, etat: EtatNoctule): void {
  u *= 1.15;
  const st = styleCourant();
  const neon = st === 'neon', encre = st === 'encre';
  const detail = etat.detail !== false;
  const seed = etat.seed ?? 0;
  const br = t === 0 ? 1 : 1 + 0.035 * Math.sin(t * 1.8 + seed * 2.3);
  const bord = encre ? ENCRE : neon ? tc('#e0c4ff') : ENCRE;
  const cape = neon ? 'rgba(48,16,92,0.9)' : encre ? col : 'rgba(' + hexRgb(col) + ',0.95)';
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  // griffes : deux petits crochets qui montent à la branche
  g.strokeStyle = bord; g.lineWidth = 0.022 * u;
  for (const side of [-1, 1] as const) {
    g.beginPath(); g.moveTo(x + side * 0.028 * u, y - 0.09 * u); g.lineTo(x + side * 0.032 * u, y - 0.16 * u);
    g.quadraticCurveTo(x + side * 0.05 * u, y - 0.19 * u, x + side * 0.065 * u, y - 0.165 * u); g.stroke();
  }
  // corps : fuseau de fourrure
  g.fillStyle = col; g.lineWidth = (encre ? 0.04 : 0.028) * u;
  g.beginPath(); g.ellipse(x, y, 0.062 * br * u, 0.1 * br * u, 0, 0, TAU); g.fill(); g.stroke();
  // ailes repliées : deux capes qui se croisent sur le ventre
  for (const side of [-1, 1] as const) {
    g.fillStyle = cape;
    g.beginPath(); g.ellipse(x + side * 0.032 * u, y + 0.012 * u, 0.045 * br * u, 0.105 * br * u, side * 0.14, 0, TAU); g.fill(); g.stroke();
  }
  if (detail) {
    g.strokeStyle = neon ? tc('#c89bff') : encre ? ENCRE : 'rgba(23,10,24,0.6)'; g.lineWidth = 0.012 * u;
    g.beginPath(); g.moveTo(x - 0.012 * u, y - 0.07 * u); g.quadraticCurveTo(x + 0.02 * u, y, x - 0.012 * u, y + 0.08 * u); g.stroke();
    g.beginPath(); g.moveTo(x + 0.02 * u, y - 0.06 * u); g.quadraticCurveTo(x - 0.012 * u, y + 0.01 * u, x + 0.025 * u, y + 0.07 * u); g.stroke();
  }
  // tête en bas : oreilles pointées vers le sol, yeux clos
  const hy = y + 0.135 * br * u;
  g.fillStyle = col; g.strokeStyle = bord; g.lineWidth = (encre ? 0.04 : 0.028) * u;
  for (const side of [-1, 1] as const) {
    g.beginPath(); g.moveTo(x + side * 0.015 * u, hy + 0.03 * u); g.lineTo(x + side * 0.07 * u, hy + 0.085 * u); g.lineTo(x + side * 0.03 * u, hy + 0.1 * u); g.lineTo(x + side * 0.0 * u, hy + 0.06 * u); g.closePath(); g.fill(); g.stroke();
  }
  g.beginPath(); g.arc(x, hy, 0.045 * u, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = bord; g.lineWidth = 0.014 * u;
  g.beginPath();
  for (const side of [-1, 1] as const) { g.moveTo(x + side * 0.013 * u, hy + 0.004 * u); g.lineTo(x + side * 0.03 * u, hy + 0.012 * u); }
  g.stroke();
  g.restore();
}

/** « r,g,b » d'une couleur #rrggbb ou rgb() (repli : un violet de nuit si la couleur n'est pas en hexadécimal). */
function hexRgb(hex: string): string {
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(hex);
  if (rgb !== null) return rgb[1] + ',' + rgb[2] + ',' + rgb[3];
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (m === null) return '90,70,140';
  const n = parseInt(m[1], 16);
  return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
}
