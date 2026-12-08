/**
 * Liste des organes d’un stade du cerveau : elle vient des données
 * (le stade de déblocage de chaque organe), jamais d’un texte recopié dans content.
 */
import { ORGANS, ORGAN_ORDER } from '../content/content';

const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** Noms (en minuscules) des organes qui se débloquent exactement au stade n. */
export function organesDuStade(n: number): string[] {
  return ORGAN_ORDER.filter((o) => ORGANS[o].stage === n).map((o) => low(ORGANS[o].name));
}
