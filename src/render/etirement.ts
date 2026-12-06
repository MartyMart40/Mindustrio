/**
 * Étirement et tassement (squash and stretch) des bibittes. Purement visuel : calcul pur, rien ici ne touche
 * la simulation. La vitesse vient du rendu (position précédente de la fiche d'animation, voir animations.ts).
 *
 * Le dessin est transformé autour de son centre, dans le repère du cap : `along` est le facteur le long du cap,
 * `across` le facteur en travers. L'aire est toujours conservée (along x across = 1).
 *  - une bibitte rapide s'allonge dans le sens de sa vitesse, proportionnellement, jusqu'à ETIRE_MAX ;
 *  - elle se tasse brièvement (TASSE_MIN le long du cap, donc plus large en travers) à l'impact d'une
 *    morsure et à l'atterrissage (fouisseuse qui surgit, volante clouée au sol par un filet), puis rebondit.
 * Les mégas n'en ont pas (Serpent, Kraken, Nuée-mère, Reine, Méduse céleste...) : voir `etirable`.
 */

/** allongement maximal le long du cap, et tassement minimal */
export const ETIRE_MAX = 1.25;
export const TASSE_MIN = 0.85;
/** vitesses lissées (tuiles par seconde) : en dessous de V_DEBUT aucun étirement, à V_PLEIN et au-delà l'étirement maximal */
export const V_DEBUT = 0.8;
export const V_PLEIN = 5.2;
/** durée du tassement (secondes) et délai entre le début de la morsure et l'impact (pointe de la tête) */
export const DUREE_TASSE = 0.2;
export const DELAI_IMPACT = 0.08;
/** creux du tassement à l'impact d'une morsure, et à l'atterrissage */
export const CREUX_IMPACT = 1 - TASSE_MIN;
export const CREUX_ATTERRI = 0.12;

const bornes = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** Allongement dû à la vitesse : 1 à l'arrêt, ETIRE_MAX au plus, proportionnel entre les deux. */
export function etirementVitesse(v: number): number {
  if (!(v > V_DEBUT)) return 1;
  return 1 + (ETIRE_MAX - 1) * bornes((v - V_DEBUT) / (V_PLEIN - V_DEBUT), 0, 1);
}

/**
 * Facteur le long du cap d'un tassement d'âge `age` : `1 - creux` au contact, retour à 1 en DUREE_TASSE avec un
 * léger rebond au passage ; 1 avant le contact (âge négatif) et une fois fini.
 */
export function tassement(age: number, creux: number): number {
  if (!(age >= 0) || age >= DUREE_TASSE) return 1;
  const u = age / DUREE_TASSE;
  const k = 1 - u;
  return Math.max(1 - creux, 1 - creux * k * k + 0.04 * Math.sin(u * Math.PI) * u);
}

export interface Etirement { along: number; across: number }

/**
 * Facteurs d'une bibitte : `v` vitesse lissée, `ageMorsure` secondes depuis le début de la dernière morsure,
 * `agePose` secondes depuis le dernier atterrissage. Écrit dans `out` (réutilisé : rien n'est alloué).
 * Le facteur le long du cap est borné à [TASSE_MIN, ETIRE_MAX], le facteur en travers en est l'inverse.
 */
export function facteursEtirement(v: number, ageMorsure: number, agePose: number, out: Etirement): Etirement {
  let a = etirementVitesse(v) * tassement(ageMorsure - DELAI_IMPACT, CREUX_IMPACT) * tassement(agePose, CREUX_ATTERRI);
  a = bornes(a, TASSE_MIN, ETIRE_MAX);
  out.along = a;
  out.across = 1 / a;
  return out;
}

/** Vrai si la déformation est inférieure à 1 % : elle ne vaut pas une transformation du canevas. */
export function negligeable(e: Etirement): boolean { return Math.abs(e.along - 1) < 0.01; }

/** Définition minimale d'une bibitte pour décider de son étirement. */
export interface DefEtirable {
  mega?: boolean; kraken?: boolean; tempete?: boolean; nueemere?: boolean; celeste?: boolean;
  swarm?: unknown; kamikaze?: unknown;
}

/** Les mégas, les nuées et les bombes vivantes (mèche) ne s'étirent pas ; ni le Serpent (`corps` : corps articulé). */
export function etirable(cd: DefEtirable, corps = false): boolean {
  return cd.mega !== true && cd.kraken !== true && cd.tempete !== true && cd.nueemere !== true && cd.celeste !== true
    && cd.swarm === undefined && cd.kamikaze === undefined && !corps;
}
