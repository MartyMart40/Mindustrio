/**
 * Constructions humaines à l'écran : avant-postes, bastions, forteresse et antenne.
 *
 * Les parties fixes (enceinte, créneaux, tours, donjon, cheminées) sont pré-rendues une fois par genre,
 * mode de couleurs et taille écran (lutins), puis posées d'une copie. Seul le nécessaire est animé en
 * direct : tourelles qui pivotent vers leur cible (créature la plus proche, ou tir en cours), drapeaux,
 * fumée, projecteurs de nuit, feu et fumée noire des dégâts, impacts d'acide qui grésillent.
 *
 * Quand une construction disparaît, le rendu garde sa ruine en mémoire (jamais dans la simulation) :
 * elle s'effondre (débris, poussière) puis reste au sol, dessinée d'un lutin elle aussi.
 *
 * Effets réduits et prefers-reduced-motion coupent le mouvement (tourelles figées sur leur cible, drapeaux
 * droits, pas de fumée mouvante ni de projecteur) ; la qualité Basse retire en plus fissures fines et débris.
 */
import { habillerLutin } from './styleLutin';
import { cleStyle, styleCourant } from './style';
import { CREATURES } from '../content/content';
import type { Fx, GameState, Outpost } from '../sim/types';
import type { ModeCouleurs } from './couleurs';
import { drawAntenne } from './sites';
import { shade } from './shapes';
import {
  DEMI_FORT, DUREE_EFFONDREMENT, DUREE_GRESILLEMENT, angleVers, ajouterRuine, bouffeesFumee, capProjecteur, capVeille,
  choixDebris, elementManquant, fissures, forceProjecteur, genreFort, hache, impactSurFort, phaseRuine, pivoter,
  plusProche, posDebris, projecteurActif, reglagesFort, stadeDegats,
} from './fortsMath';
import type { GenreFort, Ruine, StadeDegats } from './fortsMath';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Réglages de dessin d'une image, fournis par le renderer (un seul objet réutilisé). */
export interface CfgForts {
  calm: boolean;
  reduced: boolean;
  lowDetail: boolean;
  /** 0 (jour) à 1 (nuit) ; déjà nul si le cycle jour et nuit est coupé */
  nuit: number;
  mode: ModeCouleurs;
  /** couleur d'accent des humains selon le mode de couleurs */
  accent: string;
  /** contour clair des ennemis (contraste élevé) ou null */
  contour: string | null;
  /** pixels réels par tuile (zoom x densité), pour choisir la taille des lutins */
  d: number;
}

interface Teinte {
  contour: string; mur: string; mur2: string; creneau: string; tour: string; tourClair: string;
  coeur: string; accent: string; canon: string; ruine: string; ruineClair: string; fenetre: string;
}

const NORMALE: Teinte = {
  contour: '#0a1420', mur: '#1c2a44', mur2: '#31466e', creneau: '#5d79ad', tour: '#3d6fd9', tourClair: '#9fc6ff',
  coeur: '#5fb0ff', accent: '#5fb0ff', canon: '#dbe8ff', ruine: '#232c3e', ruineClair: '#46567a', fenetre: '#ffd98a',
};

/** Teintes des bâtiments : fixes en Normales, dérivées de la couleur d'accent des humains sinon. */
export function teinteFort(mode: ModeCouleurs, accent: string, contour: string | null): Teinte {
  if (mode === 'normales') return contour === null ? NORMALE : { ...NORMALE, contour };
  return {
    contour: contour ?? '#0a1420', mur: shade(accent, -0.72), mur2: shade(accent, -0.5), creneau: shade(accent, 0.1),
    tour: shade(accent, -0.15), tourClair: shade(accent, 0.55), coeur: accent, accent, canon: shade(accent, 0.8), ruine: shade(accent, -0.78),
    ruineClair: shade(accent, -0.45), fenetre: '#fff0b0',
  };
}

// ------------------------------------------------------------------ tracés utilitaires (unité : la tuile)
function disc(g: Ctx, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function rr(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function poly(g: Ctx, x: number, y: number, pts: number[], rot = 0): void {
  const c = Math.cos(rot), s = Math.sin(rot);
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const X = x + pts[i] * c - pts[i + 1] * s, Y = y + pts[i] * s + pts[i + 1] * c;
    if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
  }
  g.closePath();
}
const HEX = [0, -1, 0.87, -0.5, 0.87, 0.5, 0, 1, -0.87, 0.5, -0.87, -0.5];
function hex(g: Ctx, x: number, y: number, r: number, rot = 0): void { poly(g, x, y, HEX.map((v) => v * r), rot); }

/** Anneau de créneaux arrondis : un trait pointillé épais, rond, le long d'un cercle. */
function anneauCreneaux(g: Ctx, x: number, y: number, r: number, ep: number, pas: number, col: string): void {
  g.save();
  g.strokeStyle = col; g.lineWidth = ep; g.lineCap = 'butt';
  const n = Math.max(6, Math.round((TAU * r) / pas));
  g.setLineDash([(TAU * r) / n * 0.55, (TAU * r) / n * 0.45]);
  disc(g, x, y, r); g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ positions des éléments
/** Créneaux du rempart du bastion : 5 par côté, [x, y, largeur, hauteur]. */
function creneauxBastion(): number[][] {
  const a = 1.5, out: number[][] = [];
  for (let i = 0; i < 5; i++) {
    const o = -a + 0.28 + i * 0.55;
    out.push([o, -a - 0.1, 0.3, 0.24], [o, a - 0.14, 0.3, 0.24], [-a - 0.1, o, 0.24, 0.3], [a - 0.14, o, 0.24, 0.3]);
  }
  return out;
}
const CRENEAUX_BASTION = creneauxBastion();

/** Coins du bastion et diamants de l'avant-poste. */
const COINS: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

/** Tourelles de chaque genre : position (tuiles), longueur du canon, largeur, double canon. */
interface Tourelle { x: number; y: number; len: number; w: number; dbl: boolean }
const TOURELLES: Record<GenreFort, Tourelle[]> = {
  'avant-poste': [{ x: 0, y: 0, len: 0.85, w: 0.1, dbl: false }],
  bastion: [
    { x: 0, y: 0, len: 1.25, w: 0.07, dbl: true },
    { x: -1.5, y: -1.5, len: 0.6, w: 0.08, dbl: false }, { x: 1.5, y: -1.5, len: 0.6, w: 0.08, dbl: false },
    { x: -1.5, y: 1.5, len: 0.6, w: 0.08, dbl: false }, { x: 1.5, y: 1.5, len: 0.6, w: 0.08, dbl: false },
  ],
  forteresse: Array.from({ length: 8 }, (_, i) => {
    const a = TAU / 16 + (i * TAU) / 8;
    return { x: Math.cos(a) * 2.5, y: Math.sin(a) * 2.5, len: 0.85, w: 0.1, dbl: false };
  }),
  antenne: [],
};

/** Mâts de drapeau : position du pied, hauteur. */
const DRAPEAUX: Record<GenreFort, [number, number, number][]> = {
  'avant-poste': [[-0.8, -0.7, 0.75]],
  bastion: [[-1.5, -1.5, 0.62], [1.5, -1.5, 0.62]],
  forteresse: [[-0.55, -1.0, 1.1], [0.55, -1.0, 1.1]],
  antenne: [],
};

/** Projecteurs : position, rayon d'action. */
export const PROJECTEURS: Record<GenreFort, [number, number, number][]> = {
  'avant-poste': [],
  bastion: [[1.5, 1.5, 5.5], [-1.5, 1.5, 5.5]],
  forteresse: [[-1.7, 1.7, 7.5], [1.7, 1.7, 7.5], [0, -2.2, 7.5]],
  antenne: [],
};

/** Cheminées : position du sommet de la fumée. */
const CHEMINEES: Record<GenreFort, [number, number][]> = {
  'avant-poste': [], bastion: [[0.62, -0.62]], forteresse: [[-1.15, -0.35], [1.15, -0.35]], antenne: [],
};

/** Fenêtres éclairées de nuit. */
const FENETRES: Record<GenreFort, [number, number][]> = {
  'avant-poste': [[-0.35, 0.8], [0.35, 0.8]],
  bastion: [[-0.38, 0.5], [0.38, 0.5], [-0.8, 0.0], [0.8, 0.0]],
  forteresse: [[-0.7, 0.55], [0.7, 0.55], [-0.95, -0.1], [0.95, -0.1], [0, 1.0]],
  antenne: [[-0.55, 0.4], [0.55, 0.4]],
};

/** Demi-côté du corps (hors ombre), pour placer fissures et fumée noire. */
const CORPS: Record<GenreFort, number> = { 'avant-poste': 1.0, bastion: 1.4, forteresse: 2.2, antenne: 1.0 };

// ------------------------------------------------------------------ lutins : parties fixes
function ombre(g: Ctx, genre: GenreFort): void {
  g.fillStyle = 'rgba(0,0,0,0.36)';
  if (genre === 'forteresse') { disc(g, 0.3, 0.4, 2.62); g.fill(); return; }
  const a = genre === 'bastion' ? 1.62 : 1.2;
  rr(g, -a + 0.2, -a + 0.28, 2 * a, 2 * a, 0.3); g.fill();
}

function corpsAvantPoste(g: Ctx, t: Teinte, level: number): void {
  const a = 1.15;
  g.lineJoin = 'round';
  g.strokeStyle = t.contour; g.lineWidth = 0.08;
  g.fillStyle = t.mur; rr(g, -a, -a, 2 * a, 2 * a, 0.22); g.fill(); g.stroke();
  g.fillStyle = t.mur2; rr(g, -a + 0.18, -a + 0.18, 2 * a - 0.36, 2 * a - 0.36, 0.14); g.fill();
  // dalles du sol
  g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 0.03;
  g.beginPath(); g.moveTo(-a + 0.2, 0); g.lineTo(a - 0.2, 0); g.moveTo(0, -a + 0.2); g.lineTo(0, a - 0.2); g.stroke();
  g.strokeStyle = t.contour; g.lineWidth = 0.08;
  for (const [dx, dy] of COINS) {
    g.fillStyle = t.tour; poly(g, dx * a, dy * a, [0, -0.38, 0.38, 0, 0, 0.38, -0.38, 0]); g.fill(); g.stroke();
    g.fillStyle = t.tourClair; poly(g, dx * a, dy * a, [0, -0.17, 0.17, 0, 0, 0.17, -0.17, 0]); g.fill();
  }
  // noyau hexagonal et socle de tourelle
  g.fillStyle = t.coeur; hex(g, 0, 0, 0.6); g.fill(); g.stroke();
  g.fillStyle = shade(t.coeur, 0.3); hex(g, 0, 0, 0.42); g.fill();
  g.fillStyle = t.mur; disc(g, 0, 0, 0.27); g.fill(); g.stroke();
  // mât d'antenne
  g.strokeStyle = t.contour; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0.82, -0.55); g.lineTo(0.82, -1.25); g.stroke();
  g.strokeStyle = t.tourClair; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0.82, -0.55); g.lineTo(0.82, -1.25); g.stroke();
  g.fillStyle = '#eaf6ff';
  for (let i = 0; i < Math.min(level, 6); i++) g.fillRect(-a + 0.16 + i * 0.24, a - 0.34, 0.15, 0.15);
}

function corpsBastion(g: Ctx, t: Teinte): void {
  const a = 1.5;
  g.lineJoin = 'round';
  g.strokeStyle = t.contour; g.lineWidth = 0.1;
  g.fillStyle = t.mur; rr(g, -a - 0.15, -a - 0.15, 2 * a + 0.3, 2 * a + 0.3, 0.3); g.fill(); g.stroke();
  g.fillStyle = t.mur2; rr(g, -a + 0.2, -a + 0.2, 2 * a - 0.4, 2 * a - 0.4, 0.2); g.fill();
  // pavés de la cour
  g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 0.03;
  g.beginPath();
  for (let i = -2; i <= 2; i++) { g.moveTo(i * 0.55, -a + 0.3); g.lineTo(i * 0.55, a - 0.3); g.moveTo(-a + 0.3, i * 0.55); g.lineTo(a - 0.3, i * 0.55); }
  g.stroke();
  // créneaux arrondis le long du rempart
  g.fillStyle = t.creneau; g.strokeStyle = t.contour; g.lineWidth = 0.035;
  for (const c of CRENEAUX_BASTION) { rr(g, c[0], c[1], c[2], c[3], 0.05); g.fill(); g.stroke(); }
  // tours d'angle à parapet crénelé
  g.lineWidth = 0.08;
  for (const [dx, dy] of COINS) {
    const x = dx * a, y = dy * a;
    g.fillStyle = t.tour; disc(g, x, y, 0.54); g.fill(); g.strokeStyle = t.contour; g.stroke();
    anneauCreneaux(g, x, y, 0.45, 0.13, 0.2, t.tourClair);
    g.fillStyle = t.mur; disc(g, x, y, 0.27); g.fill(); g.stroke();
  }
  // donjon, socle de tourelle et cheminée
  g.strokeStyle = t.contour; g.lineWidth = 0.08;
  g.fillStyle = t.coeur; hex(g, 0, 0, 0.88); g.fill(); g.stroke();
  g.fillStyle = shade(t.coeur, 0.28); hex(g, 0, 0, 0.7); g.fill();
  g.fillStyle = t.mur; rr(g, 0.5, -0.74, 0.26, 0.34, 0.05); g.fill(); g.stroke();
  g.fillStyle = t.contour; g.fillRect(0.53, -0.74, 0.2, 0.08);
  g.fillStyle = t.mur; disc(g, 0, 0, 0.32); g.fill(); g.stroke();
  // mâts de drapeau (pieds)
  g.fillStyle = t.contour;
  for (const [fx, fy] of DRAPEAUX.bastion) { disc(g, fx, fy, 0.09); g.fill(); }
}

function corpsForteresse(g: Ctx, t: Teinte): void {
  const R = 2.5;
  const oct = (r: number, rot: number): void => {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = rot + (i * TAU) / 8; const X = Math.cos(a) * r, Y = Math.sin(a) * r; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
    g.closePath();
  };
  g.lineJoin = 'round';
  g.strokeStyle = t.contour;
  g.fillStyle = t.mur; g.lineWidth = 0.14; oct(R, TAU / 16); g.fill(); g.stroke();
  anneauCreneaux(g, 0, 0, R * 0.93, 0.2, 0.3, t.creneau);
  g.fillStyle = t.mur2; g.lineWidth = 0.08; oct(R * 0.8, TAU / 16); g.fill(); g.stroke();
  g.fillStyle = shade(t.mur2, -0.2); oct(R * 0.56, 0); g.fill(); g.stroke();
  // chemins de ronde vers les tours
  for (let i = 0; i < 8; i++) {
    const a = TAU / 16 + (i * TAU) / 8;
    g.strokeStyle = t.contour; g.lineWidth = 0.2; g.beginPath(); g.moveTo(Math.cos(a) * 1.2, Math.sin(a) * 1.2); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke();
    g.strokeStyle = t.creneau; g.lineWidth = 0.1; g.stroke();
  }
  // huit tours crénelées
  for (let i = 0; i < 8; i++) {
    const a = TAU / 16 + (i * TAU) / 8;
    const x = Math.cos(a) * R, y = Math.sin(a) * R;
    g.fillStyle = i % 2 ? t.tour : shade(t.tour, 0.12); g.strokeStyle = t.contour; g.lineWidth = 0.09;
    disc(g, x, y, 0.6); g.fill(); g.stroke();
    anneauCreneaux(g, x, y, 0.5, 0.14, 0.22, t.tourClair);
    g.fillStyle = t.mur; disc(g, x, y, 0.3); g.fill(); g.stroke();
  }
  // citadelle, cheminées, réacteur
  g.strokeStyle = t.contour; g.lineWidth = 0.1;
  g.fillStyle = t.coeur; hex(g, 0, 0, 1.28, 0.1); g.fill(); g.stroke();
  g.fillStyle = shade(t.coeur, 0.25); hex(g, 0, 0, 1.06, 0.1); g.fill();
  for (const [cx, cy] of [[-1.0, -0.2], [1.0, -0.2]] as const) {
    g.fillStyle = t.mur; rr(g, cx - 0.13, cy - 0.3, 0.26, 0.4, 0.05); g.fill(); g.lineWidth = 0.06; g.stroke();
    g.fillStyle = t.contour; g.fillRect(cx - 0.1, cy - 0.3, 0.2, 0.08);
  }
  g.fillStyle = t.contour; disc(g, 0, 0, 0.66); g.fill();
  g.fillStyle = t.contour;
  for (const [fx, fy] of DRAPEAUX.forteresse) { disc(g, fx, fy, 0.09); g.fill(); }
}

/** Bâtit le corps fixe d'un genre dans un nouveau canvas, `dq` pixels par tuile. */
function bakerCorps(genre: GenreFort, level: number, t: Teinte, dq: number): { canvas: HTMLCanvasElement; w: number } {
  const half = DEMI_FORT[genre];
  const size = Math.ceil(2 * half * dq) + 2;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.setTransform(dq, 0, 0, dq, size / 2, size / 2);
  // l'ombre translucide fausserait la silhouette du halo ou du liseré (voir styleLutin.ts)
  if (styleCourant() === 'classique') ombre(g, genre);
  if (genre === 'avant-poste') corpsAvantPoste(g, t, level);
  else if (genre === 'bastion') corpsBastion(g, t);
  else if (genre === 'forteresse') corpsForteresse(g, t);
  return { canvas, w: size / dq };
}

/** Ruine : empreinte brûlée, moignons de murs, gravats. Même résultat pour un genre donné. */
function bakerRuine(genre: GenreFort, t: Teinte, dq: number): { canvas: HTMLCanvasElement; w: number } {
  const half = DEMI_FORT[genre];
  const size = Math.ceil(2 * half * dq) + 2;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.setTransform(dq, 0, 0, dq, size / 2, size / 2);
  g.lineJoin = 'round';
  const corps = CORPS[genre];
  const seed = genre.length * 31 + 7;
  // empreinte brûlée : polygone irrégulier
  g.fillStyle = 'rgba(14,10,16,0.62)';
  g.beginPath();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, r = corps * (0.78 + hache(seed, i) * 0.34);
    const X = Math.cos(a) * r * 1.08, Y = Math.sin(a) * r;
    if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
  }
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(40,30,34,0.5)';
  disc(g, corps * 0.1, corps * 0.05, corps * 0.5); g.fill();
  // moignons de murs et de tours
  const stumps = genre === 'forteresse' ? 7 : genre === 'bastion' ? 5 : 3;
  g.strokeStyle = t.contour; g.lineWidth = 0.07;
  for (let i = 0; i < stumps; i++) {
    const a = hache(seed, 40 + i) * TAU, r = corps * (0.45 + hache(seed, 60 + i) * 0.5);
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = (genre === 'forteresse' ? 0.4 : 0.3) * (0.8 + hache(seed, 80 + i) * 0.5);
    g.fillStyle = i % 2 ? t.ruine : shade(t.ruineClair, -0.2);
    poly(g, x, y, [-s, -s * 0.5, s * 0.4, -s, s, -s * 0.2, s * 0.7, s * 0.8, -s * 0.5, s], hache(seed, 90 + i) * TAU); g.fill(); g.stroke();
    g.fillStyle = t.ruineClair; g.fillRect(x - s * 0.5, y - s * 0.2, s * 0.5, s * 0.22);
  }
  // gravats épars
  const nb = genre === 'forteresse' ? 30 : genre === 'bastion' ? 22 : 14;
  g.lineWidth = 0.035;
  for (let i = 0; i < nb; i++) {
    const a = hache(seed, 120 + i) * TAU, r = corps * Math.sqrt(hache(seed, 160 + i)) * 1.15;
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = 0.07 + hache(seed, 200 + i) * 0.13;
    g.fillStyle = hache(seed, 240 + i) > 0.5 ? t.ruineClair : t.ruine;
    poly(g, x, y, [-s, -s * 0.6, s, -s * 0.8, s * 0.7, s * 0.8, -s * 0.8, s * 0.5], hache(seed, 280 + i) * TAU); g.fill(); g.stroke();
  }
  // ferraille tordue
  g.strokeStyle = t.tour; g.lineWidth = 0.06; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = hache(seed, 320 + i) * TAU, r = corps * 0.7 * hache(seed, 340 + i);
    const x = Math.cos(a) * r, y = Math.sin(a) * r, a2 = hache(seed, 360 + i) * TAU;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a2) * 0.45, y + Math.sin(a2) * 0.45); g.stroke();
  }
  return { canvas, w: size / dq };
}

// ------------------------------------------------------------------ état par construction
interface Impact { x: number; y: number; t: number; graine: number }
interface EtatFort {
  /** caps des tourelles */
  caps: number[];
  /** dernier instant vu (pour le pas de temps) */
  vu: number;
  impacts: Impact[];
  /** cible visée (point du monde) ou null, rafraîchie par image */
  cx: number; cy: number; vise: boolean;
  /** cache de la créature la plus proche entre deux balayages */
  balai: number;
}

interface Lutin { canvas: HTMLCanvasElement; w: number; used: number }
interface Chute { id: number; genre: GenreFort; x: number; y: number; level: number }

export class Forts {
  private corps = new Map<string, Lutin>();
  private ruinesLutins = new Map<string, Lutin>();
  private etats = new Map<number, EtatFort>();
  private ruines: Ruine[] = [];
  private niveaux = new Map<number, number>();
  /** dernière image : genre, position et niveau de chaque construction, pour repérer celles qui disparaissent */
  private vues = new Map<number, Chute>();
  private etatPrec: GameState | null = null;
  private tickPrec = -1;
  private frame = 0;
  private fxVus = new WeakSet<Fx>();

  reset(): void {
    this.corps.clear(); this.ruinesLutins.clear(); this.etats.clear(); this.ruines.length = 0; this.niveaux.clear(); this.vues.clear();
    this.etatPrec = null; this.tickPrec = -1;
  }

  /** Vide les lutins seulement (changement du mode de couleurs). */
  viderLutins(): void { this.corps.clear(); this.ruinesLutins.clear(); }

  /** Nombre de ruines gardées en mémoire (tests, mesures). */
  get nbRuines(): number { return this.ruines.length; }

  private tint(cfg: CfgForts): Teinte { return teinteFort(cfg.mode, cfg.accent, cfg.contour); }

  private lutinCorps(genre: GenreFort, level: number, cfg: CfgForts): Lutin | null {
    const dq = Math.max(8, Math.min(40, Math.round(cfg.d / 2) * 2));
    const lv = genre === 'avant-poste' ? Math.min(level, 6) : 0;
    const key = genre + '|' + lv + '|' + cfg.mode + '|' + dq + '|' + (cfg.contour === null ? 0 : 1) + '|' + cfg.accent + cleStyle();
    let s = this.corps.get(key);
    if (s === undefined) {
      if (this.corps.size > 40) this.corps.clear();
      const b = bakerCorps(genre, lv, this.tint(cfg), dq);
      s = { canvas: habillerLutin(b.canvas, dq, styleCourant(), cfg.accent), w: b.w, used: this.frame };
      this.corps.set(key, s);
    }
    s.used = this.frame;
    return s;
  }

  private lutinRuine(genre: GenreFort, cfg: CfgForts): Lutin {
    const dq = Math.max(8, Math.min(40, Math.round(cfg.d / 2) * 2));
    const key = genre + '|' + cfg.mode + '|' + dq + '|' + cfg.accent + cleStyle();
    let s = this.ruinesLutins.get(key);
    if (s === undefined) {
      if (this.ruinesLutins.size > 24) this.ruinesLutins.clear();
      const b = bakerRuine(genre, this.tint(cfg), dq);
      s = { canvas: b.canvas, w: b.w, used: this.frame };
      this.ruinesLutins.set(key, s);
    }
    return s;
  }

  /**
   * À appeler une fois par image avant le dessin : repère les constructions disparues ou à zéro de vie
   * (elles deviennent des ruines mémorisées) et oublie tout si la partie a changé.
   */
  suivre(state: GameState, time: number): void {
    this.frame++;
    if (this.etatPrec !== state || state.tick < this.tickPrec) {
      this.reset();
      this.etatPrec = state;
    }
    this.tickPrec = state.tick;
    if (this.etats.size > 60) for (const [id] of this.etats) if (!state.outposts.has(id)) this.etats.delete(id);
    for (const o of state.outposts.values()) {
      const genre = genreFort(o);
      if (o.hp <= 0) {
        ajouterRuine(this.ruines, { id: o.id, genre, x: this.px(o.x), y: this.px(o.y), depuis: time });
        this.vues.delete(o.id);
        continue;
      }
      this.vues.set(o.id, { id: o.id, genre, x: this.px(o.x), y: this.px(o.y), level: o.level });
    }
    for (const [id, v] of this.vues) {
      if (state.outposts.has(id)) continue;
      ajouterRuine(this.ruines, { id, genre: v.genre, x: v.x, y: v.y, depuis: time });
      this.vues.delete(id);
      this.etats.delete(id);
    }
  }

  private px(v: number): number { return Number.isInteger(v) ? v + 0.5 : v; }

  private etat(o: Outpost, genre: GenreFort, time: number): EtatFort {
    let e = this.etats.get(o.id);
    if (e === undefined) {
      const n = TOURELLES[genre].length;
      e = { caps: [], vu: time, impacts: [], cx: 0, cy: 0, vise: false, balai: -10 };
      for (let i = 0; i < n; i++) e.caps.push(capVeille(time, o.id * 13 + i));
      this.etats.set(o.id, e);
    }
    return e;
  }

  /** Ruines et effondrements en cours, sous les constructions vivantes. */
  dessinerRuines(g: Ctx, x0: number, y0: number, x1: number, y1: number, time: number, cfg: CfgForts): void {
    if (this.ruines.length === 0) return;
    const r = reglagesFort(cfg.calm, cfg.reduced, cfg.lowDetail);
    for (const u of this.ruines) {
      const half = DEMI_FORT[u.genre] + 1.5;
      if (u.x < x0 - half || u.x > x1 + half || u.y < y0 - half || u.y > y1 + half) continue;
      const age = time - u.depuis;
      const ph = phaseRuine(age);
      const sp = this.lutinRuine(u.genre, cfg);
      const q = Math.floor(hache(u.id, 5) * 4);
      g.save();
      g.translate(u.x, u.y);
      g.rotate(q * Math.PI / 2);
      g.globalAlpha = ph.fini ? 1 : 0.15 + 0.85 * ph.chute;
      g.drawImage(sp.canvas, -sp.w / 2, -sp.w / 2, sp.w, sp.w);
      g.restore();
      g.globalAlpha = 1;
      if (ph.fini) continue;
      this.effondrement(g, u, age, ph.chute, ph.poussiere, r.detail, cfg);
    }
  }

  /** Construction qui s'affaisse : corps qui s'écrase, débris qui volent, poussière. */
  private effondrement(g: Ctx, u: Ruine, age: number, chute: number, dust: number, detail: boolean, cfg: CfgForts): void {
    const t = this.tint(cfg);
    const half = DEMI_FORT[u.genre];
    // le corps entier s'écrase et s'efface
    if (chute < 1) {
      const body = u.genre === 'antenne' ? null : this.lutinCorps(u.genre, this.niveaux.get(u.id) ?? 1, cfg);
      if (body !== null) {
        const k = 1 - 0.55 * chute;
        g.globalAlpha = (1 - chute) * 0.95;
        g.drawImage(body.canvas, u.x - body.w / 2, u.y + body.w / 2 - body.w * k, body.w, body.w * k);
        g.globalAlpha = 1;
      }
    }
    // débris : desssinés sans mouvement s'il faut calmer (un simple nuage fixe), sinon lancés
    if (detail && !cfg.calm && !cfg.reduced) {
      const n = u.genre === 'forteresse' ? 22 : u.genre === 'bastion' ? 15 : 9;
      const ds = choixDebris(u.id, n);
      for (let i = 0; i < ds.length; i++) {
        const d = ds[i], p = posDebris(d, age);
        if (!p.vivant && age > 1.8) continue;
        const fade = age < 1.2 ? 1 : Math.max(0, 1 - (age - 1.2) / 0.6);
        const x = u.x + p.x, y = u.y + p.y - p.h * 0.5;
        g.globalAlpha = 0.35 * fade; g.fillStyle = '#000';
        g.beginPath(); g.ellipse(u.x + p.x + 0.05, u.y + p.y + 0.06, d.taille * 0.8, d.taille * 0.45, 0, 0, TAU); g.fill();
        g.globalAlpha = fade;
        g.fillStyle = d.teinte === 0 ? t.creneau : d.teinte === 1 ? t.ruine : t.tour;
        g.strokeStyle = t.contour; g.lineWidth = 0.035;
        const s = d.taille, rot = d.rot + d.vrot * age;
        if (d.forme === 0) poly(g, x, y, [-s, -s * 0.5, s, -s * 0.5, s, s * 0.5, -s, s * 0.5], rot);
        else if (d.forme === 1) poly(g, x, y, [-s, s * 0.7, 0, -s, s, s * 0.7], rot);
        else poly(g, x, y, [-s * 0.7, -s * 0.7, s * 0.7, -s * 0.7, s * 0.7, s * 0.7, -s * 0.7, s * 0.7], rot);
        g.fill(); g.stroke();
      }
      g.globalAlpha = 1;
    }
    // poussière : bouffées qui gonflent et s'éclaircissent (une seule, fixe, en Effets réduits)
    const nbp = cfg.calm || cfg.reduced ? 1 : detail ? 9 : 4;
    for (let i = 0; i < nbp; i++) {
      const a = hache(u.id, 400 + i) * TAU, r0 = half * 0.7 * hache(u.id, 420 + i);
      const e = cfg.calm || cfg.reduced ? 0.5 : dust;
      const X = u.x + Math.cos(a) * (r0 + e * 0.9), Y = u.y + Math.sin(a) * (r0 + e * 0.9) - e * 0.8;
      g.globalAlpha = Math.max(0, 0.5 * (1 - dust) * (1 - dust * 0.4));
      g.fillStyle = '#a99a8c';
      disc(g, X, Y, half * (0.28 + 0.4 * e) * (0.7 + hache(u.id, 440 + i) * 0.5)); g.fill();
    }
    g.globalAlpha = 1;
  }

  /** Dessine une construction vivante et ses effets. `sh` : avancement du bris de bouclier (forteresse), sinon -1. */
  dessiner(g: Ctx, state: GameState, o: Outpost, ox: number, oy: number, time: number, cfg: CfgForts, sh: number): void {
    if (o.hp <= 0) return;
    const genre = genreFort(o);
    this.niveaux.set(o.id, o.level);
    const stade = stadeDegats(o.hp, o.maxHp);
    const r = reglagesFort(cfg.calm, cfg.reduced, cfg.lowDetail);
    const t = this.tint(cfg);
    const e = this.etat(o, genre, time);
    const dt = Math.max(0, Math.min(0.1, time - e.vu));
    e.vu = time;
    const half = DEMI_FORT[genre];

    // ---- corps fixe (lutin) ou antenne dessinée en direct
    g.lineCap = 'butt';
    if (genre === 'antenne') {
      drawAntenne(g, ox, oy, 1, o.level, r.anime ? time : 0);
    } else {
      const sp = this.lutinCorps(genre, o.level, cfg);
      if (sp !== null) g.drawImage(sp.canvas, ox - sp.w / 2, oy - sp.w / 2, sp.w, sp.w);
    }
    if (cfg.contour !== null && genre !== 'antenne') {
      g.strokeStyle = cfg.contour; g.lineWidth = 0.1; g.globalAlpha = 0.9;
      if (genre === 'forteresse') { disc(g, ox, oy, 2.66); g.stroke(); } else { rr(g, ox - half * 0.74, oy - half * 0.74, half * 1.48, half * 1.48, 0.3); g.stroke(); }
      g.globalAlpha = 1;
    }

    // ---- dégâts : morceaux manquants et fissures
    if (stade > 0) this.degats(g, o, genre, stade, ox, oy, t, r.detail);

    // ---- visée et tourelles
    const ts = TOURELLES[genre];
    if (ts.length > 0) {
      this.viser(state, e, genre, ox, oy);
      for (let i = 0; i < ts.length; i++) {
        if (i > 0 && genre !== 'avant-poste' && elementManquant(o.id, 30 + i, stade) && stade >= 2) continue;
        const tr = ts[i], X = ox + tr.x, Y = oy + tr.y;
        const cible = e.vise ? angleVers(X, Y, e.cx, e.cy) : capVeille(time, o.id * 13 + i);
        e.caps[i] = r.anime ? pivoter(e.caps[i], cible, dt, e.vise ? 5 : 1.6) : (e.vise ? cible : e.caps[i]);
        this.canon(g, X, Y, e.caps[i], tr, t, stade);
      }
    }

    // ---- baliste lourde (forgée contre les méga-bibittes) : fixe et visée sur la méga la plus proche, sinon braquée vers le bas
    if (o.baliste === true && (genre === 'bastion' || genre === 'forteresse') && stade < 3) this.baliste(g, state, o, genre, ox, oy, t, cfg);

    // ---- bouclier de la forteresse
    if (genre === 'forteresse') this.reacteurEtBouclier(g, ox, oy, time, !!o.shielded, sh, r.anime, t);

    // ---- drapeaux, mâts, cheminées
    this.drapeaux(g, o, genre, ox, oy, time, r.anime, stade, t, cfg);
    if (r.anime) this.cheminees(g, o, genre, ox, oy, time, stade);

    // ---- fenêtres éclairées et projecteurs
    if (cfg.nuit > 0.3 && genre !== 'forteresse') this.fenetres(g, genre, ox, oy, cfg.nuit);
    if (projecteurActif(cfg.nuit, r.anime) && stade < 3) this.projecteurs(g, o, genre, ox, oy, time, cfg.nuit);

    // ---- fumée noire, feu et sièges
    if (stade >= 2) this.fumeeNoire(g, o, ox, oy, genre, stade, time, r.anime, r.detail);
    if (stade === 3) this.flammes(g, o, ox, oy, genre, time, r.anime);
    this.siege(g, state, o, e, genre, ox, oy, time, r.anime);
  }

  /** Baliste lourde : affût rond, long fût chargé d'un trait, deux arcs en travers. Un liseré clair en daltonisme et contraste élevé. */
  private baliste(g: Ctx, state: GameState, o: Outpost, genre: GenreFort, ox: number, oy: number, t: Teinte, cfg: CfgForts): void {
    const X = ox, Y = oy + (genre === 'forteresse' ? 1.55 : 0.98);
    const m = plusProche(X, Y, 24, state.creatures.values(), (k) => CREATURES[k.type].mega !== true || k.hp <= 0);
    const ang = m !== null ? angleVers(X, Y, m.x, m.y) : Math.PI / 2;
    const c = Math.cos(ang), s = Math.sin(ang);
    const vif = cfg.mode === 'normales' ? '#f0c878' : t.tourClair;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // arcs en travers du fût
    g.strokeStyle = t.contour; g.lineWidth = 0.17;
    g.beginPath(); g.moveTo(X - s * 0.62 + c * 0.1, Y + c * 0.62 + s * 0.1); g.lineTo(X + c * 0.38, Y + s * 0.38); g.lineTo(X + s * 0.62 + c * 0.1, Y - c * 0.62 + s * 0.1); g.stroke();
    g.strokeStyle = vif; g.lineWidth = 0.08;
    g.beginPath(); g.moveTo(X - s * 0.62 + c * 0.1, Y + c * 0.62 + s * 0.1); g.lineTo(X + c * 0.38, Y + s * 0.38); g.lineTo(X + s * 0.62 + c * 0.1, Y - c * 0.62 + s * 0.1); g.stroke();
    // fût et trait
    g.lineCap = 'butt';
    g.strokeStyle = t.contour; g.lineWidth = 0.34;
    g.beginPath(); g.moveTo(X - c * 0.3, Y - s * 0.3); g.lineTo(X + c * 1.7, Y + s * 1.7); g.stroke();
    g.strokeStyle = t.canon; g.lineWidth = 0.2;
    g.beginPath(); g.moveTo(X - c * 0.3, Y - s * 0.3); g.lineTo(X + c * 1.7, Y + s * 1.7); g.stroke();
    g.fillStyle = vif; g.strokeStyle = t.contour; g.lineWidth = 0.04;
    g.beginPath(); g.moveTo(X + c * 2.1, Y + s * 2.1); g.lineTo(X + c * 1.7 - s * 0.14, Y + s * 1.7 + c * 0.14); g.lineTo(X + c * 1.7 + s * 0.14, Y + s * 1.7 - c * 0.14); g.closePath(); g.fill(); g.stroke();
    // affût
    g.fillStyle = t.tourClair; g.strokeStyle = t.contour; g.lineWidth = 0.06;
    disc(g, X, Y, 0.3); g.fill(); g.stroke();
    g.fillStyle = vif; disc(g, X, Y, 0.12); g.fill();
  }

  private canon(g: Ctx, x: number, y: number, ang: number, tr: Tourelle, t: Teinte, stade: StadeDegats): void {
    const c = Math.cos(ang), s = Math.sin(ang);
    g.lineCap = 'butt';
    // un canon du donjon est tordu aux stades avancés
    const n = tr.dbl && stade < 2 ? 2 : 1;
    const ex = x + c * tr.len, ey = y + s * tr.len;
    // contour puis fût en deux traits : un seul tracé par couche pour tous les canons de la tourelle
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? t.contour : t.canon;
      g.lineWidth = pass === 0 ? tr.w * 2 + 0.07 : tr.w * 2;
      g.beginPath();
      for (let k = 0; k < n; k++) {
        const off = n === 2 ? (k === 0 ? 0.12 : -0.12) : 0;
        g.moveTo(x - s * off + c * 0.1, y + c * off + s * 0.1); g.lineTo(ex - s * off, ey + c * off);
      }
      g.stroke();
    }
    if (tr.dbl) {
      g.fillStyle = t.tourClair; g.strokeStyle = t.contour; g.lineWidth = 0.05;
      disc(g, x, y, 0.2); g.fill(); g.stroke();
      g.fillStyle = t.coeur; disc(g, x, y, 0.09); g.fill();
    }
  }

  private viser(state: GameState, e: EtatFort, genre: GenreFort, ox: number, oy: number): void {
    // tir en cours : le premier trait d'origine proche
    let tir: Fx | null = null;
    const half = DEMI_FORT[genre] + 1;
    for (const f of state.fx) {
      if (f.humain && f.kind === 'tir' && Math.abs(f.x1 - ox) <= half && Math.abs(f.y1 - oy) <= half) { tir = f; break; }
    }
    if (tir !== null) { e.cx = tir.x2; e.cy = tir.y2; e.vise = true; e.balai = this.frame; return; }
    // sinon la créature la plus proche, rafraîchie quelques fois par seconde
    if (this.frame - e.balai < 10) return;
    e.balai = this.frame;
    const c = plusProche(ox, oy, 12, state.creatures.values(), (k) => k.burrow === true || k.hp <= 0);
    if (c === null) { e.vise = false; return; }
    e.cx = c.x; e.cy = c.y; e.vise = true;
  }

  private degats(g: Ctx, o: Outpost, genre: GenreFort, stade: StadeDegats, ox: number, oy: number, t: Teinte, detail: boolean): void {
    g.lineJoin = 'round';
    // morceaux manquants : créneaux emportés, tours écroulées
    if (genre === 'bastion') {
      g.fillStyle = t.mur2;
      for (let i = 0; i < CRENEAUX_BASTION.length; i++) {
        if (!elementManquant(o.id, i, stade)) continue;
        const c = CRENEAUX_BASTION[i];
        g.fillStyle = t.mur; g.fillRect(ox + c[0] - 0.03, oy + c[1] - 0.03, c[2] + 0.06, c[3] + 0.06);
        g.fillStyle = t.ruineClair; g.fillRect(ox + c[0] + 0.04, oy + c[1] + c[3] * 0.4, c[2] * 0.5, c[3] * 0.4);
      }
    }
    const tours: [number, number, number][] = [];
    if (genre === 'bastion') for (let i = 0; i < 4; i++) tours.push([COINS[i][0] * 1.5, COINS[i][1] * 1.5, 0.52]);
    else if (genre === 'avant-poste') for (let i = 0; i < 4; i++) tours.push([COINS[i][0] * 1.15, COINS[i][1] * 1.15, 0.36]);
    else if (genre === 'forteresse') for (let i = 0; i < 8; i++) tours.push([Math.cos(TAU / 16 + (i * TAU) / 8) * 2.5, Math.sin(TAU / 16 + (i * TAU) / 8) * 2.5, 0.58]);
    for (let i = 0; i < tours.length; i++) {
      if (stade < 2 || !elementManquant(o.id, 30 + (genre === 'bastion' ? i + 1 : i), stade)) continue;
      const [tx, ty, rad] = tours[i], X = ox + tx, Y = oy + ty;
      g.fillStyle = t.ruine; g.strokeStyle = t.contour; g.lineWidth = 0.06;
      poly(g, X, Y, [-rad, -rad * 0.3, -rad * 0.3, -rad, rad * 0.5, -rad * 0.8, rad, rad * 0.1, rad * 0.4, rad, -rad * 0.6, rad * 0.8], hache(o.id, 70 + i) * TAU); g.fill(); g.stroke();
      g.fillStyle = t.ruineClair;
      g.fillRect(X - rad * 0.4, Y - rad * 0.15, rad * 0.5, rad * 0.25);
      g.fillStyle = 'rgba(10,8,12,0.55)'; disc(g, X + 0.05, Y + 0.05, rad * 0.4); g.fill();
    }
    // fissures
    const fs = fissures(o.id, stade), k = CORPS[genre];
    if (fs.length === 0) return;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(6,10,20,0.85)'; g.lineWidth = detail ? 0.055 : 0.08;
    g.beginPath();
    for (const f of fs) {
      g.moveTo(ox + f.pts[0] * k, oy + f.pts[1] * k);
      for (let i = 2; i < f.pts.length; i += 2) g.lineTo(ox + f.pts[i] * k, oy + f.pts[i + 1] * k);
    }
    g.stroke();
    if (detail) {
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 0.02;
      g.beginPath();
      for (const f of fs) {
        g.moveTo(ox + f.pts[0] * k + 0.04, oy + f.pts[1] * k + 0.04);
        for (let i = 2; i < f.pts.length; i += 2) g.lineTo(ox + f.pts[i] * k + 0.04, oy + f.pts[i + 1] * k + 0.04);
      }
      g.stroke();
    }
    g.lineCap = 'butt';
  }

  private drapeaux(g: Ctx, o: Outpost, genre: GenreFort, ox: number, oy: number, time: number, anime: boolean, stade: StadeDegats, t: Teinte, cfg: CfgForts): void {
    const mats = DRAPEAUX[genre];
    for (let i = 0; i < mats.length; i++) {
      // un drapeau déchiré ou emporté aux stades avancés
      if (stade >= 3 && i === 1) continue;
      const [fx, fy, h] = mats[i], X = ox + fx, Y = oy + fy;
      g.strokeStyle = t.contour; g.lineWidth = 0.07; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - h); g.stroke();
      const w = 0.62 * (stade >= 2 ? 0.7 : 1), fl = 0.34;
      const ph = anime ? time * 3.2 + i * 1.7 + hache(o.id, 1) * 3 : 0;
      g.fillStyle = cfg.mode === 'contraste' ? '#ffffff' : t.accent;
      g.strokeStyle = t.contour; g.lineWidth = 0.035;
      g.beginPath(); g.moveTo(X, Y - h);
      const n = 3;
      for (let k = 1; k <= n; k++) g.lineTo(X + (w * k) / n, Y - h + Math.sin(ph - k * 1.1) * 0.06 * k);
      for (let k = n; k >= 1; k--) g.lineTo(X + (w * k) / n, Y - h + fl * (stade >= 2 && k === n ? 0.6 : 1) + Math.sin(ph - k * 1.1) * 0.06 * k);
      g.lineTo(X, Y - h + fl); g.closePath(); g.fill();
    }
    if (genre === 'avant-poste') {
      // feu de l'antenne : clignote
      const on = anime ? Math.sin(time * 4 + o.id) > 0 : true;
      g.fillStyle = on ? '#ff4a3c' : '#6a2a2a'; disc(g, ox + 0.82, oy - 1.27, 0.09); g.fill();
    }
  }

  private cheminees(g: Ctx, o: Outpost, genre: GenreFort, ox: number, oy: number, time: number, stade: StadeDegats): void {
    const list = CHEMINEES[genre];
    if (list.length === 0 || stade >= 3) return;
    for (let c = 0; c < list.length; c++) {
      const [cx, cy] = list[c];
      for (let j = 0; j < 2; j++) {
        const p = (time * 0.35 + j / 3 + hache(o.id, c * 5 + j)) % 1;
        const X = ox + cx + Math.sin(p * 5 + j) * 0.12 + p * 0.35, Y = oy + cy - p * 1.5;
        g.globalAlpha = 0.5 * (1 - p) * (p < 0.12 ? p / 0.12 : 1);
        g.fillStyle = '#d7dde8';
        disc(g, X, Y, 0.09 + p * 0.22); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  private fenetres(g: Ctx, genre: GenreFort, ox: number, oy: number, nuit: number): void {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,200,110,' + (0.7 * Math.min(1, (nuit - 0.3) / 0.4)).toFixed(2) + ')';
    for (const [x, y] of FENETRES[genre]) g.fillRect(ox + x - 0.07, oy + y - 0.05, 0.14, 0.1);
    g.restore();
  }

  private projecteurs(g: Ctx, o: Outpost, genre: GenreFort, ox: number, oy: number, time: number, nuit: number): void {
    const list = PROJECTEURS[genre];
    if (list.length === 0) return;
    const f = forceProjecteur(nuit);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < list.length; i++) {
      const [px, py, len] = list[i];
      const cap = capProjecteur(time, o.id * 7 + i);
      const X = ox + px, Y = oy + py, w = 0.2;
      g.fillStyle = 'rgba(255,244,200,' + (0.1 * f).toFixed(3) + ')';
      g.beginPath(); g.moveTo(X, Y);
      g.lineTo(X + Math.cos(cap - w) * len, Y + Math.sin(cap - w) * len);
      g.arc(X, Y, len, cap - w, cap + w);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,250,225,' + (0.12 * f).toFixed(3) + ')';
      g.beginPath(); g.moveTo(X, Y);
      g.lineTo(X + Math.cos(cap - w * 0.45) * len * 0.8, Y + Math.sin(cap - w * 0.45) * len * 0.8);
      g.arc(X, Y, len * 0.8, cap - w * 0.45, cap + w * 0.45);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,250,225,' + (0.8 * f).toFixed(2) + ')';
      disc(g, X, Y, 0.1); g.fill();
    }
    g.restore();
  }

  private fumeeNoire(g: Ctx, o: Outpost, ox: number, oy: number, genre: GenreFort, stade: StadeDegats, time: number, anime: boolean, detail: boolean): void {
    const n = bouffeesFumee(stade), k = CORPS[genre];
    for (let s = 0; s < 2; s++) {
      const sx = ox + (hache(o.id, 500 + s) - 0.5) * k * 1.2, sy = oy + (hache(o.id, 520 + s) - 0.5) * k * 0.8;
      for (let j = 0; j < n; j++) {
        const p = anime ? (time * 0.28 + j / n + hache(o.id, 540 + s * 7 + j)) % 1 : (j + 0.5) / n;
        const X = sx + Math.sin(p * 4 + j + s) * 0.16 + p * 0.45, Y = sy - 0.2 - p * 2.1;
        g.globalAlpha = (detail ? 0.62 : 0.5) * (1 - p) * (p < 0.1 ? p / 0.1 : 1);
        g.fillStyle = stade === 3 ? '#0c0a0c' : '#1d1b20';
        disc(g, X, Y, 0.16 + p * 0.38); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  private flammes(g: Ctx, o: Outpost, ox: number, oy: number, genre: GenreFort, time: number, anime: boolean): void {
    const k = CORPS[genre], n = genre === 'forteresse' ? 3 : 2;
    g.save();
    for (let i = 0; i < n; i++) {
      const X = ox + (hache(o.id, 600 + i) - 0.5) * k * 1.3, Y = oy + (hache(o.id, 620 + i) - 0.5) * k * 1.0 + 0.2;
      const s = genre === 'forteresse' ? 0.42 : genre === 'bastion' ? 0.34 : 0.28;
      const f = anime ? 1 + Math.sin(time * 9 + i * 2.1) * 0.2 : 1;
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(255,120,40,0.18)'; disc(g, X, Y - s, s * 2.3); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#ff6a1c';
      g.beginPath(); g.moveTo(X - s * 0.6, Y); g.quadraticCurveTo(X - s * 0.6, Y - s * 1.2 * f, X + Math.sin(time * 6 + i) * 0.04 * (anime ? 1 : 0), Y - s * 2.1 * f);
      g.quadraticCurveTo(X + s * 0.6, Y - s * 1.2 * f, X + s * 0.6, Y); g.closePath(); g.fill();
      g.fillStyle = '#ffd34a';
      g.beginPath(); g.moveTo(X - s * 0.3, Y); g.quadraticCurveTo(X - s * 0.3, Y - s * 0.7 * f, X, Y - s * 1.3 * f); g.quadraticCurveTo(X + s * 0.3, Y - s * 0.7 * f, X + s * 0.3, Y); g.closePath(); g.fill();
    }
    g.restore();
  }

  /** Siège : repère les impacts d'acide (et morsures) sur les murs, puis les fait grésiller. */
  private siege(g: Ctx, state: GameState, o: Outpost, e: EtatFort, genre: GenreFort, ox: number, oy: number, time: number, anime: boolean): void {
    const half = DEMI_FORT[genre] - 0.5;
    for (const f of state.fx) {
      if (f.humain || (f.kind !== 'acide' && f.kind !== 'morsure') || this.fxVus.has(f)) continue;
      if (!impactSurFort(ox, oy, half, f.x2, f.y2)) continue;
      this.fxVus.add(f);
      if (e.impacts.length >= 7) e.impacts.shift();
      e.impacts.push({ x: f.x2, y: f.y2, t: time, graine: Math.floor(hache(o.id, e.impacts.length + Math.floor(time * 10)) * 1000) });
    }
    if (e.impacts.length === 0) return;
    let w = 0;
    for (let i = 0; i < e.impacts.length; i++) {
      const im = e.impacts[i], age = time - im.t;
      if (age >= DUREE_GRESILLEMENT) continue;
      e.impacts[w++] = im;
      const k = age / DUREE_GRESILLEMENT, a = 1 - k;
      // flaque d'acide sur le mur qui rétrécit
      g.fillStyle = 'rgba(140,225,50,' + (0.6 * a).toFixed(2) + ')';
      g.beginPath(); g.ellipse(im.x, im.y, 0.34 * (1 - k * 0.3), 0.26 * (1 - k * 0.3), 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(225,255,150,' + (0.7 * a).toFixed(2) + ')';
      disc(g, im.x - 0.07, im.y - 0.05, 0.1 * a + 0.03); g.fill();
      if (!anime) continue;
      // bulles qui grésillent et vapeur qui monte
      for (let b = 0; b < 3; b++) {
        const p = (k * 1.6 + b / 3 + hache(im.graine, b)) % 1;
        const bx = im.x + (hache(im.graine, 10 + b) - 0.5) * 0.5, by = im.y - p * 0.55;
        g.strokeStyle = 'rgba(215,255,120,' + (0.8 * a * (1 - p)).toFixed(2) + ')'; g.lineWidth = 0.03;
        disc(g, bx, by, 0.04 + p * 0.06); g.stroke();
      }
      g.fillStyle = 'rgba(210,235,190,' + (0.35 * a).toFixed(2) + ')';
      disc(g, im.x + Math.sin(time * 7 + im.graine) * 0.05, im.y - 0.2 - k * 0.7, 0.1 + k * 0.2); g.fill();
    }
    e.impacts.length = w;
  }

  private reacteurEtBouclier(g: Ctx, ox: number, oy: number, time: number, shield: boolean, shatter: number, anime: boolean, t: Teinte): void {
    const p = anime ? 0.6 + Math.sin(time * 3) * 0.4 : 0.8;
    g.fillStyle = shield ? 'rgba(120,' + (200 + (p * 55 | 0)) + ',255,1)' : 'rgba(255,' + (100 + (p * 70 | 0)) + ',60,1)';
    disc(g, ox, oy, 0.4 + p * 0.06); g.fill();
    g.fillStyle = '#ffffff'; disc(g, ox, oy, 0.15); g.fill();
    void t;
    const DR = 3.5;
    if (shield) {
      const pulse = anime ? 0.5 + Math.sin(time * 2) * 0.5 : 0.5;
      g.fillStyle = 'rgba(110,210,255,' + (0.1 + pulse * 0.05) + ')';
      disc(g, ox, oy, DR); g.fill();
      g.strokeStyle = 'rgba(170,235,255,' + (0.55 + pulse * 0.35) + ')'; g.lineWidth = 0.1;
      disc(g, ox, oy, DR); g.stroke();
      if (!anime) return;
      g.strokeStyle = 'rgba(170,235,255,0.3)'; g.lineWidth = 0.05;
      for (let i = 0; i < 6; i++) {
        const a = time * 0.25 + (i * TAU) / 6;
        g.beginPath(); g.arc(ox, oy, DR * 0.72, a, a + 0.6); g.stroke();
        g.beginPath(); g.arc(ox, oy, DR * 0.44, -a, -a + 0.8); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.09; g.lineCap = 'round';
      g.beginPath(); g.arc(ox, oy, DR * 0.9, time * 0.6, time * 0.6 + 0.5); g.stroke();
      g.lineCap = 'butt';
    } else if (shatter >= 0 && shatter < 1) {
      g.strokeStyle = 'rgba(190,240,255,' + (1 - shatter) + ')'; g.lineWidth = 0.16 * (1 - shatter) + 0.03;
      for (let i = 0; i < 14; i++) {
        const a = (i * TAU) / 14 + (i % 3) * 0.2, r = DR * (1 + shatter * (0.5 + (i % 4) * 0.2));
        g.beginPath(); g.arc(ox, oy, r, a, a + 0.28 * (1 - shatter * 0.5)); g.stroke();
      }
    }
  }
}

/** Durée d'effondrement exposée pour le renderer (et les tests de cohérence). */
export const EFFONDREMENT_S = DUREE_EFFONDREMENT;
