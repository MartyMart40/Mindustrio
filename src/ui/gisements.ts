/** Gisements au doigt : textes et petit choix, sans DOM. */
import { gisementsLibres } from '../sim/gisements';
import type { Gisement } from '../sim/gisements';
import type { GameState } from '../sim/types';
import type { GrowthPlan, NodeKind, Pt } from '../sim/types';
import { proposalText } from './pousse';
import type { BarreProposition } from './pousse';

export const AUCUN_GISEMENT = 'Aucun gisement libre par ici. Déplace la vue.';
export const LIBELLE_GISEMENT = 'Gisement';
export const LIBELLE_AUTRE = 'Autre';
export const LIBELLE_POUSSER_ICI = 'Pousser ici';

/** « Arbres », « Fer », « Or », « Méthane », « Ichor » (« Gisement » pour un type inconnu). */
export function nomGisement(kind: NodeKind): string {
  switch (kind as number) {
    case 1: return 'Arbres';
    case 2: return 'Fer';
    case 3: return 'Or';
    case 4: return 'Méthane';
    case 5: return 'Ichor';
    default: return LIBELLE_GISEMENT;
  }
}

/** Texte de la barre : le nom du gisement devant le texte ordinaire de la proposition. */
export function texteGisement(g: Gisement, plan: GrowthPlan, biomasse: number): BarreProposition {
  const b = proposalText(plan, biomasse);
  return { ...b, text: nomGisement(g.kind) + ', ' + b.text };
}

/** Le gisement après celui posé sur `courant` (retour au premier après le dernier) ; le premier si `courant` est null ou absent de la liste ; null si la liste est vide. */
export function gisementSuivant(liste: Gisement[], courant: Pt | null): Gisement | null {
  if (!liste.length) return null;
  if (!courant) return liste[0];
  const i = liste.findIndex((g) => g.x === courant.x && g.y === courant.y);
  return i < 0 ? liste[0] : liste[(i + 1) % liste.length];
}

/** Vrai si `p` est la cible d'un gisement de la liste. */
export function estGisement(liste: Gisement[], p: Pt | null): boolean {
  return p !== null && liste.some((g) => g.x === p.x && g.y === p.y);
}

/** Genre de gisement visé par la cible d'un objectif (« fer », « or », « methane », « ichor »), ou null. */
export function genreDeCible(cible: string | undefined): NodeKind | null {
  switch (cible) {
    case 'fer': return 2 as NodeKind;
    case 'or': return 3 as NodeKind;
    case 'methane': return 4 as NodeKind;
    case 'ichor': return 5 as NodeKind;
    default: return null;
  }
}

/** Remet en tête les gisements du genre demandé par l'objectif, sans changer l'ordre relatif des autres (liste identique sinon). */
export function prioriserGenre(liste: Gisement[], cible: string | undefined): Gisement[] {
  const k = genreDeCible(cible);
  if (k === null || !liste.some((g) => g.kind === k)) return liste;
  return [...liste.filter((g) => g.kind === k), ...liste.filter((g) => g.kind !== k)];
}

/** Demi-côté (tuiles) de la recherche élargie autour du cerveau quand le genre voulu n'est pas dans la vue. */
export const RAYON_LOIN = 64;

/**
 * Les gisements que le bouton Gisement fait défiler : ceux autour de la vue, le genre voulu par l'objectif en tête.
 * Si l'objectif veut de l'or, du fer... et qu'aucun n'est près de la vue, on cherche autour du cerveau, puis on
 * se rabat sur la cible que montre le bouton Voir (`but`) : le bouton ne propose jamais des arbres pour de l'or.
 */
export function gisementsVoulus(state: GameState, centre: Pt, cible: string | undefined, but: Pt | null): Gisement[] {
  let liste: Gisement[] = [];
  try { liste = gisementsLibres(state, centre); } catch { liste = []; }
  const k = genreDeCible(cible);
  if (k === null) return liste;
  if (!liste.some((g) => g.kind === k)) {
    let loin: Gisement[] = [];
    try { loin = gisementsLibres(state, { x: state.brain.x, y: state.brain.y }, { rayon: RAYON_LOIN, max: 40 }); } catch { loin = []; }
    const voulus = loin.filter((g) => g.kind === k).slice(0, 3);
    if (voulus.length) liste = voulus.concat(liste);
    else if (but) {
      const dist = Math.round(Math.hypot(but.x - state.brain.x, but.y - state.brain.y));
      liste = [{ x: but.x, y: but.y, kind: k, tuiles: 1, reste: 0, dist }].concat(liste);
    }
  }
  return prioriserGenre(liste, cible);
}
