/**
 * Constructions humaines : logique pure du rendu (stade de dégâts, visée des tourelles, débris,
 * fissures, ruines), sans canvas ni hasard de la simulation. Forts (forts.ts) la dessine ;
 * les tests la vérifient. Tout est déterministe : le même identifiant donne toujours le même aspect.
 */

export type GenreFort = 'avant-poste' | 'bastion' | 'forteresse' | 'antenne';

/** Demi-côté (tuiles) de l'emprise de chaque construction, ombre et créneaux compris. */
export const DEMI_FORT: Record<GenreFort, number> = { 'avant-poste': 1.5, bastion: 2.1, forteresse: 3.3, antenne: 1.9 };

/** Genre d'une construction : l'antenne est un avant-poste spécial, sans genre explicite pour l'avant-poste. */
export function genreFort(o: { kind?: 'avant-poste' | 'bastion' | 'forteresse'; special?: 'antenne' }): GenreFort {
  if (o.kind === 'forteresse') return 'forteresse';
  if (o.kind === 'bastion') return 'bastion';
  return o.special === 'antenne' ? 'antenne' : 'avant-poste';
}

/** Stade de dégâts : 0 intact, 1 fissuré, 2 abîmé (morceaux manquants, fumée noire), 3 en feu (moins de 30 %), 4 détruit. */
export type StadeDegats = 0 | 1 | 2 | 3 | 4;

export function stadeDegats(hp: number, maxHp: number): StadeDegats {
  if (!(maxHp > 0) || hp <= 0) return 4;
  const r = hp / maxHp;
  if (r > 0.75) return 0;
  if (r > 0.5) return 1;
  if (r >= 0.3) return 2;
  return 3;
}

/** Vrai tant que la construction vit et que sa vie est sous 30 % : flammes sous la fumée. */
export function enFeu(hp: number, maxHp: number): boolean { return stadeDegats(hp, maxHp) === 3; }

/** Hachage entier de deux nombres vers [0, 1) : stable d'une image à l'autre et d'une machine à l'autre. */
export function hache(a: number, b = 0): number {
  let h = (Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x45d9f3b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

const TAU = Math.PI * 2;

/** Angle ramené dans ]-PI, PI]. */
export function normAngle(a: number): number {
  let r = a % TAU;
  if (r > Math.PI) r -= TAU; else if (r <= -Math.PI) r += TAU;
  return r;
}

/** Cap du point (x, y) vers (tx, ty). */
export function angleVers(x: number, y: number, tx: number, ty: number): number { return Math.atan2(ty - y, tx - x); }

/**
 * Orientation d'une tourelle : tourne de `actuel` vers `cible` par le plus court chemin, à
 * `vitesse` radians par seconde au plus, pendant `dt` secondes. Ne dépasse jamais la cible.
 */
export function pivoter(actuel: number, cible: number, dt: number, vitesse: number): number {
  const d = normAngle(cible - actuel);
  const pas = Math.max(0, vitesse) * Math.max(0, dt);
  if (Math.abs(d) <= pas) return normAngle(cible);
  return normAngle(actuel + Math.sign(d) * pas);
}

/** Vue minimale d'un point visable. */
export interface Point2 { x: number; y: number }

/**
 * Cible la plus proche (distance au plus `portee` tuiles) parmi `cibles`, ou null. `ignore` écarte
 * celles qui ne comptent pas (fouisseuses enterrées).
 */
export function plusProche<T extends Point2>(x: number, y: number, portee: number, cibles: Iterable<T>, ignore?: (c: T) => boolean): T | null {
  let best: T | null = null, bd = portee * portee;
  for (const c of cibles) {
    if (ignore !== undefined && ignore(c)) continue;
    const dx = c.x - x, dy = c.y - y, d = dx * dx + dy * dy;
    if (d <= bd) { bd = d; best = c; }
  }
  return best;
}

/** Cap de veille d'une tourelle sans cible : elle balaie doucement, chacune avec sa phase. */
export function capVeille(t: number, graine: number): number {
  return Math.sin(t * 0.6 + hache(graine, 3) * TAU) * 1.1 + hache(graine, 4) * TAU;
}

/** Balayage d'un projecteur (cap en radians) : va et vient large, chacun avec sa phase. */
export function capProjecteur(t: number, graine: number): number {
  return Math.sin(t * 0.55 + hache(graine, 7) * TAU) * 1.3 + hache(graine, 8) * TAU;
}

/** Les projecteurs ne s'allument que la nuit, et jamais en Effets réduits ni en qualité réduite. */
export function projecteurActif(nuit: number, anime: boolean): boolean { return anime && nuit > 0.35; }

/** Intensité de la lueur du projecteur (0 à 1) : monte avec la nuit. */
export function forceProjecteur(nuit: number): number { return Math.max(0, Math.min(1, (nuit - 0.35) / 0.4)); }

export interface ReglagesFort {
  /** tourelles qui pivotent, drapeaux qui flottent, fumée, braises */
  anime: boolean;
  /** détail : fissures, morceaux manquants, étincelles et lueurs */
  detail: boolean;
}

/** Réglages selon Effets réduits, prefers-reduced-motion et qualité : le décor fixe reste, le mouvement part. */
export function reglagesFort(calm: boolean, reduced: boolean, lowDetail: boolean): ReglagesFort {
  return { anime: !calm && !reduced && !lowDetail, detail: !lowDetail };
}

export interface Debris {
  /** direction du jet (radians) */
  a: number;
  /** vitesse initiale en tuiles par seconde */
  v: number;
  /** demi-taille en tuiles */
  taille: number;
  /** rotation de départ et vitesse de rotation */
  rot: number;
  vrot: number;
  /** teinte : 0 pierre claire, 1 pierre sombre, 2 métal bleu */
  teinte: 0 | 1 | 2;
  /** forme : 0 dalle, 1 triangle, 2 bloc */
  forme: 0 | 1 | 2;
}

/** Débris d'une destruction : `n` morceaux choisis par hachage de l'identifiant. */
export function choixDebris(id: number, n: number): Debris[] {
  const out: Debris[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      a: hache(id, i * 7 + 1) * TAU,
      v: 2 + hache(id, i * 7 + 2) * 5,
      taille: 0.1 + hache(id, i * 7 + 3) * 0.22,
      rot: hache(id, i * 7 + 4) * TAU,
      vrot: (hache(id, i * 7 + 5) - 0.5) * 12,
      teinte: Math.min(2, Math.floor(hache(id, i * 7 + 6) * 3)) as 0 | 1 | 2,
      forme: Math.min(2, Math.floor(hache(id, i * 7 + 7) * 3)) as 0 | 1 | 2,
    });
  }
  return out;
}

/** Position d'un débris `age` secondes après le jet : lancé, freiné par l'air, retombe au sol (hauteur h). */
export function posDebris(d: Debris, age: number): { x: number; y: number; h: number; vivant: boolean } {
  const t = Math.max(0, age);
  const freine = (1 - Math.exp(-2.2 * t)) / 2.2;
  const h0 = d.v * 0.55;
  const h = Math.max(0, h0 * t - 4.5 * t * t);
  return { x: Math.cos(d.a) * d.v * freine, y: Math.sin(d.a) * d.v * freine, h, vivant: t < 1.4 };
}

/** Fissure : suite de points dans le repère de l'emprise (-1 à 1). */
export interface Fissure { pts: number[] }

/**
 * Fissures d'une construction au stade donné : aucune au stade 0, puis de plus en plus. Les
 * premières restent les mêmes d'un stade à l'autre (il ne s'ajoute que de nouvelles fissures).
 */
export function fissures(id: number, stade: StadeDegats): Fissure[] {
  const n = stade <= 0 ? 0 : stade === 1 ? 2 : stade === 2 ? 4 : 6;
  const out: Fissure[] = [];
  for (let i = 0; i < n; i++) {
    let x = (hache(id, 20 + i) - 0.5) * 1.5, y = (hache(id, 40 + i) - 0.5) * 1.5;
    const pts = [x, y];
    let a = hache(id, 60 + i) * TAU;
    for (let k = 0; k < 3; k++) {
      a += (hache(id, 80 + i * 3 + k) - 0.5) * 1.6;
      const l = 0.16 + hache(id, 100 + i * 3 + k) * 0.16;
      x += Math.cos(a) * l; y += Math.sin(a) * l;
      pts.push(x, y);
    }
    out.push({ pts });
  }
  return out;
}

/** Part des éléments (créneaux, tourelles) emportés à chaque stade. */
const PERTE = [0, 0.1, 0.3, 0.55, 1];

/** Vrai si l'élément `i` (créneau, tourelle) a disparu à ce stade : une fois perdu, il le reste aux stades suivants. */
export function elementManquant(id: number, i: number, stade: StadeDegats): boolean {
  return hache(id, 200 + i) < PERTE[stade];
}

/** Nombre de bouffées de fumée visibles : noire dès le stade 2, plus dense en feu. */
export function bouffeesFumee(stade: StadeDegats): number { return stade < 2 ? 0 : stade === 2 ? 3 : 5; }

/** Durée de l'effondrement en secondes, puis la ruine reste au sol. */
export const DUREE_EFFONDREMENT = 2.4;

export interface PhaseRuine {
  /** 0 à 1 pendant l'effondrement (la construction s'affaisse), 1 ensuite */
  chute: number;
  /** 0 à 1 : l'âge de la poussière (1 : dissipée) */
  poussiere: number;
  /** vrai quand il ne reste que la ruine */
  fini: boolean;
}

/** Phase d'une destruction `age` secondes après la chute. */
export function phaseRuine(age: number): PhaseRuine {
  const a = Math.max(0, age);
  return { chute: Math.min(1, a / 0.9), poussiere: Math.min(1, a / DUREE_EFFONDREMENT), fini: a >= DUREE_EFFONDREMENT };
}

/** Ruine mémorisée côté rendu (jamais dans la simulation). */
export interface Ruine { id: number; genre: GenreFort; x: number; y: number; depuis: number }

/** Plafond de ruines gardées en mémoire : au-delà, les plus anciennes sont oubliées. */
export const RUINES_MAX = 24;

/** Ajoute une ruine (une seule par identifiant) et oublie les plus anciennes au-delà du plafond. */
export function ajouterRuine(liste: Ruine[], r: Ruine): void {
  for (const q of liste) if (q.id === r.id) return;
  liste.push(r);
  while (liste.length > RUINES_MAX) liste.shift();
}

/** Durée de vie d'un impact d'acide qui grésille sur un mur, en secondes. */
export const DUREE_GRESILLEMENT = 1.3;

/** Vrai si un impact en (ix, iy) touche une construction centrée en (cx, cy), de demi-côté `demi`. */
export function impactSurFort(cx: number, cy: number, demi: number, ix: number, iy: number): boolean {
  return Math.abs(ix - cx) <= demi + 0.6 && Math.abs(iy - cy) <= demi + 0.6;
}
