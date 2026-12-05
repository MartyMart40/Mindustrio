/**
 * Orage : courbes et tracés purs (sans canvas) de l'éclair, du flash, des étincelles et de la brûlure.
 * Ciel (ciel.ts) les dessine ; les tests vérifient ces fonctions. Les durées sont en secondes d'horloge
 * (le jeu en pause ne fige donc jamais un flash).
 */
import { hash2 } from '../sim/rng';

/** Durée de l'éclair visible, du flash et des étincelles, puis de la brûlure au sol (secondes). */
export const ECLAIR_S = 0.45;
export const FLASH_S = 0.5;
export const FLASH_DOUX_S = 1.4;
export const BRULURE_S = 5;
/** Opacité maximale du flash plein écran, normal puis en mode doux (Effets réduits, prefers-reduced-motion). */
export const FLASH_MAX = 0.3;
export const FLASH_DOUX_MAX = 0.07;
/** Opacité maximale du voile sombre de l'orage (plein effet), et réduction en mode doux. */
export const ORAGE_ALPHA = 0.42;
export const ORAGE_DOUX = 0.75;
/** Nombre maximal de segments d'un tracé (tronc et branches) : le tampon est alloué une fois. */
export const TRACE_CAP = 80;
/** Nombre d'étincelles de l'impact. */
export const ETINCELLES = 9;

const PX = new Float32Array(17), PY = new Float32Array(17);
const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Opacité du voile sombre : suit la force de l'épisode (ou l'annonce, plus faible). */
export function alphaOrage(force: number, avant: number, doux: boolean): number {
  const f = force > 0 ? clamp01(force) : clamp01(avant) * 0.5;
  return ORAGE_ALPHA * f * (doux ? ORAGE_DOUX : 1);
}

/**
 * Éclat du tracé (0 à 1) à l'âge `age` (s). Normal : deux pulsations, comme un vrai éclair. Doux : une seule
 * montée et descente lisse, sans aucun clignotement.
 */
export function eclatEclair(age: number, doux: boolean): number {
  if (!(age >= 0) || age >= ECLAIR_S) return 0;
  if (doux) return Math.sin(Math.PI * age / ECLAIR_S) * 0.8;
  if (age < 0.07) return 1;
  if (age < 0.13) return 0.35;
  if (age < 0.2) return 0.9;
  return Math.max(0, 1 - (age - 0.2) / (ECLAIR_S - 0.2)) * 0.6;
}

/**
 * Opacité du flash plein écran à l'âge `age` (s). Normal : brève pointe puis retombée douce (jamais un à-coup
 * noir et blanc). Doux : léger éclaircissement qui monte et redescend lentement, une seule bosse.
 */
export function flashEcran(age: number, doux: boolean): number {
  if (!(age >= 0)) return 0;
  if (doux) {
    if (age >= FLASH_DOUX_S) return 0;
    const t = age / FLASH_DOUX_S;
    return FLASH_DOUX_MAX * Math.sin(Math.PI * t) ** 2;
  }
  if (age >= FLASH_S) return 0;
  const mont = Math.min(1, age / 0.03);
  const t = age / FLASH_S;
  return FLASH_MAX * mont * (1 - t) * (1 - t);
}

/** Opacité de la brûlure au sol à l'âge `age` (s) : sombre d'abord, elle s'estompe lentement. */
export function brulure(age: number): number {
  if (!(age >= 0) || age >= BRULURE_S) return 0;
  const t = age / BRULURE_S;
  return 0.65 * (1 - t) * (1 - t * 0.3);
}

/**
 * Tracé d'un éclair du point (x0, y0) au point (x1, y1) : un tronc brisé en `pas` morceaux dont les écarts viennent
 * d'un hachage de la graine `n` (le même éclair se retrace toujours à l'identique), et des branches qui en partent.
 * Écrit dans `out` (x1, y1, x2, y2, largeur relative 0 à 1, quatre puis un nombre par segment : stride 5)
 * et renvoie le nombre de segments (au plus TRACE_CAP).
 */
export function traceEclair(n: number, x0: number, y0: number, x1: number, y1: number, out: Float32Array): number {
  const cap = Math.min(TRACE_CAP, Math.floor(out.length / 5));
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len; // normale du tronc
  const pas = Math.max(6, Math.min(16, Math.round(len / 38)));
  const amp = len / pas * 0.55;
  let k = 0;
  const px = PX, py = PY;
  let ax = x0, ay = y0;
  px[0] = x0; py[0] = y0;
  for (let i = 1; i <= pas; i++) {
    const t = i / pas;
    const j = i === pas ? 0 : (hash2(n, i, 7) - 0.5) * 2 * amp;
    const bx = x0 + dx * t + nx * j, by = y0 + dy * t + ny * j;
    if (k < cap) { out[k * 5] = ax; out[k * 5 + 1] = ay; out[k * 5 + 2] = bx; out[k * 5 + 3] = by; out[k * 5 + 4] = 1; k++; }
    ax = bx; ay = by; px[i] = bx; py[i] = by;
  }
  // branches : partent d'un point du tronc, vont vers le bas et le côté, s'amincissent et s'éteignent
  const nb = 2 + Math.floor(hash2(n, 99, 3) * 3);
  for (let b = 0; b < nb; b++) {
    const i = 1 + Math.floor(hash2(n, b, 11) * (pas - 2));
    const cote = hash2(n, b, 13) < 0.5 ? -1 : 1;
    let bx = px[i], by = py[i];
    const tours = 3 + Math.floor(hash2(n, b, 17) * 3);
    const pasB = len / pas * (0.55 + hash2(n, b, 19) * 0.45);
    let dir = Math.atan2(dy, dx) + cote * (0.5 + hash2(n, b, 23) * 0.5);
    for (let s = 0; s < tours && k < cap; s++) {
      dir += (hash2(n, b * 31 + s, 29) - 0.5) * 1.1;
      const cx = bx + Math.cos(dir) * pasB, cy = by + Math.sin(dir) * pasB;
      out[k * 5] = bx; out[k * 5 + 1] = by; out[k * 5 + 2] = cx; out[k * 5 + 3] = cy; out[k * 5 + 4] = 0.55 - s * 0.1;
      k++; bx = cx; by = cy;
    }
  }
  return k;
}

/**
 * Étincelle `i` de l'impact à l'âge `age` (s) : direction et vitesse par hachage, retombée sous la pesanteur.
 * Écrit (x, y de la pointe, longueur de la traînée, opacité) dans `out` (4 nombres) à partir de l'origine (0, 0)
 * en pixels pour une échelle `taille` (pixels par tuile).
 */
export function etincelle(n: number, i: number, age: number, taille: number, out: Float32Array): void {
  const a = -Math.PI * (0.05 + 0.9 * hash2(n, i, 41)); // vers le haut et les côtés
  const v = (1.2 + 2.2 * hash2(n, i, 43)) * taille;
  const t = Math.max(0, age);
  out[0] = Math.cos(a) * v * t * 1.6;
  out[1] = Math.sin(a) * v * t * 1.6 + 4.5 * taille * t * t;
  out[2] = Math.max(1, 0.18 * taille * (1 - Math.min(1, t / 0.5)));
  out[3] = clamp01(1 - t / 0.5);
}
