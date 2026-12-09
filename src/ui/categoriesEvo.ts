/**
 * Panneau Évolution : les évolutions rangées en catégories, calculées depuis les données (stade, voie, répétable
 * sans fin, branche). Logique pure, sans DOM : le rendu et l'état replié/déplié (mémorisé) sont dans hud.ts.
 */
import type { EvolutionDef } from '../content/content';

export type CategorieEvoId = 'stades' | 'voies' | 'cerveau' | 'croissance' | 'defense' | 'creatures' | 'adn' | 'sansfin';

export interface CategorieEvo { id: CategorieEvoId; nom: string; resume: string }

/** Dans l'ordre d'affichage. */
export const CATEGORIES_EVO: readonly CategorieEvo[] = [
  { id: 'stades', nom: 'Stades', resume: 'Le cerveau grandit' },
  { id: 'voies', nom: 'Voies', resume: 'Un choix exclusif par stade' },
  { id: 'cerveau', nom: 'Cerveau et économie', resume: 'Digestion, entretien, régénération' },
  { id: 'croissance', nom: 'Croissance et réseau', resume: 'Racines, flux, franchissements' },
  { id: 'defense', nom: 'Défense', resume: 'Organes plus portants et plus solides' },
  { id: 'adn', nom: 'ADN', resume: 'Dépense l’ADN (carré ambre) : rangs par famille d’organes, gardés d’une planète à l’autre' },
  { id: 'creatures', nom: 'Créatures', resume: 'Meutes, couvées, bibittes' },
  { id: 'sansfin', nom: 'Mutations sans fin', resume: 'Améliorations répétables, sans plafond' },
];

/** Catégorie d'une évolution : stade et voie d'abord, puis les mutations sans fin, puis la branche. */
export function categorieEvo(def: EvolutionDef): CategorieEvoId {
  if (def.famille !== undefined) return 'adn';
  if (def.toStage) return 'stades';
  if (def.voie) return 'voies';
  if (def.repeatable && def.maxLevel === undefined) return 'sansfin';
  switch (def.branch) {
    case 'cerveau': return 'cerveau';
    case 'tentacules': return 'croissance';
    case 'defense': return 'defense';
    default: return 'creatures';
  }
}

/** Les évolutions de chaque catégorie, dans l'ordre du contenu (les catégories vides sont omises). */
export function evolutionsParCategorie(defs: readonly EvolutionDef[]): { cat: CategorieEvo; defs: EvolutionDef[] }[] {
  return CATEGORIES_EVO
    .map((cat) => ({ cat, defs: defs.filter((d) => categorieEvo(d) === cat.id) }))
    .filter((g) => g.defs.length > 0);
}

/** Texte du compteur : « 3 / 7 acquises ». */
export function compteurCategorie(acquises: number, total: number): string {
  return acquises + ' / ' + total + (acquises > 1 ? ' acquises' : ' acquise');
}

const CLE_PREFIXE = 'voracine.evoCat.';
type Lecture = Pick<Storage, 'getItem'> | null | undefined;
type Ecriture = Pick<Storage, 'setItem'> | null | undefined;

/** Vrai si la catégorie est repliée (par défaut dépliée, aussi si le stockage est indisponible). */
export function categorieRepliee(st: Lecture, id: CategorieEvoId): boolean {
  try { return !!st && st.getItem(CLE_PREFIXE + id) === 'replie'; } catch { return false; }
}

export function memoriserCategorie(st: Ecriture, id: CategorieEvoId, replie: boolean): void {
  try { if (st) st.setItem(CLE_PREFIXE + id, replie ? 'replie' : 'deplie'); } catch { /* stockage indisponible */ }
}
