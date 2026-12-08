/**
 * Ambiances de biome du ciel : logique pure (sans canvas), pour ambianceBiomeDessin.ts et ambianceCiel.ts.
 *
 *  - Terres de cendres : ciel orangé, pluie de cendres grises qui tombe lentement, braises qui volent ;
 *  - Banquise : givre au bord de l'écran (plus épais la nuit et pendant le blizzard), rafales qui poussent la neige ;
 *  - Marais : brume au ras de l'eau, libellules le jour ;
 *  - Steppe rouge : nappes de poussière poussées par le vent, boules d'herbe sèche qui roulent ;
 *  - Massif : brume accrochée aux crêtes, rapaces qui planent (avec leur ombre), éboulis, rafales froides, étoiles nettes la nuit ;
 *  - Caverne de cristal : voile violet souterrain, poussière de cristal qui scintille et lueurs qui pulsent ;
 *  - Jungle : gouttes et éclaboussures, rayons obliques, nuées d'insectes, oiseaux colorés, vapeur chaude, champignons
 *    bioluminescents et lucioles renforcées la nuit.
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
export const RAPACES_MAX = 3;
export const CAILLOUX_MAX = 3;
export const RAFALES_MAX = 4;
export const ETOILES_NETTES_MAX = 26;
export const GOUTTES_MAX = 34;
export const RAYONS_MAX = 5;
export const NUEES_MAX = 3;
export const INSECTES_PAR_NUEE = 8;
export const OISEAUX_MAX = 3;
export const VAPEURS_MAX = 7;
export const CHAMPIS_MAX = 16;
export const LUCIOLES_PLUS_MAX = 16;
export const ECLATS_MAX = 26;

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
  /** massif : brume accrochée aux crêtes, sa part bleutée (nuit), rapaces, éboulis, rafales froides, étoiles nettes */
  brumeCrete: number; brumeBleue: number; rapaces: number; eboulis: number; ventFroid: number; etoilesNettes: number;
  /** jungle : gouttes, rayons obliques, nuées d'insectes, oiseaux colorés, vapeur chaude, champignons, lucioles en plus */
  gouttes: number; rayonsJungle: number; insectes: number; oiseaux: number; vapeur: number; champis: number; luciolesPlus: number;
  /** caverne de cristal : voile violet des profondeurs, poussière de cristal qui scintille */
  voileCave: number; eclatsCave: number;
  /** vrai si au moins une ambiance est visible */
  actif: boolean;
}

export function nouvelEtatBiome(): EtatBiome {
  return { cielCendres: 0, pluieCendres: 0, braises: 0, givre: 0, poudrerie: 0, brumeMarais: 0, libellules: 0, poussiere: 0, brins: 0,
    brumeCrete: 0, brumeBleue: 0, rapaces: 0, eboulis: 0, ventFroid: 0, etoilesNettes: 0,
    gouttes: 0, rayonsJungle: 0, insectes: 0, oiseaux: 0, vapeur: 0, champis: 0, luciolesPlus: 0, voileCave: 0, eclatsCave: 0, actif: false };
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
  out.brumeCrete = out.brumeBleue = out.rapaces = out.eboulis = out.ventFroid = out.etoilesNettes = 0;
  out.gouttes = out.rayonsJungle = out.insectes = out.oiseaux = out.vapeur = out.champis = out.luciolesPlus = 0;
  out.voileCave = out.eclatsCave = 0;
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
    case 'massif': {
      const nuit = lisse(0.3, 0.9, e.nuit);
      out.brumeCrete = (0.6 + 0.2 * nuit) * att;
      out.brumeBleue = nuit;
      out.rapaces = (1 - lisse(0.3, 0.8, e.nuit)) * (1 - 0.6 * e.couvert) * att;
      out.eboulis = att;
      out.ventFroid = (0.55 + 0.3 * nuit) * att;
      out.etoilesNettes = lisse(0.35, 0.9, e.nuit) * (1 - e.couvert) * att;
      break;
    }
    case 'jungle': {
      const orage = e.meteo === 'orage' ? forceM : 0;
      const nuit = lisse(0.4, 0.9, e.nuit);
      out.gouttes = (0.5 + 0.5 * orage) * att;
      out.rayonsJungle = jour * (1 - 0.85 * e.couvert) * att;
      out.insectes = (0.35 + 0.65 * jour) * att;
      out.oiseaux = jour * (1 - e.couvert) * att;
      out.vapeur = (0.5 + 0.3 * jour) * att;
      out.champis = nuit * att;
      out.luciolesPlus = nuit * (1 - 0.8 * e.couvert) * att;
      break;
    }
    case 'cristal': {
      // sous terre il n'y a pas de jour : le voile et la poussière varient peu, un peu plus denses la nuit
      const nuit = lisse(0.3, 0.9, e.nuit);
      out.voileCave = (0.65 + 0.25 * nuit) * att;
      out.eclatsCave = (0.7 + 0.3 * nuit) * att;
      break;
    }
    default: break;
  }
  out.actif = out.cielCendres > 0.01 || out.pluieCendres > 0.01 || out.givre > 0.01 || out.brumeMarais > 0.01 || out.poussiere > 0.01
    || out.brumeCrete > 0.01 || out.gouttes > 0.01 || out.vapeur > 0.01 || out.voileCave > 0.01;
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

// ------------------------------------------------------------ massif

/** Rapace `i` : plane en cercles (ellipse aplatie) très haut. Écrit [x, y, cap en radians, envergure en px], ombre au sol à part. */
export function rapaceEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const om = (0.16 + 0.1 * hash01(i * 23 + 1)) * (hash01(i * 23 + 2) < 0.5 ? -1 : 1);
  const a = t * om + hash01(i * 23 + 3) * 6.2832;
  const cx = w * (0.2 + 0.6 * hash01(i * 23 + 4)) + 30 * Math.sin(t * 0.05 + i * 2);
  const cy = h * (0.16 + 0.3 * hash01(i * 23 + 5));
  const rx = 70 + 70 * hash01(i * 23 + 6), ry = rx * 0.36;
  const sg = om < 0 ? -1 : 1;
  out[0] = cx + rx * Math.cos(a); out[1] = cy + ry * Math.sin(a);
  out[2] = Math.atan2(ry * Math.cos(a) * sg, -rx * Math.sin(a) * sg);
  out[3] = 15 + 6 * hash01(i * 23 + 7);
}

/**
 * Éboulis : le caillou `i` roule rarement (un cycle de 13 à 25 s, 2,6 s de course) du pied d'une paroi vers le bas, avec
 * des rebonds. Écrit [décalage x, décalage y (px), rebond (px), visibilité 0..1] (visibilité 0 hors course) ; renvoie un
 * nombre 0..1 (haché par course) qui choisit le point de paroi de départ.
 */
export function cailloutEn(i: number, t: number, out: Float32Array): number {
  const cyc = 13 + 12 * hash01(i * 31 + 1);
  const tt = t + hash01(i * 31 + 2) * cyc;
  const n = Math.floor(tt / cyc);
  const s = tt - n * cyc;
  const D = 2.6;
  const rang = hash01(n * 37 + i * 3 + 5);
  if (s >= D) { out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0; return rang; }
  const u = s / D;
  const dir = hash01(n * 37 + i * 3 + 6) < 0.5 ? -1 : 1;
  out[0] = dir * 54 * u * (0.6 + 0.4 * u);
  out[1] = 34 * u * u + 8 * u;
  out[2] = 5 * Math.abs(Math.sin(s * 7 + i)) * (1 - u);
  out[3] = Math.min(1, u * 8) * (1 - lisse(0.75, 1, u));
  return rang;
}

/** Rafale froide `i` : grande volute claire qui traverse l'écran quand le vent monte. Écrit [x, y, largeur, ondulation]. */
export function rafaleFroideEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const lw = 120 + 150 * hash01(i + 700);
  out[0] = modPos(hash01(i + 710) * (w + lw) + deriveVent(t, 170) * (0.7 + 0.6 * hash01(i + 720)), w + lw) - lw;
  out[1] = h * (0.25 + 0.7 * hash01(i + 730));
  out[2] = lw;
  out[3] = 4 * Math.sin(t * 1.3 + i * 2.1);
}

/** Étoile nette `i` : [x, y, éclat 0..1] dans le haut de l'écran (scintillement lent, jamais de saut). */
export function etoileNetteEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  out[0] = hash01(i * 5 + 1900) * w;
  out[1] = hash01(i * 5 + 1901) * h * 0.55;
  out[2] = (0.55 + 0.45 * hash01(i * 5 + 1902)) * (0.75 + 0.25 * Math.sin(t * (0.8 + hash01(i * 5 + 1903)) + i * 3.1));
}

// ------------------------------------------------------------ caverne de cristal

/**
 * Éclat de poussière de cristal `i` : un point qui monte très lentement en ondulant et scintille. Écrit
 * [x, y, éclat 0..1] (x et y en pixels, dans l'écran de largeur w et de hauteur h).
 */
export function eclatCaveEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const v = 0.012 + 0.02 * hash01(i * 7 + 2400);
  const ph = hash01(i * 7 + 2401);
  out[0] = modPos(hash01(i * 7 + 2402) * w + 14 * Math.sin(t * 0.3 + i * 1.7), w);
  out[1] = modPos(hash01(i * 7 + 2403) * h - (t * v + ph) * h * 0.5, h);
  const p = 0.5 + 0.5 * Math.sin(t * (1.1 + 1.4 * hash01(i * 7 + 2404)) + ph * 6.2832);
  out[2] = p * p * p;
}

// ------------------------------------------------------------ jungle

/**
 * Goutte `i` tombée de la canopée : elle chute jusqu'au « sol » de sa course (0 à `h`), puis éclabousse un instant.
 * Écrit [x, y, éclaboussure (-1 si elle tombe, sinon 0 à 1), alpha].
 */
export function goutteEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const cyc = 1.5 + 2.3 * hash01(i * 41 + 1);
  const tt = t + hash01(i * 41 + 2) * cyc;
  const n = Math.floor(tt / cyc);
  const s = tt - n * cyc;
  const x = hash01(n * 43 + i * 7 + 3) * w;
  const sol = h * (0.35 + 0.6 * hash01(n * 43 + i * 7 + 4));
  const chute = 0.2 + 0.25 * sol / h;
  out[0] = x;
  if (s < chute) {
    const u = s / chute;
    out[1] = sol * u * u - 22 * (1 - u); out[2] = -1; out[3] = 0.9;
  } else {
    const u = Math.min(1, (s - chute) / 0.4);
    out[1] = sol; out[2] = u; out[3] = (1 - u) * 0.85;
  }
}

/** Rayon oblique `i` de lumière : [x en haut, largeur, intensité 0..1 (respire lentement), longueur] ; incliné d'environ 0,32 rad. */
export function rayonJungleEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  out[0] = w * (0.02 + 0.2 * i + 0.1 * hash01(i + 800)) + 10 * Math.sin(t * 0.13 + i * 1.7);
  out[1] = 34 + 44 * hash01(i + 810);
  out[2] = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * (0.17 + 0.1 * hash01(i + 820)) + i * 2.3));
  out[3] = h * (0.8 + 0.5 * hash01(i + 830));
}

/** Insecte `j` de la nuée `k` : [x, y] ; le centre de la nuée dérive, chaque insecte vibrionne autour. */
export function insecteEn(k: number, j: number, t: number, w: number, h: number, out: Float32Array): void {
  const cx = w * (0.5 + 0.38 * Math.sin(t * (0.09 + 0.03 * k) + k * 2.4));
  const cy = h * (0.5 + 0.28 * Math.sin(t * (0.07 + 0.02 * k) + k * 4.1 + 1));
  const p = hash01(k * 53 + j * 5 + 1) * 6.2832;
  const v = 1.6 + 1.6 * hash01(k * 53 + j * 5 + 2);
  const r = 12 + 22 * hash01(k * 53 + j * 5 + 3);
  out[0] = cx + r * Math.sin(t * v + p) + 8 * Math.sin(t * v * 2.7 + p * 3);
  out[1] = cy + r * 0.7 * Math.sin(t * v * 1.3 + p * 2) + 6 * Math.cos(t * v * 3.1 + p);
}

/**
 * Oiseau coloré `i` : traverse parfois l'écran (cycle de 28 à 55 s, 7 à 9 s de vol), dans un sens ou l'autre, en
 * ondulant. Écrit [x, y, battement -1..1, direction (+1 vers la droite, -1 vers la gauche)] ; x vaut -999 hors vol.
 */
export function oiseauEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const cyc = 28 + 27 * hash01(i * 59 + 1);
  const tt = t + hash01(i * 59 + 2) * cyc;
  const n = Math.floor(tt / cyc);
  const s = tt - n * cyc;
  const dur = 7 + 2 * hash01(i * 59 + 3);
  const dir = hash01(n * 61 + i * 5 + 4) < 0.5 ? -1 : 1;
  if (s >= dur) { out[0] = -999; out[1] = 0; out[2] = 0; out[3] = dir; return; }
  const u = s / dur;
  out[0] = dir > 0 ? -40 + (w + 80) * u : w + 40 - (w + 80) * u;
  out[1] = h * (0.12 + 0.35 * hash01(n * 61 + i * 5 + 5)) + 24 * Math.sin(u * 5 + i) - 30 * u;
  out[2] = Math.sin(s * 11 + i * 1.7);
  out[3] = dir;
}

/** Volute de vapeur chaude `i` : monte du bas en s'élargissant. Écrit [x, y, rayon, alpha 0..1]. */
export function vapeurEn(i: number, t: number, w: number, h: number, out: Float32Array): void {
  const cyc = 9 + 6 * hash01(i * 67 + 1);
  const q = t / cyc + hash01(i * 67 + 2);
  const n = Math.floor(q);
  const u = q - n;
  out[0] = hash01(n * 71 + i * 3 + 4) * w + 14 * Math.sin(u * 5 + i);
  out[1] = h * (1.02 - 0.55 * u);
  out[2] = 36 + 70 * u;
  out[3] = Math.sin(u * Math.PI);
}

/** Pulsation 0..1 d'un champignon ou d'une luciole `i` : lente, avec une phase propre. */
export function pulseChampi(i: number, t: number): number {
  const p = 0.5 + 0.5 * Math.sin(t * (0.8 + 0.7 * hash01(i * 3 + 2100)) + hash01(i * 3 + 2101) * 6.2832);
  return p * p * (3 - 2 * p);
}
