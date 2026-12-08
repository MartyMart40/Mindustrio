/**
 * Voix des bibittes du joueur : logique pure (sans Web Audio, sans DOM).
 * Couche continue « essaim » pilotée par ce qui est à l'écran, et choix des sons ponctuels par grande famille.
 * Le hasard et l'horloge sont fournis par l'appelant.
 */
import { PARTS_ESSAIM } from './mixage';

/** Grande famille sonore d'une bibitte. */
export type Famille = 'rampant' | 'volant' | 'mega';

/** Ce qu'il faut savoir d'un type de bibitte pour la ranger (sous-ensemble de CreatureDef). */
export interface TraitsBibitte { flying?: boolean; mega?: boolean }

/** Famille d'une bibitte : méga d'abord, puis volant, sinon rampant (au sol, y compris les fouisseuses). */
export function familleDe(def: TraitsBibitte | undefined): Famille {
  if (def?.mega) return 'mega';
  if (def?.flying) return 'volant';
  return 'rampant';
}

/** Ce qui est visible à l'écran : volants, rampants au sol, méga-bibittes. */
export interface Visibles { volants: number; rampants: number; megas: number }

/** Poids d'une bibitte dans la densité (un moucheron minuscule compte moins qu'une libellule). */
export function poidsDensite(poids: number | undefined): number {
  if (poids === undefined || !Number.isFinite(poids)) return 1;
  return Math.max(0.1, Math.min(2, poids));
}

/** Échelle (en bibittes) des courbes : à une échelle de volants visibles, environ les deux tiers du niveau. */
export const ECHELLE_VOLANTS = 14;
export const ECHELLE_RAMPANTS = 18;

/** Courbe douce et saturante : 0 pour rien, tend vers 1 sans jamais le dépasser. */
export function courbeDensite(n: number, echelle: number): number {
  if (!(n > 0) || !(echelle > 0)) return 0;
  return Math.min(1, 1 - Math.exp(-n / echelle));
}

/** Niveau (0 à 1) du ronron grave : dès qu'une méga est visible, un peu plus si elles sont plusieurs. */
export function niveauRonron(megas: number): number {
  if (!(megas >= 1)) return 0;
  return Math.min(1, 0.7 + 0.1 * (Math.min(megas, 4) - 1));
}

/** Gains relatifs (0 à 1) des voix de la couche essaim, plus les paramètres de densité. */
export interface GainsEssaim {
  /** bourdon des volants */
  bourdon: number;
  /** grouillement des rampants */
  pattes: number;
  /** ronron des méga */
  ronron: number;
  /** vitesse du battement d'ailes (Hz) : plus de volants, plus de battements qui se chevauchent */
  battement: number;
  /** écart de hauteur entre les ailes (cents) : un seul volant est net, un nuage est flou */
  ecart: number;
  /** vitesse du grouillement (Hz) */
  fourmille: number;
}

export function gainsEssaim(v: Visibles): GainsEssaim {
  const d = courbeDensite(v.volants, ECHELLE_VOLANTS);
  const dr = courbeDensite(v.rampants, ECHELLE_RAMPANTS);
  return {
    bourdon: d,
    pattes: dr,
    ronron: niveauRonron(v.megas),
    battement: 7 + 9 * d,
    ecart: 6 + 34 * d,
    fourmille: 9 + 10 * dr,
  };
}

/** Niveau global de la couche (0 à 1) : somme pondérée des voix, jamais au-delà de 1. */
export function niveauGlobalEssaim(g: GainsEssaim): number {
  const [pb, pp, pr] = PARTS_ESSAIM;
  return Math.min(1, g.bourdon * pb + g.pattes * pp + g.ronron * pr);
}

/** Cadre (marges comprises) dans lequel une bibitte compte comme visible. */
export interface Cadre { x0: number; y0: number; x1: number; y1: number }

export function dansCadre(x: number, y: number, c: Cadre): boolean {
  return x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1;
}

/** Bibitte à ranger dans le décompte : position, traits du type, poids, caché sous terre. */
export interface BibitteVue { x: number; y: number; traits: TraitsBibitte; poids?: number; enfouie?: boolean }

/** Décompte des bibittes visibles. Les fouisseuses sous terre se taisent. */
export function compterVisibles(liste: Iterable<BibitteVue>, cadre: Cadre): Visibles {
  const v: Visibles = { volants: 0, rampants: 0, megas: 0 };
  for (const b of liste) {
    if (b.enfouie || !dansCadre(b.x, b.y, cadre)) continue;
    const f = familleDe(b.traits);
    if (f === 'mega') v.megas++;
    else if (f === 'volant') v.volants += poidsDensite(b.poids);
    else v.rampants += poidsDensite(b.poids);
  }
  return v;
}

// ------------------------------------------------------------------ sons ponctuels

/** Cri d'éclosion par famille (la méga garde son grand cri d'éclosion, déjà annoncé par l'événement de la simulation). */
export function criEclosion(f: Famille): 'criRampant' | 'criVolant' | 'mega' {
  return f === 'mega' ? 'mega' : f === 'volant' ? 'criVolant' : 'criRampant';
}

/** Types dont l'éclosion ne fait pas de cri propre : nuées (déjà un bourdonnement) et spores (volée). */
export const SANS_CRI_ECLOSION: readonly string[] = ['moucheron', 'spore'];

/** Intervalle minimal (ms) entre deux rugissements de la même méga. */
export const ECART_RUGISSEMENT_MS = 20000;

/** Le rugissement peut-il sonner ? Une fois toutes les 20 s au plus par méga. */
export function peutRugir(maintenant: number, dernier: number | undefined, ecart = ECART_RUGISSEMENT_MS): boolean {
  return dernier === undefined || maintenant - dernier >= ecart;
}

/** Une méga entre en combat quand elle passe de « sans cible » à « avec cible ». */
export function entreEnCombat(cibleAvant: number, cibleMaintenant: number): boolean {
  return cibleAvant === 0 && cibleMaintenant !== 0;
}

/** Hauteur de base (Hz) de la stridulation selon la famille : les volants crissent plus aigu. Null pour une méga. */
export function hauteurStridulation(f: Famille): number | null {
  if (f === 'mega') return null;
  return f === 'volant' ? 5200 : 3300;
}

/** Probabilité de stridulation d'une mort quand il y en a eu beaucoup récemment (de 1 vers un plancher de 0,15). */
export function chanceStridulation(mortsRecentes: number): number {
  if (!(mortsRecentes > 0)) return 1;
  return Math.max(0.15, 1 / (1 + mortsRecentes * 0.5));
}

// ------------------------------------------------------------------ noctules

/** Ce que l’interface retient d’une noctule d’un passage à l’autre : endormie au perchoir, éblouie. */
export interface EtatNoctule { perche: boolean; ebloui: boolean }

/** Ce qui vient de changer chez une noctule : elle se réveille (la nuit tombe) ou elle vient d’être éblouie. */
export type ChangementNoctule = 'reveil' | 'eblouie' | null;

/** Compare deux états successifs : le réveil prime sur l’éblouissement (une noctule endormie n’est jamais éblouie). */
export function changementNoctule(avant: EtatNoctule, apres: EtatNoctule): ChangementNoctule {
  if (avant.perche && !apres.perche) return 'reveil';
  if (!avant.ebloui && apres.ebloui) return 'eblouie';
  return null;
}

/** Volume du cri de réveil selon le nombre de noctules qui se réveillent ensemble : un essaim crie plus, sans dépasser 1. */
export function volumeReveil(n: number): number {
  if (!(n >= 1)) return 0;
  return Math.min(1, 0.5 + 0.07 * (Math.min(n, 8) - 1));
}

/** Nombre maximal de petits cris d’éblouissement par passage (un projecteur qui frappe tout l’essaim ne fait pas un chœur). */
export const MAX_EBLOUIES_PAR_PASSAGE = 2;

/** Intervalle minimal (ms) entre deux froissements d’ailes. */
export const ECART_AILES_MS = 2600;

/** Le froissement d’ailes peut-il sonner ? Il faut au moins une noctule éveillée à l’écran. */
export function peutFroisser(maintenant: number, dernier: number, eveillees: number, ecart = ECART_AILES_MS): boolean {
  return eveillees > 0 && maintenant - dernier >= ecart;
}
