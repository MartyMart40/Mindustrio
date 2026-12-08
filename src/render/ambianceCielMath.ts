/**
 * Ambiance du ciel et de l'air : logique pure (sans canvas), pour ambianceCiel.ts.
 * Aurores boréales, étoiles et étoiles filantes, brouillard d'aube, arc-en-ciel, rayons de soleil,
 * pollen et lucioles. Purement visuel : on lit la simulation (tick, météo, biome) sans jamais l'écrire.
 *
 * Aucun Math.random : tout vient d'un hachage déterministe du temps, de la nuit ou de la tuile,
 * pour que deux captures au même instant donnent la même image.
 */
import { PERIODE_JOUR } from './cielMath';
import type { Style } from './style';

/** Niveau d'ambiance : 0 aucune, 1 aurores, étoiles et brouillard léger, 2 tout. */
export type NiveauCiel = 0 | 1 | 2;

/** Niveau selon la préférence de qualité, le mode simplifié et la résolution adaptative (comme l'éclairage). */
export function niveauAmbianceCiel(pref: string, lowDetail: boolean, resolution: number): NiveauCiel {
  if (pref === 'basse') return 0;
  if (pref === 'moyenne') return 1;
  if (pref === 'haute') return 2;
  if (!lowDetail) return 2;
  return resolution <= 0.5 ? 0 : 1;
}

export interface ReglagesCiel {
  niveau: NiveauCiel;
  aurore: boolean;
  /** nombre d'étoiles dessinées */
  etoiles: number;
  /** 0 aucun, 1 brouillard léger (nappes génériques), 2 complet (nappes sur l'eau en plus) */
  brouillard: 0 | 1 | 2;
  filantes: boolean;
  arc: boolean;
  rayons: boolean;
  pollen: number;
  lucioles: number;
  /** Effets réduits ou mouvement réduit : aurores figées, rien qui défile ni qui scintille */
  fige: boolean;
}

/** Capacités maximales (tableaux préalloués par le dessin). */
export const ETOILES_MAX = 72;
export const POLLEN_MAX = 30;
export const LUCIOLES_MAX = 26;

/**
 * Réglages selon le niveau. Effets réduits : pas d'étoiles filantes, pas de pollen ni de lucioles
 * (ce sont des mouvements), aurores et brouillard figés.
 */
export function reglagesAmbianceCiel(niveau: NiveauCiel, calm: boolean, reduced: boolean): ReglagesCiel {
  const fige = calm || reduced;
  if (niveau === 0) return { niveau, aurore: false, etoiles: 0, brouillard: 0, filantes: false, arc: false, rayons: false, pollen: 0, lucioles: 0, fige };
  if (niveau === 1) return { niveau, aurore: true, etoiles: 40, brouillard: 1, filantes: false, arc: false, rayons: false, pollen: 0, lucioles: 0, fige };
  return {
    niveau, aurore: true, etoiles: ETOILES_MAX, brouillard: 2, filantes: !fige, arc: true, rayons: true,
    pollen: fige ? 0 : POLLEN_MAX, lucioles: fige ? 0 : LUCIOLES_MAX, fige,
  };
}

// ------------------------------------------------------------ style

export interface FormeStyle {
  /** traits d'encre (Encre) plutôt que lumière colorée (Classique, Néon) */
  trait: boolean;
  /** multiplicateur de l'éclat des aurores et des lucioles */
  vif: number;
  /** l'aurore existe dans ce style */
  aurore: boolean;
}

const FORMES: Record<Style, FormeStyle> = {
  classique: { trait: false, vif: 1, aurore: true },
  neon: { trait: false, vif: 1.55, aurore: true },
  encre: { trait: true, vif: 1, aurore: true },
};

export function formeStyle(s: Style): FormeStyle { return FORMES[s]; }

// ------------------------------------------------------------ hachage et lissage

/** Hachage entier vers [0, 1[ : même entrée, même sortie. */
export function hash01(n: number): number {
  let x = (n | 0) + 0x9e3779b9 | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function lisse(a: number, b: number, x: number): number {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

// ------------------------------------------------------------ fenêtres du cycle

/** Phase du cycle jour et nuit, 0 à 1 (0 : plein jour, 0,5 : pleine nuit). */
export function phaseJour(tick: number, periode = PERIODE_JOUR): number {
  return periode > 0 ? (((tick % periode) + periode) % periode) / periode : 0;
}

/** Fin de la nuit dans le cycle (nuit retombée à 0) et durée de la « première minute » du jour, en phase. */
export const P_AUBE = 0.866;
export const P_MINUTE = 1800 / PERIODE_JOUR;

/** Brouillard matinal 0 à 1 : monte avec l'aube, plein au lever du jour, dissipé une minute plus tard. */
export function brumeAube(p: number): number {
  if (p < 0.74) return 0;
  if (p < P_AUBE) return lisse(0.74, P_AUBE, p);
  const fin = P_AUBE + P_MINUTE;
  return p < fin ? 1 - lisse(P_AUBE + P_MINUTE * 0.15, fin, p) : 0;
}

/** Rayons de soleil 0 à 1 : fin de journée, avant que la nuit ne tombe. */
export function rayonsSoleil(p: number): number {
  return lisse(0.03, 0.11, p) * (1 - lisse(0.17, 0.3, p));
}

/** Numéro de la nuit (une par cycle) : sert de graine à ses caprices. */
export function numeroNuit(tick: number, periode = PERIODE_JOUR): number {
  return Math.floor(tick / periode);
}

/** Part des nuits d'un biome autre que la banquise où une aurore se montre. */
export const AURORE_RARE = 0.14;

/** Intensité maximale de l'aurore cette nuit : banquise toujours, ailleurs rarement (et plus faible). */
export function auroreDeLaNuit(biome: string, tick: number, planet: number): number {
  if (biome === 'banquise') return 1;
  if (biome === 'volcan') return 0; // ciel de cendres : jamais d'aurore
  return hash01(numeroNuit(tick) * 131 + planet * 17 + 5) < AURORE_RARE ? 0.65 : 0;
}

/** Aurore 0 à 1 selon la nuit (0 à 1) et le ciel couvert (0 clair, 1 couvert). */
export function forceAurore(biome: string, tick: number, planet: number, nuit: number, couvert: number): number {
  return auroreDeLaNuit(biome, tick, planet) * lisse(0.5, 0.95, nuit) * (1 - couvert);
}

/** Étoiles 0 à 1 : nuit claire seulement. */
export function forceEtoiles(nuit: number, couvert: number): number {
  return lisse(0.35, 0.85, nuit) * (1 - couvert);
}

/** Part du ciel cachée par la météo en cours (0 clair, 1 couvert). */
export function couvertMeteo(kind: string | undefined, force: number): number {
  if (kind === undefined || force <= 0) return 0;
  switch (kind) {
    case 'orage': case 'cendres': return Math.min(1, force * 1.1);
    case 'eruption': return Math.min(1, force * 0.9);
    case 'blizzard': return Math.min(1, force);
    case 'poussiere': return Math.min(1, force * 0.8);
    case 'crue': return Math.min(1, force * 0.6);
    case 'miasmes': return Math.min(1, force * 0.5);
    default: return 0;
  }
}

// ------------------------------------------------------------ étoiles filantes

/** Longueur d'un créneau et durée d'une étoile filante, secondes. Une par créneau, entre 20 et 60 s d'écart. */
export const FILANTE_CRENEAU = 40;
export const FILANTE_DUREE = 1.1;

export interface Filante { actif: boolean; age: number; x: number; y: number; angle: number }

/**
 * Étoile filante de l'instant `time` (secondes) : dans chaque créneau de 40 s, une étoile part entre la 10e
 * et la 30e seconde, donc deux étoiles se suivent à 20 s au moins et 60 s au plus. `out` est réutilisé.
 * `age` va de 0 à 1 ; x et y (0 à 1) sont le point de départ, angle en radians (vers le bas, à droite ou à gauche).
 */
export function etoileFilante(time: number, out: Filante): Filante {
  const k = Math.floor(time / FILANTE_CRENEAU);
  const debut = k * FILANTE_CRENEAU + 10 + 20 * hash01(k * 7 + 1);
  const age = (time - debut) / FILANTE_DUREE;
  out.actif = age >= 0 && age <= 1;
  out.age = age;
  out.x = 0.12 + 0.76 * hash01(k * 7 + 2);
  out.y = 0.03 + 0.2 * hash01(k * 7 + 3);
  const a = 0.35 + 0.35 * hash01(k * 7 + 4);
  out.angle = hash01(k * 7 + 5) < 0.5 ? a : Math.PI - a;
  return out;
}

// ------------------------------------------------------------ arc-en-ciel

/** Durée de l'arc-en-ciel après la fin d'une pluie, en tics (45 s). */
export const ARC_TICS = 45 * 30;

export function pluie(kind: string | undefined): boolean { return kind === 'orage' || kind === 'crue'; }

/**
 * Arc-en-ciel 0 à 1 : quand une pluie (orage, crue) vient de finir et qu'il fait jour. Apparaît dans les dernières
 * secondes de l'averse, tient quelques dizaines de secondes, se fane. `until` : fin du dernier épisode (0 : aucun).
 */
export function forceArc(tick: number, kind: string | undefined, until: number, nuit: number): number {
  if (!pluie(kind) || until <= 0) return 0;
  const dt = tick - until + 60;
  if (dt <= 0 || dt >= ARC_TICS) return 0;
  return lisse(0, 120, dt) * (1 - lisse(ARC_TICS * 0.55, ARC_TICS, dt)) * (1 - lisse(0.2, 0.6, nuit));
}

// ------------------------------------------------------------ biomes

/** Pollen doré : prairie seulement, de jour. */
export function pollenDuBiome(biome: string): boolean { return biome === 'prairie'; }

/** Lucioles : biomes avec lacs et forêts, marais toxique compris (pas de steppe, de cendres, de volcan ni de banquise). */
export function luciolesDuBiome(biome: string): boolean {
  return biome === 'prairie' || biome === 'marais' || biome === 'jungle' || biome === 'massif' || biome === 'toxique';
}

export function pollenForce(biome: string, nuit: number, couvert: number): number {
  return pollenDuBiome(biome) ? (1 - lisse(0.1, 0.45, nuit)) * (1 - couvert) : 0;
}

export function luciolesForce(biome: string, nuit: number, couvert: number): number {
  return luciolesDuBiome(biome) ? lisse(0.4, 0.85, nuit) * (1 - couvert * 0.8) : 0;
}

// ------------------------------------------------------------ état de l'instant

export interface EtatCiel {
  aurore: number; etoiles: number; filante: boolean; brume: number; rayons: number; arc: number; pollen: number; lucioles: number;
  /** vrai si au moins un effet est visible */
  actif: boolean;
}

export function nouvelEtatCiel(): EtatCiel {
  return { aurore: 0, etoiles: 0, filante: false, brume: 0, rayons: 0, arc: 0, pollen: 0, lucioles: 0, actif: false };
}

export interface EntreeCiel {
  biome: string;
  planet: number;
  tick: number;
  /** 0 jour, 1 nuit (cycle de la partie ou heure forcée) */
  nuit: number;
  /** phase du cycle (null : jour et nuit coupé ou heure forcée : pas de brouillard d'aube ni de rayons) */
  phase: number | null;
  meteo: string | undefined;
  meteoForce: number;
  /** fin du dernier épisode de météo (0 : aucun) */
  fin: number;
  /** contraste élevé : tout est atténué */
  contraste: boolean;
}

/**
 * Intensité de chaque effet à l'instant donné, selon les réglages (niveau, effets réduits) et le style.
 * Remplit `out` (aucune allocation).
 */
export function etatAmbianceCiel(r: ReglagesCiel, s: FormeStyle, e: EntreeCiel, out: EtatCiel): EtatCiel {
  const couvert = couvertMeteo(e.meteo, e.meteoForce);
  const att = e.contraste ? 0.45 : 1;
  out.aurore = r.aurore && s.aurore ? forceAurore(e.biome, e.tick, e.planet, e.nuit, couvert) * att : 0;
  out.etoiles = r.etoiles > 0 ? forceEtoiles(e.nuit, couvert) * att : 0;
  out.filante = r.filantes && out.etoiles > 0.7;
  const brume = r.brouillard > 0 && e.phase !== null ? brumeAube(e.phase) * (1 - couvert * 0.8) : 0;
  out.brume = brume * (r.brouillard === 1 ? 0.6 : 1) * att;
  out.rayons = r.rayons && e.phase !== null ? rayonsSoleil(e.phase) * (1 - couvert) * att : 0;
  out.arc = r.arc ? forceArc(e.tick, e.meteo, e.fin, e.nuit) * att : 0;
  out.pollen = r.pollen > 0 ? pollenForce(e.biome, e.nuit, couvert) : 0;
  out.lucioles = r.lucioles > 0 ? luciolesForce(e.biome, e.nuit, couvert) : 0;
  out.actif = out.aurore > 0.01 || out.etoiles > 0.01 || out.brume > 0.01 || out.rayons > 0.01 || out.arc > 0.01 || out.pollen > 0.01 || out.lucioles > 0.01;
  return out;
}
