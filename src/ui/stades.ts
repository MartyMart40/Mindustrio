/**
 * Textes des stades du cerveau : la liste des organes débloqués vient des données
 * (le stade de déblocage de chaque organe), jamais d’un texte recopié dans content.
 */
import { ORGANS, ORGAN_ORDER } from '../content/content';
import type { EvolutionDef } from '../content/content';

const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** Noms (en minuscules) des organes qui se débloquent exactement au stade n. */
export function organesDuStade(n: number): string[] {
  return ORGAN_ORDER.filter((o) => ORGANS[o].stage === n).map((o) => low(ORGANS[o].name));
}

function enumere(l: string[]): string {
  return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1];
}

/** La phrase « Débloque … » d’un passage de stade, calculée, ou '' si rien ne se débloque. */
export function phraseDeblocage(def: EvolutionDef): string {
  const l = def.toStage ? organesDuStade(def.toStage) : [];
  return l.length ? 'Débloque ' + enumere(l) + '.' : '';
}

/** Description d’une évolution pour l’écran : pour un stade, le texte de content puis la liste calculée. */
export function descAffichee(def: EvolutionDef): string {
  if (!def.toStage) return def.desc;
  const p = phraseDeblocage(def);
  return p ? def.desc + ' ' + p : def.desc;
}
