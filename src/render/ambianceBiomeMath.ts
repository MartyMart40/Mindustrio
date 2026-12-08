/**
 * Ambiances de biome du ciel : logique pure (sans canvas), pour ambianceBiomeDessin.ts et ambianceCiel.ts.
 *
 *  - Terres de cendres : ciel orangé, pluie de cendres grises qui tombe lentement, braises qui volent ;
 *  - Banquise : givre au bord de l'écran (plus épais la nuit et pendant le blizzard), rafales qui poussent la neige ;
 *  - Marais : brume au ras de l'eau, libellules le jour ;
 *  - Steppe rouge : nappes de poussière poussées par le vent, boules d'herbe sèche qui roulent.
 *
 * Purement visuel : rien dans la simulation. Pas de Math.random : positions et rythmes viennent d'un hachage
 * des indices (deux captures au même instant donnent la même image), calculés sans état à partir du temps.
 */
import { hash01, lisse } from './ambianceCielMath';

/** Capacités maximales (tableaux préalloués par le dessin). */
export const CENDRES_MAX = 110;
export const BRAISES_MAX = 16;
export const LIBELLULES_MAX = 10;
export const POUDRE_MAX = 7;
export const BRINS_MAX = 3;
export const NAPPES_MAX = 6;

/** Intensité de chaque ambiance de biome, 0 à 1. */
export interface EtatBiome {
  /** cendres : teinte orangée du ciel, densité de la pluie de cendres, éclat des braises */
  cielCendres: number; pluieCendres: number; braises: number;
  /** banquise : épaisseur du givre au bord de l'écran, force des traînées de neige poussées par le vent */
  givre: number; poudrerie: number;
  /** marais : brume au ras de l'eau, libellules */
  brumeMarais: number; libellules: number;
  /** steppe : poussière portée par le vent, boules d'herbe sèche */
  poussiere: number; brins: number;
  /** vrai si au moins une ambiance est visible */
  actif: boolean;
}

export function nouvelEtatBiome(): EtatBiome {
  return { cielCendres: 0, pluieCendres: 0, braises: 0, givre: 0, poudrerie: 0, brumeMarais: 0, libellules: 0, poussiere: 0, brins: 0, actif: false };
}

export interface EntreeBiome {
  biome: string;
  /** 0 jour, 1 nuit */
  nuit: number;
  /** part du ciel couvert par la météo (0 à 1) */
  couvert: number;
  meteo: string | undefined;
  meteoForce: number;
  /** contraste élevé : tout est atténué */
  contraste: boolean;
}

/**
 * Intensité des ambiances selon le biome, l'heure et la météo. Remplit `out`.
 * `echelle` : part des effets permise par la qualité (1 Haute, 0,5 Moyenne). Les particules sont des
 * champs distincts de la teinte et du givre : le dessin les coupe seul en Effets réduits.
 */
export function etatBiome(e: EntreeBiome, echelle: number, out: EtatBiome): EtatBiome {
  const att = (e.contraste ? 0.45 : 1) * echelle;
  const jour = 1 - lisse(0.15, 0.6, e.nuit);
  const forceM = e.meteoForce;
  out.cielCendres = out.pluieCendres = out.braises = out.givre = out.poudrerie = 0;
  out.brumeMarais = out.libellules = out.poussiere = out.brins = 0;
  switch (e.biome) {
    case 'cendres': {
      const pluie = e.meteo === 'cendres' ? forceM : 0;
      out.cielCendres = (0.4 + 0.6 * jour) * att;
      out.pluieCendres = (0.75 + 0.25 * pluie) * att;
      out.braises = (0.5 + 0.5 * lisse(0.2, 0.8, e.nuit)) * att;
      break;
    }
    case 'banquise': {
      const bliz = e.meteo === 'blizzard' ? forceM : 0;
      out.givre = Math.min(1, 0.32 + 0.33 * lisse(0.3, 0.9, e.nuit) + 0.4 * bliz) * att;
      out.poudrerie = (0.35 + 0.65 * bliz) * att;
      break;
    }
    case 'marais': {
      const crue = e.meteo === 'crue' ? forceM : 0;
      out.brumeMarais = Math.min(1, 0.55 + 0.25 * lisse(0.3, 0.9, e.nuit) + 0.2 * crue) * att;
      out.libellules = jour * (1 - e.couvert) * att;
      break;
    }
    case 'steppe': {
      const tempete = e.meteo === 'poussiere' ? forceM : 0;
      out.poussiere = Math.min(1, (0.3 + 0.35 * jour) + 0.55 * tempete) * att;
      out.brins = (1 - lisse(0.3, 0.8, e.nuit)) * (1 - 0.6 * e.couvert) * att;
      break;
    }
    default: break;
  }
  out.actif = out.cielCendres > 0.01 || out.pluieCendres > 0.01 || out.givre > 0.01 || out.brumeMarais > 0.01 || out.poussiere > 0.01;
  return out;
}

// ------------------------------------------------------------ vent

/** Rafale de vent 0 à 1 à l'instant `t` (secondes) : un fond calme, des coups de vent irréguliers. Sans état. */
export function rafaleVent(t: number): number {
  const x = 0.5 + 0.32 * Math.sin(t * 0.31 + 0.7) + 0.22 * Math.sin(t * 0.83 + 2.1) + 0.12 * Math.sin(t * 1.9);
  return lisse(0.25, 0.95, x);
}

/**
 * Dérive horizontale cumulée (px) du vent en `t` : l'intégrale exacte du signal de base de la rafale (0,5 + deux ondes),
 * continue, donc rien ne saute ; les flocons accélèrent et ralentissent avec les coups de vent.
 */
export function deriveVent(t: number, vitesse: number): number {
  return vitesse * (0.5 * t + (0.32 / 0.31) * (Math.cos(0.7) - Math.cos(t * 0.31 + 0.7)) + (0.22 / 0.83) * (Math.cos(2.1) - Math.cos(t * 0.83 + 2.1)));
}

// ------------------------------------------------------------ particules (positions sans état)

/** Reste positif d'un modulo. */
export function modPos(a: number, m: number): number {
  const r = a % m;
  return r < 0 ? r + m : r;
}

/**
 * Position d'un flocon de cendre à l'instant `t` : chute lente, balancement, dérive du vent. Écrit [x, y, taille, ton]
 * dans `out`. Les positions bouclent sur l'écran (w, h).
 */
export function cendreEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const v = 0.6 + 0.8 * hash01(i * 7 + 3);
  const ph = hash01(i * 7 + 5) * 6.2832;
  const x = hash01(i * 7 + 1) * w + deriveVent(t, 9) * v + 12 * Math.sin(t * 0.55 * v + ph);
  const y = hash01(i * 7 + 2) * h + t * (13 + 13 * v);
  out[0] = modPos(x, w); out[1] = modPos(y, h);
  out[2] = 1.1 + 1.7 * hash01(i * 7 + 4);
  out[3] = hash01(i * 7 + 6);
}

/** Braise : monte en zigzaguant puis s'éteint ; écrit [x, y, éclat 0..1, taille]. */
export function braiseEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const v = 0.6 + 0.8 * hash01(i * 11 + 3);
  const cyc = 7 + 5 * hash01(i * 11 + 4);
  const u = modPos(t / cyc + hash01(i * 11 + 2), 1);
  const x = hash01(i * 11 + 1) * w + deriveVent(t, 14) * 0.6 * v + 22 * Math.sin(u * 11 + i) * u;
  const y = h * (1.02 - 1.08 * u);
  out[0] = modPos(x, w); out[1] = y;
  out[2] = Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.sin(t * 8 * v + i * 2.3));
  out[3] = 0.8 + 0.9 * hash01(i * 11 + 5);
}

/**
 * Libellule `i` autour d'un point d'eau (px, py, en tuiles) : elle file d'un point de halte à l'autre dans un rayon
 * de 2,6 tuiles (vol par à-coups : halte, trait rapide, halte). Écrit [x, y, cap en radians] en tuiles.
 */
export function libelluleEn(i: number, t: number, px: number, py: number, out: Float32Array): void {
  const T = 1.6 + 1.4 * hash01(i * 13 + 1);
  const k = Math.floor(t / T + hash01(i * 13 + 2) * 50);
  const f = t / T + hash01(i * 13 + 2) * 50 - k;
  // trait rapide sur le premier quart de chaque période, halte (avec léger flottement) sur le reste
  const u = lisse(0, 0.25, f);
  const ax = (hash01(k * 17 + i * 31 + 1) - 0.5) * 5.2, ay = (hash01(k * 17 + i * 31 + 2) - 0.5) * 3.4;
  const bx = (hash01((k - 1) * 17 + i * 31 + 1) - 0.5) * 5.2, by = (hash01((k - 1) * 17 + i * 31 + 2) - 0.5) * 3.4;
  const x = px + bx + (ax - bx) * u + 0.12 * Math.sin(t * 5.3 + i);
  const y = py + by + (ay - by) * u + 0.1 * Math.sin(t * 4.1 + i * 2);
  out[0] = x; out[1] = y;
  const dx = ax - bx, dy = ay - by;
  out[2] = Math.abs(dx) + Math.abs(dy) < 0.01 ? 0 : Math.atan2(dy, dx);
}

/**
 * Boule d'herbe sèche `i` : roule de la gauche vers la droite de l'écran (vent d'ouest), avec des rebonds. Écrit
 * [x, y, rebond (px, positif vers le haut), angle de rotation]. Elle repart à gauche à chaque traversée, au bout d'une pause.
 */
export function brinEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const vit = 62 + 30 * hash01(i * 19 + 1);
  const trav = (w + 120) / vit;
  const cyc = trav + 6 + 8 * hash01(i * 19 + 2);
  const tt = t + hash01(i * 19 + 3) * cyc;
  const n = Math.floor(tt / cyc);
  const s = tt - n * cyc;
  const run = s < trav;
  const rang = hash01(n * 29 + i * 5 + 4);
  out[0] = run ? -60 + s * vit : -999;
  out[1] = h * (0.3 + 0.55 * rang) + 8 * Math.sin(s * 0.7);
  out[2] = run ? 9 * Math.abs(Math.sin(s * 3.1 + i)) : 0;
  out[3] = s * vit / 8;
}

// ------------------------------------------------------------ nappes (poussière, brume)

/**
 * Nappe `i` de poussière ou de brume : écrit [x, y, largeur, hauteur] en pixels, à l'instant `t`, pour un écran w x h.
 * `vitesse` en pixels par seconde (le vent l'emporte vers la droite) ; `bas` : part basse de l'écran (0 à 1) où elle flotte.
 */
export function nappeEn(i: number, t: number, w: number, h: number, vitesse: number, bas: number, graine: number, out: Float32Array): void {
  const lw = w * (0.55 + 0.6 * hash01(i + graine + 1));
  const lh = lw * (0.22 + 0.16 * hash01(i + graine + 2));
  const v = vitesse * (0.6 + 0.8 * hash01(i + graine + 3));
  const x = modPos(hash01(i + graine + 4) * (w + lw) + t * v, w + lw) - lw;
  const y = h * (bas + (1 - bas) * hash01(i + graine + 5)) + 5 * Math.sin(t * 0.21 + i * 1.7);
  out[0] = x; out[1] = y; out[2] = lw; out[3] = lh;
}
