/**
 * Bruitages : logique pure (aucun DOM, aucun WebAudio).
 * Catégories et limites de voix, variation déterministe à chaque déclenchement, atténuation selon la distance
 * au centre de l'écran et le zoom, regroupement des sons identiques demandés au même instant, canard de l'ambiance.
 * La synthèse est dans bruitagesSynth.ts, les recettes dans bruitagesRecettes.ts.
 */

/** Famille d'un bruitage : chacune a son bus, sa part de réverbération et sa limite de voix. */
export type Categorie = 'interface' | 'colonie' | 'combat' | 'choc' | 'voix' | 'mega' | 'alerte' | 'ambiant';

export const CATEGORIES: readonly Categorie[] = ['interface', 'colonie', 'combat', 'choc', 'voix', 'mega', 'alerte', 'ambiant'];

const PAR_CATEGORIE: Readonly<Record<Categorie, readonly string[]>> = {
  interface: ['ui', 'uiOuvre', 'uiFerme', 'uiOutil', 'uiValide', 'refus', 'conseil', 'gain'],
  colonie: ['pousse', 'organe', 'pose', 'retire', 'absorbe', 'jonction', 'cerveau', 'croissance', 'coupe', 'famine', 'adaptation'],
  combat: ['tir', 'tirHumain', 'acide', 'mort', 'dard', 'fwoump', 'flamme', 'brouille', 'fuseeSiffle', 'fuseePop', 'fanalAllume', 'fanalEteint', 'bombeChute', 'zepSiffle', 'rouleauSifflet', 'gyroAlerte', 'gyroRafale', 'gyroRotor', 'moissonScie', 'moissonCoupe', 'moissonSurchauffe', 'phareBourdon', 'phareExtinction', 'phareLanterne', 'pompePlante', 'pompeAspire', 'pompeRend', 'regieRepli', 'regieAntenne', 'arriveRouleau', 'arriveGyro', 'arriveMoisson', 'arrivePhare', 'arrivePompe', 'arriveRegie', 'arrivePortique', 'portiqueBip', 'portiqueImpact', 'arriveExcav', 'excavCreuse', 'excavBourrage', 'phareFaisceau', 'krakenClaque', 'tempeteEclair'],
  choc: ['explosion', 'bombe', 'bombePloc', 'zepBombe', 'surgit', 'bossPas', 'bossCanon', 'debarque', 'impact'],
  voix: ['criRampant', 'criVolant', 'stridule', 'nuee', 'ruche', 'libelluleBourdon', 'archeAiles', 'noctuleReveil', 'noctuleAiles', 'noctuleEbloui', 'noctuleEclot'],
  mega: ['mega', 'serpent', 'rugissement', 'krakenGronde', 'archeEnvol', 'arbre', 'tempeteVent'],
  alerte: ['assaut', 'alerte', 'repousse', 'stade', 'evolution', 'defaite', 'essaim', 'bastion', 'forteresse', 'conquete', 'site', 'avantPoste', 'boss', 'bossChute', 'chute', 'comete', 'eclipse'],
  ambiant: [],
};

const INDEX = new Map<string, Categorie>();
for (const c of CATEGORIES) for (const n of PAR_CATEGORIE[c]) INDEX.set(n, c);

/** Catégorie d'un bruitage (un nom inconnu est rangé avec l'ambiance). */
export function categorieDe(nom: string): Categorie { return INDEX.get(nom) ?? 'ambiant'; }

/** Nombre de sons d'une même catégorie qui peuvent sonner ensemble (un son compte une fois, quelles que soient ses couches). */
export const MAX_PAR_CATEGORIE: Readonly<Record<Categorie, number>> = {
  interface: 2, colonie: 3, combat: 4, choc: 3, voix: 2, mega: 2, alerte: 4, ambiant: 4,
};
/** Plafond de sons vivants toutes catégories confondues (les sons prioritaires passent quand même). */
export const MAX_SONS = 12;
/** Plafond de nœuds vivants des bruitages ponctuels : au-delà, tout son non prioritaire est refusé. */
export const MAX_NOEUDS = 84;

/** Sons de monde : atténués et assourdis selon la distance au centre de l'écran et le zoom. */
const MONDE = new Set<Categorie>(['combat', 'choc', 'voix', 'mega']);
const MONDE_EN_PLUS = new Set<string>(['coupe', 'jonction', 'cerveau']);
export function estSonDeMonde(nom: string): boolean { return MONDE.has(categorieDe(nom)) || MONDE_EN_PLUS.has(nom); }

/** Part envoyée à la réverbération partagée, par catégorie (0 : sec). */
export const ENVOI_REVERB: Readonly<Record<Categorie, number>> = {
  interface: 0.04, colonie: 0.14, combat: 0.12, choc: 0.2, voix: 0.16, mega: 0.3, alerte: 0.12, ambiant: 0.16,
};

/* ---------- hasard déterministe ---------- */

/** Mélange deux entiers en un tirage dans [0, 1[ (même entrée, même sortie). */
export function tirage(graine: number, n: number): number {
  let h = (graine ^ Math.imul(n + 1, 0x9E3779B1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/** Empreinte entière d'un nom (FNV-1a). */
export function empreinte(nom: string): number {
  let h = 0x811C9DC5;
  for (let i = 0; i < nom.length; i++) { h ^= nom.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** Amplitude de la variation par catégorie : hauteur, durée, volume (fraction autour de 1). */
export const AMPLITUDE: Readonly<Record<Categorie, readonly [number, number, number]>> = {
  interface: [0.012, 0, 0.03],
  colonie: [0.06, 0.1, 0.08],
  combat: [0.08, 0.12, 0.1],
  choc: [0.08, 0.12, 0.08],
  voix: [0.09, 0.12, 0.1],
  mega: [0.04, 0.06, 0.05],
  alerte: [0, 0, 0],
  ambiant: [0.05, 0.08, 0.06],
};

export interface Variation {
  /** facteur de hauteur autour de 1 */
  hauteur: number;
  /** facteur de durée autour de 1 */
  duree: number;
  /** facteur de volume autour de 1 */
  volume: number;
  /** variante 0, 1 ou 2 : jamais deux fois la même de suite pour un même son */
  variante: number;
  /** tirages bruts dans [0, 1[ pour les détails d'une recette (décalage du bruit, couche facultative) */
  u: readonly [number, number, number];
}

export const NEUTRE: Variation = { hauteur: 1, duree: 1, volume: 1, variante: 0, u: [0.5, 0.5, 0.5] };

/**
 * Variation anti-répétition : une suite déterministe par son, à partir d'une graine locale.
 * Deux Variateur de même graine donnent exactement la même suite ; rien ne dépend de Math.random.
 */
export class Variateur {
  private rang = new Map<string, number>();
  private derniere = new Map<string, number>();
  constructor(private graine = 0x5EED) {}

  suivante(nom: string): Variation {
    const i = this.rang.get(nom) ?? 0;
    this.rang.set(nom, i + 1);
    const g = (this.graine ^ empreinte(nom)) >>> 0;
    const [ah, ad, av] = AMPLITUDE[categorieDe(nom)];
    const u0 = tirage(g, i * 5), u1 = tirage(g, i * 5 + 1), u2 = tirage(g, i * 5 + 2), u3 = tirage(g, i * 5 + 3), u4 = tirage(g, i * 5 + 4);
    const avant = this.derniere.get(nom);
    let variante = Math.floor(u3 * 3);
    if (variante === avant) variante = (variante + 1 + Math.floor(u4 * 2)) % 3;
    this.derniere.set(nom, variante);
    return {
      hauteur: 1 + (u0 * 2 - 1) * ah,
      duree: 1 + (u1 * 2 - 1) * ad,
      volume: 1 + (u2 * 2 - 1) * av,
      variante,
      u: [u4, tirage(g, i * 5 + 5), tirage(g, i * 5 + 6)],
    };
  }

  /** repart du début (nouvelle partie) */
  reset(): void { this.rang.clear(); this.derniere.clear(); }
}

/* ---------- distance et zoom ---------- */

/** zoom de référence (pixels par tuile) : à ce zoom et au centre, un son n'est ni atténué ni filtré */
export const ZOOM_REF = 22;
/** fréquence de coupure sans filtre (le passe-bas n'est pas créé au-dessus de SEUIL_FILTRE) */
export const COUPURE_MAX = 18000;
export const COUPURE_MIN = 700;
export const SEUIL_FILTRE = 15000;
/** distance normalisée d'un son hors champ dont on ne connaît pas la position */
export const DIST_HORS_CHAMP = 1.6;

export interface Cadre { x: number; y: number; w: number; h: number; zoom: number }

export interface Ecoute {
  /** distance normalisée au centre de l'écran : 0 au centre, 1 au bord, plus de 1 hors champ */
  dist: number;
  /** panoramique -1 (gauche) à 1 (droite) */
  pan: number;
}

/** Place un point du monde (tuiles) par rapport à l'écran : distance normalisée au centre et panoramique. */
export function ecouteDe(wx: number, wy: number, c: Cadre): Ecoute {
  const z = Number.isFinite(c.zoom) && c.zoom > 0 ? c.zoom : ZOOM_REF;
  const dx = ((wx - c.x) * z) / Math.max(1, c.w / 2);
  const dy = ((wy - c.y) * z) / Math.max(1, c.h / 2);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { dist: DIST_HORS_CHAMP, pan: 0 };
  // norme « presque carrée » : 1 sur les bords, un peu plus dans les coins
  const dist = Math.pow(Math.pow(Math.abs(dx), 4) + Math.pow(Math.abs(dy), 4), 0.25);
  return { dist, pan: Math.max(-1, Math.min(1, dx)) };
}

export interface Attenuation {
  /** facteur de volume 0..1 */
  gain: number;
  /** coupure du passe-bas en Hz (COUPURE_MAX : pas de filtre) */
  coupure: number;
}

/**
 * Volume et coupure d'un son de monde : plus il est loin du centre de l'écran, ou plus la vue est dézoomée,
 * plus il est faible et sourd. Monotone dans les deux sens, jamais nul (un combat hors champ s'entend encore un peu).
 */
export function attenuationMonde(dist: number, zoom: number): Attenuation {
  const d = Number.isFinite(dist) ? Math.max(0, Math.min(4, dist)) : DIST_HORS_CHAMP;
  const z = Number.isFinite(zoom) && zoom > 0 ? Math.max(0.2, Math.min(2, zoom / ZOOM_REF)) : 1;
  const gd = Math.max(0.14, 1 / (1 + 0.55 * d * d));
  const gz = Math.min(1, 0.55 + 0.45 * Math.pow(z, 0.7));
  const cd = 1 / (1 + 1.5 * d * d);
  const cz = Math.min(1, Math.pow(z, 1.15));
  return { gain: gd * gz, coupure: Math.max(COUPURE_MIN, COUPURE_MAX * cd * cz) };
}

/** Atténuation due au zoom seul (son de monde dont la position est inconnue). */
export function attenuationZoom(zoom: number): Attenuation { return attenuationMonde(0, zoom); }

/**
 * Distance estimée d'un son joué par l'ancienne interface (volume et panoramique seulement) :
 * le panoramique donne l'écart horizontal, un volume faible signale le hors champ.
 */
export function distanceEstimee(vol: number, pan: number): number {
  if (vol < 0.45) return DIST_HORS_CHAMP;
  return Math.min(1, Math.abs(Number.isFinite(pan) ? pan : 0));
}

/* ---------- regroupement ---------- */

export interface Demande { nom: string; vol: number; pan: number; dist: number | null }

export interface Groupe extends Demande {
  /** nombre de demandes fondues dans ce son */
  n: number;
  /** richesse 1 à RICHESSE_MAX : couches de plus dans la recette, à la place d'autant de sons séparés */
  richesse: number;
}

export const RICHESSE_MAX = 3;

/** Gain d'un groupe de n sons identiques : il grossit un peu, bien moins vite que n sons superposés. */
export function gainGroupe(n: number): number {
  if (!(n > 1)) return 1;
  return Math.min(1.45, 1 + 0.16 * Math.log2(n));
}

/**
 * Fond les demandes d'un même instant : un seul son par nom, plus riche, placé au barycentre (pondéré par le volume)
 * et à la distance du plus proche. L'ordre de première apparition est gardé.
 */
export function regrouper(demandes: readonly Demande[]): Groupe[] {
  const parNom = new Map<string, { g: Groupe; poids: number; panPondere: number }>();
  const ordre: Groupe[] = [];
  for (const d of demandes) {
    if (!(d.vol > 0)) continue;
    const e = parNom.get(d.nom);
    if (!e) {
      const g: Groupe = { nom: d.nom, vol: d.vol, pan: d.pan, dist: d.dist, n: 1, richesse: 1 };
      parNom.set(d.nom, { g, poids: d.vol, panPondere: d.pan * d.vol });
      ordre.push(g);
      continue;
    }
    e.g.n++;
    e.g.vol = Math.max(e.g.vol, d.vol);
    e.poids += d.vol; e.panPondere += d.pan * d.vol;
    if (d.dist !== null) e.g.dist = e.g.dist === null ? d.dist : Math.min(e.g.dist, d.dist);
  }
  for (const e of parNom.values()) {
    if (e.g.n > 1) {
      e.g.pan = e.poids > 0 ? e.panPondere / e.poids : 0;
      e.g.richesse = Math.min(RICHESSE_MAX, e.g.n);
      e.g.vol = Math.min(1.5, e.g.vol * gainGroupe(e.g.n));
    }
  }
  return ordre;
}

/* ---------- limiteur par catégorie ---------- */

/**
 * Compte les sons vivants par catégorie (un son compte une fois). `demander` refuse quand la catégorie ou le total
 * est plein ; un son prioritaire passe toujours, mais il est compté. Les temps sont en millisecondes.
 */
export class LimiteurCategories {
  private fins = new Map<Categorie, number[]>();
  constructor(private max: Readonly<Record<Categorie, number>> = MAX_PAR_CATEGORIE, private total = MAX_SONS) {}

  private purge(now: number): void {
    for (const l of this.fins.values()) {
      let k = 0;
      for (let i = 0; i < l.length; i++) if (l[i] > now) l[k++] = l[i];
      l.length = k;
    }
  }

  /** sons vivants d'une catégorie à l'instant now */
  vivants(cat: Categorie, now: number): number {
    this.purge(now);
    return this.fins.get(cat)?.length ?? 0;
  }

  /** sons vivants, toutes catégories */
  totalVivants(now: number): number {
    this.purge(now);
    let n = 0;
    for (const l of this.fins.values()) n += l.length;
    return n;
  }

  /** Vrai si un son de cette catégorie peut partir à l'instant now (un son prioritaire passe toujours). */
  libre(cat: Categorie, now: number, prioritaire = false): boolean {
    if (prioritaire) return true;
    this.purge(now);
    if ((this.fins.get(cat)?.length ?? 0) >= this.max[cat]) return false;
    let n = 0;
    for (const x of this.fins.values()) n += x.length;
    return n < this.total;
  }

  /** Compte un son de cette catégorie jusqu'à l'instant finMs. */
  occuper(cat: Categorie, finMs: number): void {
    let l = this.fins.get(cat);
    if (!l) { l = []; this.fins.set(cat, l); }
    l.push(finMs);
  }

  /** libre() puis occuper() : vrai si le son est accepté (et alors compté pendant dureeMs). */
  demander(cat: Categorie, now: number, dureeMs: number, prioritaire = false): boolean {
    if (!this.libre(cat, now, prioritaire)) return false;
    this.occuper(cat, now + Math.max(0, dureeMs));
    return true;
  }

  reset(): void { this.fins.clear(); }
}

/* ---------- canard de l'ambiance ---------- */

export interface Canard {
  /** facteur appliqué au bus d'ambiance pendant l'alerte (1 : rien) */
  facteur: number;
  /** durée du creux en secondes, avant le retour en fondu */
  duree: number;
}

const SANS_CANARD: Canard = { facteur: 1, duree: 0 };
const CANARDS: Readonly<Record<string, Canard>> = {
  assaut: { facteur: 0.5, duree: 1.6 },
  alerte: { facteur: 0.6, duree: 0.5 },
  repousse: { facteur: 0.6, duree: 0.6 },
  boss: { facteur: 0.45, duree: 2.2 },
  bossChute: { facteur: 0.5, duree: 2.4 },
  mega: { facteur: 0.55, duree: 2.2 },
  serpent: { facteur: 0.6, duree: 1.8 },
  krakenGronde: { facteur: 0.6, duree: 1.8 },
  arbre: { facteur: 0.55, duree: 2.4 },
  stade: { facteur: 0.6, duree: 1.2 },
  conquete: { facteur: 0.5, duree: 2 },
  defaite: { facteur: 0.5, duree: 2.4 },
};

/** Creux léger de l'ambiance (biome, essaim, nappe) pendant une alerte : jamais sous 0,45, rien pour les sons courants. */
export function canardAmbiance(nom: string): Canard { return CANARDS[nom] ?? SANS_CANARD; }
