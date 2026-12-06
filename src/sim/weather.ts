/**
 * MÉTÉO (sim-08) : épisodes propres à certains biomes (poussière, cendres, crue), annoncés
 * 20 s avant. weatherMult est appelée aux quelques endroits concernés ; hors épisode elle
 * rend 1 sans rien calculer.
 */
import { FOUDRE, METEO, METEO_WARN } from '../content/content';
import type { MeteoDef } from '../content/content';
import { biomeRules } from './scale';
import { damageOrgan } from './organs';
import { rand } from './rng';
import { damageSegment } from './tentacles';
import type { GameState, MeteoId } from './types';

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

type Cible = NonNullable<NonNullable<GameState['weather']>['eclair']>['cible'];

/** Un éclair : tire le point d'impact, choisit la cible la plus exposée, applique l'effet, note l'éclair pour le rendu. */
export function foudroie(state: GameState, w: NonNullable<GameState['weather']>): void {
  const a = rand(state) * Math.PI * 2, d = FOUDRE.zone * Math.sqrt(rand(state));
  const px = state.brain.x + 0.5 + Math.cos(a) * d, py = state.brain.y + 0.5 + Math.sin(a) * d;
  const r2 = FOUDRE.rayon * FOUDRE.rayon;
  let cible: Cible = 'sol';
  let ix = px, iy = py;
  let best = r2;
  const vise = (x: number, y: number): boolean => {
    const dd = (x - px) * (x - px) + (y - py) * (y - py);
    if (dd >= best) return false;
    best = dd; ix = x; iy = y;
    return true;
  };
  let hid = 0, oid = 0, pid = 0, skey = 0;
  // les humains d'abord, puis les postes, les organes et les tentacules : le plus exposé gagne
  for (const h of state.humans.values()) if (h.hp > 0 && vise(h.x, h.y)) { cible = 'humain'; hid = h.id; }
  if (cible === 'sol') {
    best = r2;
    for (const p of state.outposts.values()) if (p.hp > 0 && vise(p.x + 0.5, p.y + 0.5)) { cible = 'bastion'; pid = p.id; }
  }
  if (cible === 'sol') {
    best = r2;
    for (const o of state.organs.values()) if (o.hp > 0 && vise(o.x + 0.5, o.y + 0.5)) { cible = 'organe'; oid = o.id; }
  }
  if (cible === 'sol') {
    best = r2;
    for (const [k, s] of state.segments) if (vise(s.x + 0.5, s.y + 0.5)) { cible = 'segment'; skey = k; }
  }
  if (cible === 'humain') {
    const h = state.humans.get(hid);
    if (h) h.hp -= FOUDRE.humain;
  } else if (cible === 'bastion') {
    const p = state.outposts.get(pid);
    if (p && !p.shielded) p.hp -= p.maxHp * FOUDRE.poste;
  } else if (cible === 'organe') {
    const o = state.organs.get(oid);
    if (o) damageOrgan(state, oid, o.maxHp * FOUDRE.organe);
  } else if (cible === 'segment') {
    const s = state.segments.get(skey);
    if (s) damageSegment(state, skey, rand(state) < FOUDRE.coupe ? s.hp + 1 : FOUDRE.segment);
  }
  const n = Math.floor(rand(state) * 65536);
  w.eclair = { t: state.tick, x: ix, y: iy, cible, n };
  state.events.push({ type: 'foudre', x: ix, y: iy, cible });
}

/** Orage en cours : prochain éclair quand son heure est venue. */
function tickFoudre(state: GameState, w: NonNullable<GameState['weather']>, debut: boolean): void {
  if (debut || w.foudre === undefined) {
    w.foudre = state.tick + FOUDRE.premier[0] + Math.floor(rand(state) * (FOUDRE.premier[1] - FOUDRE.premier[0] + 1));
    return;
  }
  if (state.tick < w.foudre) return;
  foudroie(state, w);
  w.foudre = state.tick + FOUDRE.ecart[0] + Math.floor(rand(state) * (FOUDRE.ecart[1] - FOUDRE.ecart[0] + 1));
}

/** Bac à sable : lance tout de suite un épisode de `kind`, même hors de son biome (il suit son cours jusqu'à sa fin). */
export function imposerMeteo(state: GameState, kind: MeteoId): void {
  const def = METEO[kind];
  const w: NonNullable<GameState['weather']> = { kind, until: state.tick + def.duree, next: 0 };
  w.next = w.until + pauseOf(state, def);
  state.weather = w;
  state.events.push({ type: 'meteo', kind, phase: 'debut' });
  if (kind === 'orage') tickFoudre(state, w, true);
}

/** Tire, annonce, commence et termine les épisodes du biome (rien sur un biome sans météo). */
export function tickWeather(state: GameState): void {
  let kind = biomeRules(state).meteo;
  // bac à sable : un épisode imposé hors de son biome va jusqu'au bout (fin comprise) avant que la météo du biome reprenne
  const w0 = state.weather;
  if (state.bac !== undefined && w0 !== undefined && w0.kind !== kind && state.tick <= w0.until) kind = w0.kind;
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
    if (kind === 'orage') tickFoudre(state, w, true);
  } else if (state.tick === w.until) {
    state.events.push({ type: 'meteo', kind, phase: 'fin' });
    delete w.foudre;
  } else if (kind === 'orage' && state.tick < w.until) tickFoudre(state, w, false);
}
