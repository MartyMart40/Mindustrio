/**
 * Apparence de la colonie : teinte de tout ce qui appartient au joueur (tentacules, cerveau, organes,
 * tapis, bibittes). Purement visuel : rien ici ne touche la simulation.
 *
 * Principe : les couleurs d'origine du jeu sont toutes dans la famille magenta (rose, violet) pour la
 * chair du joueur. `teinter` fait pivoter cette famille vers la teinte choisie, en gardant les écarts
 * de clarté et de saturation entre les tons, donc les reliefs et les ombres restent ceux du dessin.
 * Les autres couleurs (matières, humains, repères de danger) ne sont jamais touchées.
 *
 * Magenta est l'identité : `teinter` renvoie alors la chaîne reçue, sans calcul. Pour les autres
 * teintes, chaque couleur n'est calculée qu'une fois (mémo vidé au changement de teinte ou de mode).
 *
 * Les modes Daltonisme et Contraste élevé gardent la priorité sur la lisibilité des humains et des
 * dangers : chaque teinte peut y porter des réglages à part (voir `modes`), vérifiés par
 * tests/render/teintes.test.ts, qui mesure la distance entre la teinte du joueur et les couleurs
 * des humains.
 */
import type { ModeCouleurs } from './couleurs';
import { couleurStyle, fixerStyle, styleCourant } from './style';
import type { Style } from './style';

export type Teinte = 'magenta' | 'abysse' | 'venin' | 'braise' | 'spectre';

export const TEINTES: Teinte[] = ['magenta', 'abysse', 'venin', 'braise', 'spectre'];

interface Reglage {
  /** teinte visée (degrés) pour le centre de la famille d'origine (312, magenta) */
  hue: number;
  /** part de l'écart de teinte d'origine gardée (0 : tout au même ton, 1 : écarts identiques) */
  ecart: number;
  /** multiplicateur de saturation */
  sat: number;
  /** décalage de clarté, puis part de blanc ajoutée (0 à 1) */
  dl: number;
  blanc: number;
  /** pour les tons clairs (clarté au-dessus de seuil) : teinte de l'éclat et force du glissement vers elle */
  eclat?: { hue: number; k: number; seuil: number };
  /** multiplicateur de saturation des couleurs hors famille des organes et des bibittes (1 : inchangées) */
  autres: number;
}

export interface DefTeinte {
  id: Teinte;
  label: string;
  /** couleur de la pastille d'aperçu dans le Menu */
  pastille: string;
  reglage: Reglage;
  /** réglages à part pour un mode de couleurs (par-dessus `reglage`) */
  modes?: Partial<Record<ModeCouleurs, Partial<Reglage>>>;
}

export const DEF_TEINTES: Record<Teinte, DefTeinte> = {
  magenta: {
    id: 'magenta', label: 'Magenta', pastille: '#c2457f',
    reglage: { hue: 312, ecart: 1, sat: 1, dl: 0, blanc: 0, autres: 1 },
  },
  abysse: {
    id: 'abysse', label: 'Abysse', pastille: '#4a5cf0',
    reglage: { hue: 260, ecart: 0.5, sat: 1.05, dl: -0.1, blanc: 0, eclat: { hue: 188, k: 0.7, seuil: 0.74 }, autres: 1 },
  },
  venin: {
    id: 'venin', label: 'Venin', pastille: '#8fe01c',
    reglage: { hue: 96, ecart: 0.5, sat: 1.05, dl: 0.0, blanc: 0, autres: 1 },
    modes: { daltonisme: { hue: 178, dl: -0.12 } },
  },
  braise: {
    id: 'braise', label: 'Braise', pastille: '#e8481c',
    reglage: { hue: 8, ecart: 0.45, sat: 1.25, dl: -0.1, blanc: 0, autres: 1 },
    modes: { daltonisme: { hue: 352, dl: -0.12 } },
  },
  spectre: {
    id: 'spectre', label: 'Spectre', pastille: '#e6eef6',
    reglage: { hue: 300, ecart: 0.3, sat: 0.3, dl: 0, blanc: 0.22, autres: 0.5 },
    modes: { contraste: { dl: -0.12 }, daltonisme: { autres: 1 } },
  },
};

/** Valeur de préférence valide, sinon Magenta. */
export function normTeinte(v: string | null | undefined): Teinte {
  return v === 'abysse' || v === 'venin' || v === 'braise' || v === 'spectre' ? v : 'magenta';
}

export function reglageTeinte(t: Teinte, mode: ModeCouleurs): Reglage {
  const d = DEF_TEINTES[t];
  return { ...d.reglage, ...(d.modes?.[mode] ?? {}) };
}

// ------------------------------------------------------------------ conversion

interface Rgba { r: number; g: number; b: number; a: number | null }

function lire(css: string): Rgba | null {
  if (css.charCodeAt(0) === 35) {
    if (css.length === 7) { const n = parseInt(css.slice(1), 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: null }; }
    if (css.length === 4) {
      const n = parseInt(css.slice(1), 16);
      return { r: ((n >> 8) & 15) * 17, g: ((n >> 4) & 15) * 17, b: (n & 15) * 17, a: null };
    }
    return null;
  }
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(css);
  if (!m) return null;
  return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? null : +m[4] };
}

function versHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return [h, s, l];
}

function depuisHsl(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s, hp = (((h % 360) + 360) % 360) / 60, x = c * (1 - Math.abs((hp % 2) - 1)), m = l - c / 2;
  const [r, g, b] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

const bornes = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);

/** Famille d'origine du joueur : rose, magenta et violet, ni noirs (contours) ni gris. */
export function estFamilleJoueur(h: number, s: number, l: number): boolean {
  return h >= 250 && h <= 350 && s > 0.2 && l >= 0.085;
}

function ecrire(rgb: [number, number, number], a: number | null, hex: boolean): string {
  if (hex && a === null) return '#' + ((1 << 24) | (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]).toString(16).slice(1);
  return a === null ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

/**
 * Couleur transformée (fonction pure). Famille du joueur : pivot de teinte. Hors famille : seulement
 * la désaturation `autres` quand `etre` est vrai (organes et bibittes). Chaîne inconnue : inchangée.
 */
export function teinterCouleur(css: string, t: Teinte, mode: ModeCouleurs, etre = false, style: Style = 'classique'): string {
  if (t === 'magenta' && style === 'classique') return css;
  const c = lire(css);
  if (!c) return css;
  const rg = reglageTeinte(t, mode);
  const [h, s, l] = versHsl(c.r, c.g, c.b);
  const hex = css.charCodeAt(0) === 35;
  if (!estFamilleJoueur(h, s, l)) {
    if (!etre || s < 0.05) return css;
    // hors famille (organes et bibittes) : désaturation de la teinte, puis couleur du style
    const s1 = rg.autres === 1 ? s : bornes(s * rg.autres), l1 = rg.autres === 1 ? l : l + (1 - l) * rg.blanc * 0.35;
    if (style === 'classique') return rg.autres === 1 ? css : ecrire(depuisHsl(h, s1, l1), c.a, hex);
    const o = couleurStyle(style, h, s1, l1);
    return ecrire(depuisHsl(o[0], o[1], o[2]), c.a, hex);
  }
  let nh = rg.hue + (h - 312) * rg.ecart;
  if (rg.eclat && l > rg.eclat.seuil) {
    const k = rg.eclat.k * Math.min(1, (l - rg.eclat.seuil) / (1 - rg.eclat.seuil) * 2);
    nh = nh + (rg.eclat.hue - nh) * k;
  }
  const ns = bornes(s * rg.sat);
  const nl = bornes(l + rg.dl + (1 - l) * rg.blanc);
  if (style === 'classique') return ecrire(depuisHsl(nh, ns, nl), c.a, hex);
  const o = couleurStyle(style, nh, ns, nl);
  return ecrire(depuisHsl(o[0], o[1], o[2]), c.a, hex);
}

// ------------------------------------------------------------------ état courant

let courante: Teinte = 'magenta';
let modeCourant: ModeCouleurs = 'normales';
const memo = new Map<string, string>();
const memoEtre = new Map<string, string>();

/**
 * Fixe la teinte, le mode de couleurs et le style en vigueur (le style garde la teinte : il n'en change que la
 * clarté et la saturation). Vrai si quelque chose a changé (les caches de lutins doivent alors être vidés).
 */
export function setTeinte(t: Teinte, mode: ModeCouleurs = modeCourant, style: Style = styleCourant()): boolean {
  const sc = fixerStyle(style);
  if (t === courante && mode === modeCourant && !sc) return false;
  courante = t; modeCourant = mode;
  memo.clear(); memoEtre.clear();
  return true;
}
export function teinteCourante(): Teinte { return courante; }
/** Apparence courante en une chaîne (teinte et style) : à mettre dans les clés de caches de lutins. */
export function apparenceCourante(): string { return styleCourant() === 'classique' ? courante : courante + '|' + styleCourant(); }
const identite = (): boolean => courante === 'magenta' && styleCourant() === 'classique';

/** Couleur d'un élément du joueur dans la teinte courante. Identité en Magenta. */
export function teinter(css: string): string {
  if (identite()) return css;
  let v = memo.get(css);
  if (v === undefined) {
    if (memo.size > 6000) memo.clear();
    v = teinterCouleur(css, courante, modeCourant, false, styleCourant());
    memo.set(css, v);
  }
  return v;
}

/** Couleur rgba(r,g,b,a) du joueur : seul le rgb est transformé (et mémorisé), l'opacité reste libre. Identité en Magenta. */
export function teinterRgba(r: number, g: number, b: number, a: number | string): string {
  if (identite()) return `rgba(${r},${g},${b},${a})`;
  const c = teinter(`rgb(${r},${g},${b})`);
  return 'rgba(' + c.slice(4, -1) + ',' + a + ')';
}

/** Comme `teinter`, pour la couleur de base d'un organe ou d'une bibitte (les couleurs hors famille peuvent être désaturées). */
export function teinterEtre(css: string): string {
  if (identite()) return css;
  let v = memoEtre.get(css);
  if (v === undefined) {
    if (memoEtre.size > 2000) memoEtre.clear();
    v = teinterCouleur(css, courante, modeCourant, true, styleCourant());
    memoEtre.set(css, v);
  }
  return v;
}

// ------------------------------------------------------------------ distance de couleur (tests et réglages)

function lin(v: number): number { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }

/** Couleur #rrggbb ou rgb() vue par un daltonien rouge-vert (deutéranope, matrice de Machado), en sRGB linéaire puis encodée. */
export function simulerDeuteranopie(css: string): [number, number, number] {
  const c = lire(css) ?? { r: 0, g: 0, b: 0, a: null };
  const r = lin(c.r), g = lin(c.g), b = lin(c.b);
  const R = 0.367322 * r + 0.860646 * g - 0.227968 * b;
  const G = 0.280085 * r + 0.672501 * g + 0.047413 * b;
  const B = -0.01182 * r + 0.04294 * g + 0.968881 * b;
  const enc = (v: number): number => { v = bornes(v); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
  return [enc(R), enc(G), enc(B)];
}

function versLab(r: number, g: number, b: number): [number, number, number] {
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** Distance de couleur (CIE76, delta E) entre deux couleurs CSS ; `daltonien` compare ce que voit un deutéranope. */
export function distanceCouleur(a: string, b: string, daltonien = false): number {
  const ca = lire(a) ?? { r: 0, g: 0, b: 0, a: null }, cb = lire(b) ?? { r: 0, g: 0, b: 0, a: null };
  const pa: [number, number, number] = daltonien ? simulerDeuteranopie(a) : [ca.r, ca.g, ca.b];
  const pb: [number, number, number] = daltonien ? simulerDeuteranopie(b) : [cb.r, cb.g, cb.b];
  const la = versLab(pa[0], pa[1], pa[2]), lb = versLab(pb[0], pb[1], pb[2]);
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

/**
 * Couleurs de la chair du joueur d'origine : trois tons de tentacule, corps du cerveau (clair, moyen,
 * sombre) et deux bibittes (rampant, broyeur). Servent aux tests de distance avec les humains.
 */
export const REFERENCES_JOUEUR = ['#8d3b7c', '#a8407f', '#c2457f', '#d0508f', '#8a2f78', '#c77dff', '#7b2cbf'];
