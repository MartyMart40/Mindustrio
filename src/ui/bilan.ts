/** Bilan de planète : logique pure (sans DOM), affiché par la cinématique de conquête. */
import { DIFFICULTIES, ITEM_ORDER, STAGE_NAMES } from '../content/content';
import { TPS } from '../sim/types';
import type { GameState } from '../sim/types';
import { fmt, fmtDuration } from './dom';
import { planetName } from './planet';
import { heritageVue, listeCourte } from './regles';

export interface BilanLigne {
  k: string;
  /** texte final affiché */
  v: string;
  /** valeur numérique à faire monter de 0 (absent : le texte s'affiche tel quel) */
  n?: number;
  /** façon de mettre en forme la valeur pendant la montée */
  mode?: 'nombre' | 'duree';
}
export interface Bilan { titre: string; lignes: BilanLigne[]; medailles: string[] }

/** Seuils des médailles. */
export const MEDAILLES = { eclairSecondes: 90 * 60, carnassier: 500, glouton: 300 };

export function planetReport(state: GameState): Bilan {
  const lignes: BilanLigne[] = [];
  const sec = Math.max(0, state.tick / TPS);
  const num = (k: string, n: number): void => { if (Number.isFinite(n) && n > 0) lignes.push({ k, v: fmt(n), n, mode: 'nombre' }); };

  let absorbed = 0;
  for (const id of ITEM_ORDER) { const n = state.stats.absorbed[id]; if (Number.isFinite(n) && n > 0) absorbed += n; }

  const dif = DIFFICULTIES[state.difficulty];
  if (dif) lignes.push({ k: 'Difficulté', v: dif.name });
  lignes.push({ k: 'Durée', v: fmtDuration(sec), n: sec, mode: 'duree' });
  const repousses = Math.max(0, (state.waves.number || 1) - 1);
  if (repousses > 0) lignes.push({ k: 'Assauts repoussés', v: fmt(repousses), n: repousses, mode: 'nombre' });
  const stade = STAGE_NAMES[state.evo.stage];
  if (stade) lignes.push({ k: 'Stade atteint', v: stade });
  num('Humains tués', state.stats.humansKilled);
  num('Avant-postes détruits', state.stats.outpostsDestroyed);
  num('Animaux dévorés', state.stats.animalsEaten);
  num('Segments poussés', state.stats.segmentsGrown);
  num('Matière absorbée', absorbed);

  // sim-08 : ce que l'essaimage emporte
  const her = heritageVue(state).emporte;
  if (her.length) lignes.push({ k: 'Héritage emporté', v: listeCourte(her, 2) });

  const medailles: string[] = [];
  if (state.tick > 0 && sec < MEDAILLES.eclairSecondes) medailles.push('Éclair');
  if (state.stats.humansKilled > MEDAILLES.carnassier) medailles.push('Carnassier');
  if (state.stats.animalsEaten > MEDAILLES.glouton) medailles.push('Glouton');
  return { titre: planetName(state), lignes, medailles: medailles.slice(0, 3) };
}
