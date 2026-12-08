/**
 * Brouillage de phéromones à l'écran : ondes discrètes autour du Brouilleur (cercle pointillé au bord réel de la zone, anneaux qui
 * s'élargissent) et petit signe (spirale) au-dessus des créatures brouillées. Dessin seulement : rien ici ne touche la simulation.
 * Styles : Classique (traits violets), Néon (lueur magenta ajoutée), Encre (traits d'encre sépia). Qualité Basse : bord pointillé
 * seul, signe réduit à un anneau. Effets réduits : tout reste figé.
 */
import { BROUILLEUR } from '../content/content';
import type { Style } from './style';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export interface OptionsBrouillage {
  style: Style;
  /** Effets réduits : rien ne bouge. */
  calme: boolean;
  /** Qualité Basse : dessin minimal. */
  simple: boolean;
  /** Zoom courant (pixels par tuile) : garde des traits lisibles de loin. */
  zoom: number;
  /** Force de la nuit (0 à 1) : la nuit les ondes sont plus nettes, le bord de la zone doit rester lisible sur le sol sombre. */
  nuit?: number;
}

interface Coul { trait: string; ombre: string; lueur: boolean }
const COUL: Record<Style, Coul> = {
  classique: { trait: '190,150,255', ombre: '40,20,70', lueur: false },
  neon: { trait: '240,100,255', ombre: '10,2,30', lueur: true },
  encre: { trait: '58,44,30', ombre: '241,229,196', lueur: false },
};

/** Nombre d'anneaux qui s'élargissent depuis l'antenne. */
const ANNEAUX = 3;
/** Durée (s) d'un anneau, du centre au bord de la zone. */
const PERIODE = 3.2;

/**
 * Ondes du brouilleur centré en (x, y), de rayon `R` (BROUILLEUR.rayon par défaut ; la Régie-antenne passe le sien). Un cercle pointillé marque le bord exact de la zone ; trois
 * anneaux s'en vont de l'antenne vers ce bord en s'effaçant (immobiles, un seul alpha, en Effets réduits).
 */
export function dessinerOndes(g: Ctx, x: number, y: number, time: number, o: OptionsBrouillage, R: number = BROUILLEUR.rayon): void {
  const c = COUL[o.style];
  const nuit = Math.max(0, Math.min(1, o.nuit ?? 0));
  const lw = Math.max(0.03, (1.2 + 0.8 * nuit) / o.zoom);
  g.save();
  if (c.lueur && !o.simple) g.globalCompositeOperation = 'lighter';
  g.lineWidth = lw;
  // bord de la zone
  g.strokeStyle = `rgba(${c.trait},${((o.style === 'neon' ? 0.34 : 0.3) + 0.3 * nuit).toFixed(3)})`;
  g.setLineDash([0.35, 0.3]);
  if (!o.calme && !o.simple) g.lineDashOffset = -time * 0.25;
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  g.setLineDash([]);
  if (!o.simple) {
    for (let k = 0; k < ANNEAUX; k++) {
      // figé : trois anneaux à des rayons fixes ; animé : chacun part du centre et s'efface en arrivant au bord
      const p = o.calme ? (k + 1) / (ANNEAUX + 1) : ((time / PERIODE) + k / ANNEAUX) % 1;
      const a = (o.calme ? 0.14 : 0.3 * (1 - p) * Math.min(1, p * 6)) * (1 + 0.8 * nuit);
      if (a < 0.01) continue;
      g.strokeStyle = `rgba(${c.trait},${a.toFixed(3)})`;
      g.beginPath(); g.arc(x, y, 0.5 + (R - 0.5) * p, 0, TAU); g.stroke();
    }
  }
  g.restore();
}

/**
 * Signe d'une créature brouillée : petite spirale au-dessus d'elle (anneau simple en qualité Basse), cernée d'un liseré de contraste.
 * `haut` : hauteur (tuiles) au-dessus du centre de la créature ; `seed` : décale la rotation d'une créature à l'autre.
 */
export function dessinerSigne(g: Ctx, x: number, y: number, haut: number, time: number, seed: number, o: OptionsBrouillage): void {
  const c = COUL[o.style];
  const cy = y - haut;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (o.simple) {
    g.lineWidth = 0.05; g.strokeStyle = `rgba(${c.trait},0.9)`;
    g.beginPath(); g.arc(x, cy, 0.1, 0, TAU); g.stroke();
    g.restore();
    return;
  }
  const rot = o.calme ? 0 : time * 3 + seed;
  const pts: number[] = [];
  for (let i = 0; i <= 14; i++) {
    const th = (i / 14) * TAU * 1.5, r = 0.025 + 0.13 * (i / 14);
    pts.push(x + Math.cos(th + rot) * r, cy + Math.sin(th + rot) * r);
  }
  const trace = (): void => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
  g.strokeStyle = `rgba(${c.ombre},0.7)`; g.lineWidth = 0.1; trace();
  g.strokeStyle = `rgba(${c.trait},1)`; g.lineWidth = 0.05; trace();
  g.restore();
}

// ---------------------------------------------------------------- balise de l'antenne du technicien
/** Bout du mât du Brouilleur dans son repère (tuiles, x vers l'avant de l'unité) : le lutin y dessine le bulbe, la balise y clignote. */
export const BALISE = { fx: -0.72, fy: 0 };
/** Période du clignotement de la balise (secondes). */
export const BALISE_PERIODE = 1.1;

/**
 * Intensité (0 à 1) de la balise à l'instant `time` : un éclat bref, puis un creux sombre. Constante (éclat moyen) quand
 * rien ne doit bouger (Effets réduits, qualité Basse) pour que l'antenne reste affirmée sans clignoter.
 */
export function eclatBalise(time: number, fixe: boolean): number {
  if (fixe) return 0.6;
  const p = ((time / BALISE_PERIODE) % 1 + 1) % 1;
  return p < 0.22 ? 1 - p / 0.22 * 0.35 : 0.2 + 0.45 * Math.max(0, 1 - (p - 0.22) / 0.3);
}

/**
 * Éclat du bulbe d'antenne d'un Brouilleur en (x, y), de cap `ang`, à l'échelle `echelle` (variation individuelle) : un halo
 * de la couleur de l'unité et un cœur clair, par-dessus le lutin. Dessin seulement. `fixe` : pas de clignotement.
 */
export function dessinerBalise(g: Ctx, x: number, y: number, ang: number, echelle: number, time: number, col: string, fixe: boolean, style: Style): void {
  const k = eclatBalise(time, fixe);
  const c = Math.cos(ang), s = Math.sin(ang);
  const bx = x + (BALISE.fx * c - BALISE.fy * s) * echelle, by = y + (BALISE.fx * s + BALISE.fy * c) * echelle;
  g.save();
  if (style !== 'encre') g.globalCompositeOperation = 'lighter';
  g.globalAlpha = (style === 'encre' ? 0.55 : 0.5) * k;
  g.fillStyle = col;
  g.beginPath(); g.arc(bx, by, (0.2 + 0.06 * k) * echelle, 0, TAU); g.fill();
  g.globalAlpha = 0.5 + 0.5 * k;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = style === 'encre' ? '#3a2c1e' : '#fffbe0';
  g.beginPath(); g.arc(bx, by, 0.045 * echelle, 0, TAU); g.fill();
  g.restore();
}
