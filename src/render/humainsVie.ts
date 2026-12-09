/**
 * Vie des humains à l'écran, fonctions pures (sans canvas, sans Math.random) : variations individuelles
 * déterministes par identifiant (taille, teinte de l'uniforme, casque), suspension du camion, flash et recul
 * quand une unité est touchée, douilles éjectées par les fusils. Le renderer les pose ; les tests de
 * tests/render/humainsVie.test.ts les vérifient. Rien ici ne touche la simulation.
 */
import type { HumanId } from '../sim/types';
import { estBoss } from '../content/content';

const TAU = Math.PI * 2;

/** Hachage entier 32 bits (finaliseur de murmur) : même identifiant, même résultat, sur toutes les machines. */
export function hash32(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// ------------------------------------------------------------------ variations individuelles
export interface Variante {
  /** facteur de taille du lutin (autour de 1) */
  echelle: number;
  /** 0 : couleur de base, 1 : uniforme plus sombre, 2 : plus clair */
  teinte: 0 | 1 | 2;
  /** vrai : casque dessiné sur la tête (fantassins qui en ont l'emplacement) */
  casque: boolean;
}
export const VARIANTE_NEUTRE: Variante = { echelle: 1, teinte: 0, casque: false };

const FANTASSINS: ReadonlySet<HumanId> = new Set<HumanId>(['soldat', 'eclaireur', 'incinerateur', 'sapeur', 'artilleur', 'lancefilets', 'chasseur', 'lanceflammes', 'brouilleur']);
/** types dont la tête a la place d'un casque dans le dessin */
const A_CASQUE: ReadonlySet<HumanId> = new Set<HumanId>(['soldat', 'eclaireur', 'sapeur']);

/** Écart de taille (en plus ou en moins) par famille ; 0 : pas de variation (boss, titan, volants). */
function ecartTaille(type: HumanId): number {
  if (FANTASSINS.has(type)) return 0.07;
  if (type === 'renifleur' || type === 'marcheur') return 0.04;
  if (type === 'camion') return 0.03;
  return 0;
}

/**
 * Variation individuelle de l'unité `id` : taille, teinte, casque, tirés d'un hachage de l'identifiant
 * (jamais du hasard : l'unité garde son allure d'une session à l'autre). Les types sans variation rendent VARIANTE_NEUTRE.
 */
export function varianteHumain(id: number, type: HumanId): Variante {
  const e = ecartTaille(type);
  if (e === 0) return VARIANTE_NEUTRE;
  const h = hash32(id * 7919 + 13);
  const echelle = 1 + (((h & 1023) / 1023) * 2 - 1) * e;
  const r = (h >>> 10) & 255;
  const teinte = r < 128 ? 0 : r < 192 ? 1 : 2;
  const casque = A_CASQUE.has(type) && ((h >>> 18) & 255) < 90;
  return { echelle, teinte, casque };
}

const memoTeinte = new Map<string, string>();
/** Couleur #rrggbb de l'uniforme pour la teinte t (0 : inchangée, 1 : plus sombre, 2 : plus claire), mémorisée. Toute autre chaîne passe telle quelle. */
export function couleurVariante(col: string, t: number): string {
  if (t === 0 || col.length !== 7 || col.charCodeAt(0) !== 35) return col;
  const key = col + t;
  let v = memoTeinte.get(key);
  if (v === undefined) {
    if (memoTeinte.size > 300) memoTeinte.clear();
    const n = parseInt(col.slice(1), 16);
    const k = t === 1 ? -0.2 : 0.16;
    const f = (c: number): string => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k)))).toString(16).padStart(2, '0');
    v = '#' + f((n >> 16) & 255) + f((n >> 8) & 255) + f(n & 255);
    memoTeinte.set(key, v);
  }
  return v;
}

// ------------------------------------------------------------------ suspension du camion
export interface Suspension { dy: number; rot: number }
/**
 * Rebond et roulis de la suspension du camion, calés sur la distance parcourue (`phase` en cycles de roue) donc
 * sur la vitesse réelle : cahots irréguliers (deux fréquences) qui s'éteignent à l'arrêt. Amplitude en tuiles et radians.
 */
export function suspensionCamion(phase: number, v: number): Suspension {
  const k = Math.min(1, Math.max(0, v) / 0.6);
  if (k === 0) return { dy: 0, rot: 0 };
  const a = phase * TAU;
  return {
    dy: -0.018 * k * (0.55 + 0.45 * Math.sin(a * 0.31 + 0.7)) * (0.6 + 0.4 * Math.sin(a * 0.83)) - 0.006 * k,
    rot: 0.022 * k * Math.sin(a * 0.23 + 1.1),
  };
}

// ------------------------------------------------------------------ coup reçu
/** Durée (s) du flash et du recul d'une unité touchée. */
export const DUREE_TOUCHE = 0.18;
/** Intensité 1 puis 0 après un coup d'il y a `age` secondes. */
export function courbeTouche(age: number): number {
  if (!(age >= 0) || age >= DUREE_TOUCHE) return 0;
  const u = 1 - age / DUREE_TOUCHE;
  return u * u;
}
/** Vrai si le type peut clignoter et reculer sous les coups : pas les boss ni le titan (touchés sans cesse). */
export function reagitAuxCoups(type: HumanId): boolean {
  return !estBoss(type) && type !== 'titan';
}
/** Recul (tuiles) d'une unité touchée à intensité k, selon son gabarit. */
export function reculTouche(type: HumanId, k: number): number {
  return k * (type === 'marcheur' || type === 'camion' ? 0.05 : 0.07);
}

// ------------------------------------------------------------------ douilles
export const DUREE_DOUILLE = 0.9;
/** types qui éjectent des douilles : les armes légères */
export function ejecteDouilles(type: HumanId): boolean { return type === 'soldat' || type === 'eclaireur'; }

export interface Douille { actif: boolean; x: number; y: number; vx: number; vy: number; rot: number; vrot: number; t0: number }

/** Lance la douille d : part du côté droit de l'arme (cap `ang`), vitesse et rotation tirées de `graine`. */
export function lancerDouille(d: Douille, x: number, y: number, ang: number, graine: number, t0: number): void {
  const h = hash32(graine);
  const v = 1.1 + (h & 255) / 255 * 0.9;
  const dir = ang + Math.PI / 2 + (((h >>> 8) & 255) / 255 - 0.5) * 0.9;
  d.actif = true;
  d.x = x + Math.cos(ang) * 0.18; d.y = y + Math.sin(ang) * 0.18;
  d.vx = Math.cos(dir) * v; d.vy = Math.sin(dir) * v;
  d.rot = ((h >>> 16) & 255) / 255 * TAU; d.vrot = (((h >>> 24) & 15) / 15 - 0.5) * 30;
  d.t0 = t0;
}

/** Distance parcourue après `age` secondes avec frottement au sol : position = départ + vitesse * avanceDouille(age). */
export function avanceDouille(age: number): number { return age <= 0 ? 0 : (1 - Math.exp(-5 * age)) / 5; }
/** Opacité : pleine, puis fondu sur le dernier tiers. */
export function opaciteDouille(age: number): number {
  if (!(age >= 0) || age >= DUREE_DOUILLE) return 0;
  return age < DUREE_DOUILLE * 0.65 ? 1 : 1 - (age - DUREE_DOUILLE * 0.65) / (DUREE_DOUILLE * 0.35);
}

/** Couleur d'une douille selon le style : laiton, éclat clair en Néon, encre brune en Encre. */
export function couleurDouille(style: string): string {
  return style === 'neon' ? '#ffe9a8' : style === 'encre' ? '#2a1d10' : '#d9b45a';
}

// ------------------------------------------------------------------ poussière des machines
/** Échelle de la poussière soulevée derrière une machine qui roule ou marche (0 : aucune). */
export function echellePoussiere(type: HumanId): number {
  switch (type) {
    case 'camion': return 1;
    case 'marcheur': return 1.3;
    case 'titan': return 2;
    case 'mecha': return 3.2;
    case 'rouleau': return 2.6;
    case 'moissonneuse': return 2.2;
    case 'phare': return 2;
    case 'pompe': return 2.2;
    case 'regie': return 2.2;
    case 'portique': return 2.4;
    case 'excavatrice': return 2.4;
    default: return 0;
  }
}
