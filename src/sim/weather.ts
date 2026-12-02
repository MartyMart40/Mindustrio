/**
 * MÉTÉO (sim-08) : épisodes propres à certains biomes (poussière, cendres, crue), annoncés
 * 20 s avant. weatherMult est appelée aux quelques endroits concernés ; hors épisode elle
 * rend 1 sans rien calculer.
 */
import { METEO, METEO_WARN } from '../content/content';
import type { MeteoDef } from '../content/content';
import { biomeRules } from './scale';
import { rand } from './rng';
import type { GameState } from './types';

/** Effet météo lisible par weatherMult. */
export type WeatherKey = keyof MeteoDef['effets'];

/** Vrai pendant un épisode météo. */
export function weatherOn(state: GameState): boolean {
  const w = state.weather;
  return w !== undefined && state.tick < w.until;
}

/** Multiplicateur de l'effet `key` (1 hors épisode, ou si l'épisode n'a pas cet effet). */
export function weatherMult(state: GameState, key: WeatherKey): number {
  const w = state.weather;
  if (w === undefined || state.tick >= w.until) return 1;
  return METEO[w.kind].effets[key] ?? 1;
}

/** Pause tirée entre deux épisodes. */
function pauseOf(state: GameState, def: MeteoDef): number {
  return def.pause[0] + Math.floor(rand(state) * (def.pause[1] - def.pause[0] + 1));
}

/** Tire, annonce, commence et termine les épisodes du biome (rien sur un biome sans météo). */
export function tickWeather(state: GameState): void {
  const kind = biomeRules(state).meteo;
  if (kind === undefined) return;
  const def = METEO[kind];
  let w = state.weather;
  if (w === undefined || w.kind !== kind) {
    // première pause : au moins l'annonce complète avant le premier épisode
    w = state.weather = { kind, until: 0, next: state.tick + Math.max(METEO_WARN + 1, pauseOf(state, def)) };
  }
  if (state.tick === w.next - METEO_WARN) state.events.push({ type: 'meteo', kind, phase: 'annonce' });
  if (state.tick >= w.next) {
    w.until = state.tick + def.duree;
    w.next = w.until + pauseOf(state, def);
    state.events.push({ type: 'meteo', kind, phase: 'debut' });
  } else if (state.tick === w.until) {
    state.events.push({ type: 'meteo', kind, phase: 'fin' });
  }
}
