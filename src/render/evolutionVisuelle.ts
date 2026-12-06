/**
 * Évolution visuelle de la colonie : logique pure (sans canvas, sans DOM), lue par le renderer.
 * Rien ici ne touche la simulation : on lit seulement l'âge d'un organe (tic de pose), sa vie, les gènes
 * acquis et le stade du cerveau.
 *
 * - Maturité d'un organe : jeune, mûr, ancien (selon son âge).
 * - Palier de blessure : 0 intact, 1 fissure fine (sous 60 % de vie), 2 fissures étendues (sous 45 %),
 *   3 suintement (sous 30 %). La réparation fait remonter les paliers : les fissures se referment par étapes.
 * - Qualité : Basse sans détails ni blessures, Moyenne avec maturité et blessures mais sans suintement,
 *   Haute avec tout.
 * - Clé de cache des lutins : tout ce qui change l'image y entre, et les variantes sont regroupées
 *   (petite taille, qualité) pour que leur nombre reste de quelques dizaines au plus par type.
 */

export type QualiteEvo = 'basse' | 'moyenne' | 'haute';
export type Maturite = 0 | 1 | 2;
export type PalierBlessure = 0 | 1 | 2 | 3;

/** tics par seconde du jeu (TPS) */
const TPS = 30;
/** âge à partir duquel un organe est mûr, puis ancien (tics) : 4 minutes, puis 15 minutes de jeu */
export const SEUIL_MUR = 4 * 60 * TPS;
export const SEUIL_ANCIEN = 15 * 60 * TPS;

/** Vie (fraction) sous laquelle apparaissent les fissures fines, les fissures étendues, le suintement. */
export const SEUIL_BLESSURE: readonly [number, number, number] = [0.6, 0.45, 0.3];

/** En dessous de cette taille (pixels par tuile) les détails ne se lisent plus : variantes regroupées. */
export const TAILLE_DETAIL = 10;

/** Qualité d'après la préférence et l'état de dégradation automatique. */
export function qualiteEvo(pref: string, lowDetail: boolean): QualiteEvo {
  if (pref === 'basse') return 'basse';
  if (pref === 'moyenne' || (pref !== 'haute' && lowDetail)) return 'moyenne';
  return 'haute';
}

/** Palier de maturité selon l'âge en tics. Un organe sans date de pose (ancienne sauvegarde) est ancien. */
export function palierMaturite(age: number | undefined): Maturite {
  if (age === undefined || !Number.isFinite(age)) return 2;
  if (age >= SEUIL_ANCIEN) return 2;
  return age >= SEUIL_MUR ? 1 : 0;
}

/** Palier de blessure selon la fraction de vie (0 à 1). */
export function palierBlessure(frac: number): PalierBlessure {
  if (!(frac < SEUIL_BLESSURE[0])) return 0;
  if (frac >= SEUIL_BLESSURE[1]) return 1;
  return frac >= SEUIL_BLESSURE[2] ? 2 : 3;
}

/** Palier de blessure d'un organe (vie et vie maximale). */
export function palierBlessureOrgane(hp: number, maxHp: number): PalierBlessure {
  if (!(maxHp > 0) || !Number.isFinite(hp)) return 0;
  return palierBlessure(hp / maxHp);
}

// ------------------------------------------------------------------ gènes

export type Accent = 'aucun' | 'acide' | 'chitine' | 'epines' | 'spores' | 'glu' | 'oeufs';
export const ACCENTS: Accent[] = ['aucun', 'acide', 'chitine', 'epines', 'spores', 'glu', 'oeufs'];

/** Gènes qui colorent les détails des organes (ids réels de content.ts) : acide, plaques de chitine, épines... */
const GENE_ACCENT: Record<string, Accent> = {
  g_venin: 'acide', g_carapace: 'chitine', g_ronces: 'epines', g_spores: 'spores', g_glu: 'glu', g_gestation: 'oeufs',
};

/** Accent dominant : le gène le plus récemment acquis parmi ceux qui en portent un. */
export function accentGenes(genes: readonly string[] | undefined): Accent {
  if (!genes) return 'aucun';
  for (let i = genes.length - 1; i >= 0; i--) {
    const a = GENE_ACCENT[genes[i]];
    if (a) return a;
  }
  return 'aucun';
}

export type Couronne = 'epines' | 'cristaux';
const POINTES = new Set(['g_venin', 'g_ronces', 'g_fouet', 'g_carapace', 'g_meute', 'g_racine']);
const CRISTAUX = new Set(['g_cerveau', 'g_flux', 'g_secteur', 'g_veilleur', 'g_metabolisme', 'g_reserves', 'g_absorption', 'g_pousse']);

/** Couronne du cerveau au stade 3 : épines (gènes offensifs) ou cristaux (gènes de soutien). Égalité : épines. */
export function couronneGenes(genes: readonly string[] | undefined): Couronne {
  let p = 0, c = 0;
  if (genes) for (const id of genes) { if (POINTES.has(id)) p++; else if (CRISTAUX.has(id)) c++; }
  return c > p ? 'cristaux' : 'epines';
}

// ------------------------------------------------------------------ variantes de lutins

export interface VarianteOrgane {
  maturite: Maturite;
  blessure: PalierBlessure;
  /** vrai si le suintement (gouttes animées) est dessiné */
  suinte: boolean;
  accent: Accent;
}

export function varianteVide(): VarianteOrgane { return { maturite: 0, blessure: 0, suinte: false, accent: 'aucun' }; }

/**
 * Variante réellement dessinée selon la qualité et la taille à l'écran. Basse : rien. Moyenne : maturité et
 * blessures, jamais de suintement (palier 3 regroupé avec 2). Petite taille : plus de maturité, et toute
 * blessure se regroupe en un seul palier. Écrit dans `out` pour ne rien allouer à chaque image.
 */
export function varianteOrgane(q: QualiteEvo, maturite: Maturite, blessure: PalierBlessure, accent: Accent, d: number, out: VarianteOrgane): VarianteOrgane {
  if (q === 'basse') { out.maturite = 0; out.blessure = 0; out.suinte = false; out.accent = 'aucun'; return out; }
  const petit = d < TAILLE_DETAIL;
  out.maturite = petit ? 0 : maturite;
  out.accent = petit || maturite === 0 ? 'aucun' : accent;
  if (petit) { out.blessure = blessure > 0 ? 2 : 0; out.suinte = false; return out; }
  out.suinte = q === 'haute' && blessure === 3;
  out.blessure = !out.suinte && blessure === 3 ? 2 : blessure;
  return out;
}

const TABLE_CLES: string[] = [];
const INDEX_ACCENT: Record<Accent, number> = { aucun: 0, acide: 1, chitine: 2, epines: 3, spores: 4, glu: 5, oeufs: 6 };
function indexCle(v: VarianteOrgane): number {
  return ((v.maturite * 4 + v.blessure) * 2 + (v.suinte ? 1 : 0)) * 7 + INDEX_ACCENT[v.accent];
}

/**
 * Suffixe de clé de cache de la variante ('' pour l'organe nu : maturité 0, aucune blessure, aucun accent).
 * Chaque suffixe n'est fabriqué qu'une fois : aucune allocation ensuite.
 */
export function cleEvolution(v: VarianteOrgane): string {
  const i = indexCle(v);
  let s = TABLE_CLES[i];
  if (s === undefined) {
    s = v.maturite === 0 && v.blessure === 0 && !v.suinte && v.accent === 'aucun' ? ''
      : '|e' + v.maturite + v.blessure + (v.suinte ? 's' : '') + (v.accent === 'aucun' ? '' : v.accent);
    TABLE_CLES[i] = s;
  }
  return s;
}

/** Nombre maximal de variantes distinctes d'un type d'organe à une taille donnée (borne de mémoire, accent fixé par la colonie). */
export const VARIANTES_MAX = 3 * 4;

/** Vrai si la variante n'ajoute rien au dessin de base. */
export function varianteNue(v: VarianteOrgane): boolean {
  return v.maturite === 0 && v.blessure === 0 && v.accent === 'aucun';
}

// ------------------------------------------------------------------ cerveau

export interface EvolutionCerveau {
  /** circonvolutions profondes et réseau de veinules, 0 au stade 1 à 1 au stade 4 */
  relief: number;
  /** couronne d'épines ou de cristaux (0 jusqu'au stade 2, 1 au stade 3) */
  couronne: number;
  forme: Couronne;
  /** halo de filaments (0 jusqu'au stade 3, 1 au stade 4) */
  filaments: number;
  /** ouverture des yeux (0 jusqu'au stade 3, 1 au stade 4) */
  yeux: number;
}

function borne(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }

/**
 * Ce que le cerveau porte en plus selon son stade (éventuellement flottant, en transition), la qualité et les gènes.
 * Basse : seule la couronne (un tracé simple), sans relief, filaments ni yeux.
 */
export function evolutionCerveau(stade: number, q: QualiteEvo, genes: readonly string[] | undefined, out?: EvolutionCerveau): EvolutionCerveau {
  const s = Number.isFinite(stade) ? stade : 1;
  const basse = q === 'basse';
  const r = out ?? { relief: 0, couronne: 0, forme: 'epines' as Couronne, filaments: 0, yeux: 0 };
  r.relief = basse ? 0 : borne(s - 1, 0, 1) * 0.55 + borne(s - 2, 0, 2) * 0.225;
  r.couronne = borne(s - 2, 0, 1);
  // la forme ne dépend que des gènes : recalculée seulement s'ils changent (même tableau, même longueur)
  if (out !== undefined && genes === genesVus && (genes?.length ?? 0) === nGenesVus) r.forme = formeVue;
  else { r.forme = couronneGenes(genes); if (out !== undefined) { genesVus = genes; nGenesVus = genes?.length ?? 0; formeVue = r.forme; } }
  r.filaments = basse ? 0 : borne(s - 3, 0, 1);
  r.yeux = basse ? 0 : borne(s - 3, 0, 1);
  return r;
}
let genesVus: readonly string[] | undefined;
let nGenesVus = -1;
let formeVue: Couronne = 'epines';

/**
 * Ouverture d'un œil de 0 (fermé) à 1 (ouvert). `ouverture` vient du stade (yeux qui s'ouvrent), `t` est le
 * temps en secondes. Sans animation, l'œil reste ouvert à fond. Chaque œil clignote à son rythme.
 */
export function ouvertureOeil(ouverture: number, t: number, index: number, anime: boolean): number {
  const o = borne(ouverture, 0, 1);
  if (!anime || o <= 0) return o;
  const per = 3.6 + index * 1.3;
  const x = (((t + index * 1.7) % per) + per) % per;
  const dur = 0.22;
  if (x > dur) return o;
  // fermeture puis réouverture rapides : 1, 0, 1
  return o * Math.abs((x / dur) * 2 - 1);
}

/** Premier stade où le cerveau porte filaments et yeux animés. */
export const STADE_YEUX = 4;

/**
 * Le cerveau du stade 4 est figé (battement, filaments, clignement) en pause, en Effets réduits
 * et avec le mouvement réduit du système.
 */
export function cerveauFige(stade: number, calm: boolean, reduced: boolean, pause: boolean): boolean {
  return Number.isFinite(stade) && stade >= STADE_YEUX - 1e-3 && (calm || reduced || pause);
}
