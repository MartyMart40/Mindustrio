/**
 * Style visuel au choix (Confort, « Style ») : Classique (le dessin d'origine), Néon (monde
 * bioluminescent) ou Encre (dessin à la plume sur papier). Purement visuel : rien ici ne touche la
 * simulation, et le style ne change jamais la forme des choses, seulement leurs couleurs et leurs contours.
 *
 * Ce module est pur (aucun canvas, aucun DOM) : il donne, par style, la palette et les paramètres que le
 * rendu consulte là où il choisit couleurs et contours (sol, tentacules, lutins, post-traitement, nuit).
 *
 * Priorités : le mode de couleurs (Daltonisme, Contraste élevé) prime sur la couleur du style ; le style
 * garde alors sa forme (contours, lueur, papier) mais ne remplace plus les couleurs des humains.
 * La teinte de la colonie reste respectée : le style n'en change que la clarté et la saturation.
 */
import type { ModeCouleurs } from './couleurs';

export type Style = 'classique' | 'neon' | 'encre';

export const STYLES: Style[] = ['classique', 'neon', 'encre'];

export interface DefStyle {
  id: Style;
  label: string;
  /** aperçu du Menu : fond CSS de la pastille */
  pastille: string;
}

export const DEF_STYLES: Record<Style, DefStyle> = {
  classique: { id: 'classique', label: 'Classique', pastille: 'linear-gradient(135deg,#3c3928 0%,#66472b 50%,#c2457f 100%)' },
  neon: { id: 'neon', label: 'Néon', pastille: 'linear-gradient(135deg,#050a24 0%,#12e6ff 55%,#ff2e9a 100%)' },
  encre: { id: 'encre', label: 'Encre', pastille: 'repeating-linear-gradient(135deg,#f1e5c4 0 3px,#4a3b2c 3px 4px)' },
};

/** Valeur de préférence valide, sinon Classique. */
export function normStyle(v: string | null | undefined): Style {
  return v === 'neon' || v === 'encre' ? v : 'classique';
}

// ------------------------------------------------------------------ paramètres par style

export interface ParamsStyle {
  id: Style;
  /** contour des formes (tentacules, pastilles) : couleur et surplus de largeur (tuiles) */
  contour: string;
  contourPlus: number;
  /** tentacules : couleur du corps et du bord lumineux (Néon), traits de hachure (Encre) */
  tentacule: { corps: string | null; bord: string | null; coeur: string | null; hachure: boolean };
  /** sol : voile posé sur chaque texture de terrain (r, g, b, opacité), désaturation 0..1, hachures du sol */
  sol: { voile: [number, number, number, number]; desat: number; hachure: boolean };
  /** nuit : l'éclairage coloré est remplacé par un voile (Encre : sépia) */
  nuit: { eclairage: boolean; voile: string };
  /** facteur de l'opacité du voile de nuit simple (Encre : un voile sépia bien plus marqué) */
  nuitVoile: number;
}

const CLASSIQUE: ParamsStyle = {
  id: 'classique', contour: 'rgba(14,4,16,0.9)', contourPlus: 0.13,
  tentacule: { corps: null, bord: null, coeur: null, hachure: false },
  sol: { voile: [0, 0, 0, 0], desat: 0, hachure: false },
  nuit: { eclairage: true, voile: '#0b1233' }, nuitVoile: 1,
};

const NEON: ParamsStyle = {
  id: 'neon', contour: 'rgba(3,2,16,0.95)', contourPlus: 0.13,
  tentacule: { corps: '#1c0a30', bord: '#ff4fd0', coeur: '#ffd6f4', hachure: false },
  sol: { voile: [5, 9, 34, 0.72], desat: 0.35, hachure: false },
  nuit: { eclairage: true, voile: '#04061c' }, nuitVoile: 1,
};

const ENCRE: ParamsStyle = {
  id: 'encre', contour: '#15100c', contourPlus: 0.22,
  tentacule: { corps: null, bord: null, coeur: null, hachure: true },
  sol: { voile: [240, 229, 194, 0.72], desat: 0.85, hachure: true },
  nuit: { eclairage: false, voile: '#4a3418' }, nuitVoile: 2.6,
};

const PARAMS: Record<Style, ParamsStyle> = { classique: CLASSIQUE, neon: NEON, encre: ENCRE };

/** Paramètres d'un style (objet partagé, ne pas le modifier). */
export function paramsStyle(s: Style): ParamsStyle { return PARAMS[s]; }

// ------------------------------------------------------------------ choix de palette

/** Humains en Néon : cyan et rouge électrique (seulement en couleurs Normales, les modes d'accessibilité priment). */
const ENNEMIS_NEON: Record<string, string> = {
  soldat: '#1ee6ff', eclaireur: '#7af2ff', drone: '#3ad0ff', barge: '#9ff6ff', lancefilets: '#58e8ff', renifleur: '#12c8f0',
  incinerateur: '#ff3a2a', marcheur: '#ff4a30', sapeur: '#ff6a40', artilleur: '#ff5a38', titan: '#ff2a1e', chasseur: '#ff7a3a', lanceflammes: '#ff4a1a', brouilleur: '#e24bff',
  mecha: '#ff3a20', croiseur: '#ff4a2e', zeppelin: '#ff6a3a', rouleau: '#ff8a1e', moissonneuse: '#ff6a14', phare: '#ffd23a', pompe: '#9cff4a', regie: '#4ac8ff', portique: '#2fe6c8', excavatrice: '#ffc21e', gyrodyne: '#ff5a2a', camion: '#ff5030',
};

/** Aplat d'encre d'une couleur #rrggbb. */
export function aplatHex(hex: string): string {
  if (hex.length !== 7 || hex.charCodeAt(0) !== 35) return hex;
  const n = parseInt(hex.slice(1), 16);
  const a = aplatEncre((n >> 16) & 255, (n >> 8) & 255, n & 255);
  return '#' + ((1 << 24) | (a[0] << 16) | (a[1] << 8) | a[2]).toString(16).slice(1);
}

/**
 * Couleurs d'ennemi imposées par le style, en couleurs Normales seulement (vide sinon : les modes d'accessibilité
 * gardent leur palette). Néon : cyan et rouge électrique. Encre : aplats désaturés des couleurs d'origine (`base`).
 */
export function ennemisStyle(s: Style, mode: ModeCouleurs, base?: Record<string, string>): Record<string, string> {
  if (mode !== 'normales') return {};
  if (s === 'neon') return { ...ENNEMIS_NEON };
  if (s === 'encre' && base) { const o: Record<string, string> = {}; for (const k of Object.keys(base)) o[k] = aplatHex(base[k]); return o; }
  return {};
}

/** Couleur de référence des ennemis (anneaux, barres) imposée par le style, ou null. */
export function ennemiRefStyle(s: Style, mode: ModeCouleurs): string | null {
  if (mode !== 'normales') return null;
  return s === 'neon' ? '#1ee6ff' : s === 'encre' ? '#7f9bb8' : null;
}

// ------------------------------------------------------------------ couleurs

/** Teinte, saturation, clarté (0 à 1, teinte en degrés) : le calcul de couleur du style est fait sur ces trois nombres. */
export type Hsl = [number, number, number];

const borne = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);

/**
 * Couleur du style pour un élément de la colonie (famille du joueur, ou être quand `etre` est vrai).
 * Fonction pure sur la teinte, la saturation et la clarté ; la teinte n'est jamais changée, donc la teinte
 * de la colonie et les modes daltoniens gardent la main sur la couleur.
 */
export function couleurStyle(s: Style, h: number, sat: number, l: number): Hsl {
  if (s === 'classique') return [h, sat, l];
  // les tons très sombres (ombres, corps des tubes néon) restent sombres : le style ne remonte que les tons moyens et clairs
  const t = borne((l - 0.12) / 0.14);
  if (s === 'neon') return [h, sat + (borne(0.42 + sat * 0.75) - sat) * t, l + (borne(0.36 + l * 0.5, 0.42, 0.86) - l) * t];
  // Encre : aplats clairs et désaturés, même les tons sombres de la colonie (le noir reste celui des contours)
  return [h, borne(sat * 0.4), borne(0.46 + l * 0.4, 0.46, 0.88)];
}

/** Aplat désaturé d'un RGB 0..255 vers l'encre : mélange avec le gris de même luminance puis éclaircit. Pur, sans état. */
export function aplatEncre(r: number, g: number, b: number): [number, number, number] {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const k = 0.32;
  const f = (v: number): number => Math.round(borne((y + (v - y) * k) * 0.88 + 255 * 0.12, 0, 255));
  return [f(r), f(g), f(b)];
}

export type Rgb = [number, number, number];

/** Couleur de sol vue à travers le voile du style (même calcul que la texture finie : sert au fond uni du sol). */
export function voilerRgb(s: Style, c: Rgb): Rgb {
  const v = PARAMS[s].sol.voile, a = v[3];
  if (a === 0) return c;
  const y = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], d = PARAMS[s].sol.desat;
  const m = (k: number): number => (c[k] + (y - c[k]) * d) * (1 - a) + v[k] * a;
  return [m(0), m(1), m(2)];
}

/** Couleur d'arbre (feuillage) du style : silhouettes bleu nuit en Néon, lavis clair en Encre. */
export function couleurArbre(s: Style, c: Rgb, k: number): Rgb {
  if (s === 'neon') return [6 + c[0] * 0.06 * k, 18 + c[1] * 0.14 * k, 40 + c[2] * 0.2 * k];
  if (s === 'encre') { const a = aplatEncre(c[0], c[1], c[2]); return [a[0] * (0.7 + 0.3 * k), a[1] * (0.7 + 0.3 * k), a[2] * (0.7 + 0.3 * k)]; }
  return c;
}

// ------------------------------------------------------------------ état courant et invalidation

let courant: Style = 'classique';

export function styleCourant(): Style { return courant; }

/**
 * Fixe le style en vigueur. Vrai si quelque chose a changé : tout ce qui est en cache avec lui
 * (sol, lutins, textures de tentacules, mémos de couleur) doit alors être vidé par l'appelant.
 */
export function fixerStyle(s: Style): boolean {
  if (s === courant) return false;
  courant = s;
  return true;
}

/** Clé à ajouter aux clés de caches de lutins : change avec le style (et avec rien d'autre). */
export function cleStyle(s: Style = courant): string { return s === 'classique' ? '' : '|' + s; }
