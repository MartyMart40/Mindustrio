/**
 * Croissance organique des organes : pendant la pousse l'organe bourgeonne (il enfle par à-coups, comme
 * une chair qui se gonfle, pendant que de fines veines s'étirent autour de lui) ; à la fin il fait un
 * rebond élastique (étirement puis tassement). Calcul pur : aucun canvas, aucun état de simulation, aucun
 * hasard (les veines viennent d'un hash de l'identifiant de l'organe).
 *
 * Niveaux : Basse = l'ancien dessin (échelle linéaire) ; Moyenne = bourgeon et rebond ; Haute = en plus les
 * veines qui s'étirent ; Effets réduits = échelle linéaire sans pulsation ni rebond.
 */
import { hash01 } from './ombresNuages';

export type NiveauBourgeon = 'ancien' | 'fixe' | 'bourgeon' | 'complet';

export function niveauBourgeon(qualite: 'basse' | 'moyenne' | 'haute', calme: boolean): NiveauBourgeon {
  if (calme) return 'fixe';
  return qualite === 'basse' ? 'ancien' : qualite === 'moyenne' ? 'bourgeon' : 'complet';
}

/** durée du rebond de fin de pousse (secondes) */
export const DUREE_REBOND = 0.6;
/** nombre de veines autour d'un organe qui bourgeonne */
export const NB_VEINES = 5;

function borne(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }

/** Échelle d'un organe en pousse, f de 0 (posé) à 1 (achevé) : 0,55 -> 1, avec un léger dépassement qui se résorbe. */
export function echelleBourgeon(f: number, temps: number, id: number, niveau: NiveauBourgeon): number {
  const u = borne(Number.isFinite(f) ? f : 0, 0, 1);
  const lin = 0.55 + u * 0.45;
  if (niveau === 'ancien' || niveau === 'fixe') return lin;
  // enflement par à-coups : un cœur qui bat, de plus en plus vite et de moins en moins fort quand la pousse approche de sa fin
  const rythme = 3.2 + u * 5.5, phase = hash01(id, 0, 21) * 6.2832;
  const batt = Math.max(0, Math.sin(temps * rythme + phase));
  const pouls = batt * batt * 0.07 * (1 - u * 0.7);
  return lin * (1 + pouls);
}

/** Opacité d'un organe en pousse : de 0,45 à 0,85 (comme avant). */
export function opaciteBourgeon(f: number): number {
  return 0.45 + borne(Number.isFinite(f) ? f : 0, 0, 1) * 0.4;
}

/**
 * Rebond à la fin de la pousse, `age` secondes après l'achèvement : multiplicateur d'échelle autour de 1,
 * qui vaut 1 au départ (raccord avec la pousse) et 1 après DUREE_REBOND.
 * Étirement d'abord, puis un tassement, puis un dernier soubresaut minuscule.
 */
export function rebondFin(age: number): number {
  if (!(age > 0) || age >= DUREE_REBOND) return 1;
  const a = age / DUREE_REBOND;
  return 1 + 0.2 * Math.exp(-5.5 * a) * Math.sin(a * 17);
}

/** Vrai tant que le rebond dure (pour le garder en mémoire). */
export function rebondEnCours(age: number): boolean { return age >= 0 && age < DUREE_REBOND; }

export interface Veine {
  /** angle de départ et courbure (radians) */
  ang: number; courbe: number;
  /** longueur finale en tuiles */
  long: number;
}

/** Veine k (0 à NB_VEINES - 1) d'un organe : répartition régulière, dérangée par le hash de l'identifiant. */
export function veine(id: number, k: number, out: Veine): Veine {
  out.ang = (k / NB_VEINES) * Math.PI * 2 + (hash01(id, k, 31) - 0.5) * 0.9;
  out.courbe = (hash01(id, k, 32) - 0.5) * 1.3;
  out.long = 0.3 + 0.22 * hash01(id, k, 33);
  return out;
}

/** Part de la longueur d'une veine déjà sortie, à l'avancement f : elles s'étirent dans la première moitié de la pousse, puis se résorbent. */
export function sortieVeine(f: number): number {
  const u = borne(Number.isFinite(f) ? f : 0, 0, 1);
  if (u < 0.55) { const t = u / 0.55; return 1 - (1 - t) * (1 - t); }
  return Math.max(0, 1 - (u - 0.55) / 0.45);
}

// ------------------------------------------------------------------ éclatement à la destruction

export interface Eclat {
  /** direction en radians et vitesse en tuiles par seconde */
  ang: number; vit: number;
  /** demi-taille du morceau en tuiles */
  taille: number;
  /** 0 : couleur de l'organe, 1 : chair sombre */
  teinte: number;
}

/** Nombre de morceaux projetés selon la qualité (0 : rien). */
export function nbEclats(niveau: NiveauBourgeon, violent: boolean): number {
  if (niveau === 'ancien') return 0;
  if (niveau === 'fixe') return violent ? 4 : 0;
  const base = niveau === 'complet' ? 10 : 6;
  return violent ? base : Math.ceil(base / 2);
}

/** Morceau k de l'organe `id` détruit : angles bien répartis, vitesses et tailles variées, sans hasard. */
export function eclat(id: number, k: number, n: number, out: Eclat): Eclat {
  out.ang = (k / Math.max(1, n)) * Math.PI * 2 + (hash01(id, k, 41) - 0.5) * 0.8;
  out.vit = 1.4 + 2.4 * hash01(id, k, 42);
  out.taille = 0.05 + 0.07 * hash01(id, k, 43);
  out.teinte = hash01(id, k, 44) < 0.3 ? 1 : 0;
  return out;
}
