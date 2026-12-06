/**
 * Méduse céleste (voir sim/meduseCeleste.ts) vue de dessus : une ombrelle translucide qui pulse, au bord festonné, parcourue de
 * canaux rayonnants avec un trèfle de gonades qui luit ; autour, des filaments qui ondulent et traînent, quatre bras buccaux
 * frisés au centre, et une lueur bioluminescente. Quand elle soigne, un anneau clair s'élargit autour d'elle ; quand ses
 * filaments frôlent des humains, ils s'illuminent d'un blanc nacré.
 *
 * Styles (style.ts) : Classique (ombrelle translucide, lueur douce), Néon (contours cyan et rose, lueur additive plus forte),
 * Encre (aplats presque opaques, contours épais, sans lueur). Les couleurs de colonie et les modes de couleurs passent par
 * `teinter` et la couleur reçue (déjà passée par couleurAmi).
 * Effets réduits (t = 0) : ombrelle, filaments et lueur figés, aucun anneau. Pas de dégradé : disques emboîtés et
 * traits, pour rester léger à tracer (et pour que le dessin se rejoue sans canvas dans les tests).
 */
import { MEDUSE_CEL } from '../content/content';
import { styleCourant } from './style';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const ENCRE = '#170a18';
const FILS = 12;
const BRAS = 4;

/** Ce que la silhouette lit de la méduse : phase du soin (0 : impulsion à l'instant, 1 : rien de récent), filaments en train de frôler. */
export interface EtatCeleste { soin: number; fil: boolean }

/** Rayon (tuiles) de l'ombrelle, sans les filaments. */
export const RAYON_OMBRELLE = 0.5;

/** Ondulation (tuiles) d'un point `k` (1 à 4) du filament `i` : 0 sans animation. */
export function ondeFil(i: number, k: number, t: number): number {
  return t === 0 ? 0 : Math.sin(t * 2.1 - k * 0.9 + i * 1.7) * 0.05 * k;
}

/** Part (0 à 1) de l'anneau de soin à l'instant t quand le jeu ne la donne pas (portraits) : un anneau toutes les 4 s environ. */
export function phaseAuto(t: number): number { return t === 0 ? 1 : (t / 4) % 1; }

/** Dessine la méduse centrée en (x, y), `u` pixels par tuile ; `t` secondes (0 : image fixe, Effets réduits). */
export function drawMeduseCeleste(g: Ctx, x: number, y: number, u: number, t: number, col: string, etat?: EtatCeleste): void {
  const st = styleCourant();
  const neon = st === 'neon', encre = st === 'encre';
  const fige = t === 0;
  const pulse = fige ? 0 : Math.sin(t * 2.3);
  const soin = etat !== undefined ? etat.soin : phaseAuto(t);
  const fil = etat?.fil === true;
  const R = (RAYON_OMBRELLE + pulse * 0.035) * u;
  const bord = encre ? ENCRE : neon ? tc('#9ff6ff') : ENCRE;
  const lueur = neon ? tc('#7ff0ff') : tc('#a8fff0');
  const rose = neon ? tc('#ff7ad9') : tc('#ffd0f4');
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';

  // ombre au sol : très décalée, la méduse flotte haut
  g.fillStyle = 'rgba(8,6,16,0.22)';
  g.beginPath(); g.ellipse(x + 0.45 * u, y + 0.75 * u, (0.55 + pulse * 0.03) * u, 0.2 * u, 0, 0, TAU); g.fill();

  // lueur bioluminescente : disques emboîtés qui respirent (absente en Encre)
  if (!encre) {
    g.globalCompositeOperation = neon ? 'lighter' : 'source-over';
    for (let i = 0; i < 4; i++) {
      g.globalAlpha = (neon ? 0.1 : 0.07) + (fige ? 0 : 0.015 * (1 + pulse));
      g.fillStyle = lueur;
      g.beginPath(); g.arc(x, y, R * (2.3 - i * 0.42), 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  // anneau de soin : s'élargit jusqu'à la portée du soin et s'efface
  if (!fige && soin < 1) {
    g.globalAlpha = (1 - soin) * 0.55;
    g.strokeStyle = lueur; g.lineWidth = 0.05 * u;
    g.beginPath(); g.arc(x, y, (RAYON_OMBRELLE + soin * (MEDUSE_CEL.soinRayon - RAYON_OMBRELLE)) * u, 0, TAU); g.stroke();
    g.globalAlpha = 1;
  }

  // filaments longs : partent du bord, traînent en ondulant ; plus clairs quand ils frôlent des humains
  for (let i = 0; i < FILS; i++) {
    const a = (i / FILS) * TAU + 0.26;
    const ca = Math.cos(a), sa = Math.sin(a);
    const len = (0.75 + (i % 3) * 0.22) * u;
    g.beginPath(); g.moveTo(x + ca * R * 0.9, y + sa * R * 0.9);
    for (let k = 1; k <= 4; k++) {
      const d = R * 0.9 + (len * k) / 4, w = ondeFil(i, k, t) * u;
      g.lineTo(x + ca * d - sa * w, y + sa * d + ca * w);
    }
    g.strokeStyle = bord; g.globalAlpha = encre ? 0.9 : 0.5; g.lineWidth = (encre ? 0.06 : 0.05) * u; g.stroke();
    g.strokeStyle = fil ? tc('#ffffff') : i % 2 === 0 ? lueur : rose;
    g.globalAlpha = fil ? 1 : encre ? 0.7 : 0.85; g.lineWidth = (fil ? 0.035 : 0.022) * u; g.stroke();
    // perle lumineuse au bout du filament
    if (!encre) {
      const d = R * 0.9 + len, w = ondeFil(i, 4, t) * u;
      g.globalAlpha = 0.9; g.fillStyle = fil ? tc('#ffffff') : lueur;
      g.beginPath(); g.arc(x + ca * d - sa * w, y + sa * d + ca * w, 0.03 * u, 0, TAU); g.fill();
    }
  }
  g.globalAlpha = 1;

  // bras buccaux : quatre rubans frisés qui dépassent sous l'ombrelle
  for (let i = 0; i < BRAS; i++) {
    const a = (i / BRAS) * TAU + 0.8;
    const ca = Math.cos(a), sa = Math.sin(a);
    g.beginPath(); g.moveTo(x, y);
    for (let k = 1; k <= 4; k++) {
      const d = R * 0.3 + 0.128 * u * k, w = (Math.sin(k * 2.1 + i) * 0.06 + ondeFil(i + 3, k, t) * 0.8) * u;
      g.lineTo(x + ca * d - sa * w, y + sa * d + ca * w);
    }
    g.strokeStyle = bord; g.globalAlpha = 0.6; g.lineWidth = 0.085 * u; g.stroke();
    g.strokeStyle = rose; g.globalAlpha = encre ? 0.85 : 0.75; g.lineWidth = 0.05 * u; g.stroke();
  }
  g.globalAlpha = 1;

  // ombrelle : dôme au bord festonné (dix lobes), translucide
  const lobes = 10, fest = 0.06 * u;
  g.beginPath();
  for (let i = 0; i <= lobes * 4; i++) {
    const a = (i / (lobes * 4)) * TAU;
    const r = R + (Math.abs(Math.sin((a * lobes) / 2)) - 0.5) * fest;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = col; g.globalAlpha = encre ? 0.92 : 0.5; g.fill();
  g.globalAlpha = 1; g.strokeStyle = bord; g.lineWidth = (encre ? 0.07 : 0.045) * u; g.stroke();

  // couche intérieure plus claire et reflet : l'ombrelle a de l'épaisseur
  g.fillStyle = tc('#effffb'); g.globalAlpha = encre ? 0.5 : 0.28 + (fige ? 0 : 0.06 * pulse);
  g.beginPath(); g.arc(x - R * 0.1, y - R * 0.12, R * 0.72, 0, TAU); g.fill();
  g.globalAlpha = 1;

  // canaux rayonnants (seize traits fins du centre au bord)
  g.strokeStyle = encre ? ENCRE : lueur; g.globalAlpha = encre ? 0.55 : 0.5; g.lineWidth = 0.016 * u;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    g.moveTo(x + Math.cos(a) * R * 0.28, y + Math.sin(a) * R * 0.28);
    g.lineTo(x + Math.cos(a) * R * 0.94, y + Math.sin(a) * R * 0.94);
  }
  g.stroke();
  g.globalAlpha = 1;

  // gonades : trèfle de quatre lobes qui luit au rythme de la pulsation
  const lum = fige ? 0.8 : 0.72 + 0.2 * Math.sin(t * 2.3 + 1.1);
  g.fillStyle = rose; g.globalAlpha = encre ? 0.85 : lum;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.3, y + Math.sin(a) * R * 0.3, R * 0.2, R * 0.12, a, 0, TAU); g.fill();
  }
  g.fillStyle = tc('#ffffff'); g.globalAlpha = 0.9;
  g.beginPath(); g.arc(x, y, R * 0.08, 0, TAU); g.fill();
  g.globalAlpha = 1;

  // photophores le long du bord
  if (!encre) {
    g.fillStyle = lueur;
    for (let i = 0; i < lobes; i++) {
      const a = ((i + 0.5) / lobes) * TAU;
      g.globalAlpha = fige ? 0.8 : 0.5 + 0.4 * Math.sin(t * 3 + i * 0.9);
      g.beginPath(); g.arc(x + Math.cos(a) * R * 0.97, y + Math.sin(a) * R * 0.97, 0.025 * u, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }
  g.restore();
}
