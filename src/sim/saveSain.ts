import { ANIMALS, BASE_MODS, CREATURES, DIFFICULTIES, HUMANS, METEO, ORGANS } from '../content/content';
import { emptyStock } from './stock';
import type { GameState, Stock } from './types';

/**
 * Assainissement d'une sauvegarde lue : tout ce qui est abîmé (type inattendu, nombre absent, NaN devenu null,
 * négatif, entité tronquée) est écarté ou ramené à une valeur sûre, pour que la partie reste jouable.
 * Aucun tirage au sort : la simulation reste déterministe.
 */

const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const positif = (v: unknown, defaut = 0): number => (fini(v) && v >= 0 ? v : defaut);

/** Garde, dans une table d'entités, celles qui sont des objets avec une position et des points de vie finis (et un type connu s'il y a une table). */
function garder<T>(m: Map<number, T>, types: Record<string, unknown> | null, vie: boolean): void {
  for (const [id, e] of [...m.entries()]) {
    const o = e as unknown as Record<string, unknown> | null;
    const ok = fini(id) && objet(o) && fini(o.x) && fini(o.y)
      && (types === null || (typeof o.type === 'string' && Object.prototype.hasOwnProperty.call(types, o.type)))
      && (!vie || (fini(o.hp) && fini(o.maxHp)));
    if (!ok) m.delete(id);
    else if (o!.id !== id) o!.id = id; // l'identifiant de l'entité est sa clé dans la table (un id abîmé fausserait les cibles et les copies)
  }
}

/** Les cinq tables d'entités : une entrée abîmée est retirée, les autres sont gardées. */
export function assainirEntites(state: GameState): void {
  garder(state.animals, ANIMALS, false);
  garder(state.creatures, CREATURES, true);
  garder(state.humans, HUMANS, true);
  garder(state.organs, ORGANS, true);
  garder(state.outposts, null, true);
  if (Array.isArray(state.sites)) state.sites = state.sites.filter((s) => objet(s) && fini(s.x) && fini(s.y) && typeof s.kind === 'string' && fini(s.progress));
  else delete state.sites;
}

/** Remet un stock sain : chaque ressource est un nombre fini, jamais négatif. */
export function stockSain(brut: unknown): Stock {
  const out = emptyStock();
  if (objet(brut)) for (const k of Object.keys(out) as (keyof Stock)[]) out[k] = positif(brut[k]);
  return out;
}

/** Nombres de la carrière, de la vague, de l'évolution et du cerveau, états annexes (convoi, pluie de météores, météo). */
export function assainirNombres(state: GameState): void {
  // cerveau : sans position ni vie finies la partie est perdue d'avance
  const b = state.brain;
  if (!fini(b.x) || !fini(b.y) || !fini(b.maxHp) || b.maxHp <= 0) throw new Error('Sauvegarde incompatible');
  b.hp = fini(b.hp) ? Math.max(0, Math.min(b.hp, b.maxHp)) : b.maxHp;
  if (!fini(b.digest)) b.digest = 0;
  for (const k of ['upkeep', 'rot', 'myc', 'lash'] as const) if (b[k] !== undefined && !fini(b[k])) delete b[k];
  if (b.r !== undefined && !(fini(b.r) && b.r >= 1)) delete b.r;
  if (b.famine !== undefined && typeof b.famine !== 'boolean') delete b.famine;
  if (b.overdrive !== undefined && !(objet(b.overdrive) && fini(b.overdrive.until) && fini(b.overdrive.ready))) delete b.overdrive;

  // compteurs
  const s = state.stats;
  s.humansKilled = positif(s.humansKilled); s.outpostsDestroyed = positif(s.outpostsDestroyed);
  s.animalsEaten = positif(s.animalsEaten); s.segmentsGrown = positif(s.segmentsGrown);
  s.absorbed = stockSain(s.absorbed); s.produced = stockSain(s.produced);
  const c = state.career as unknown as Record<string, unknown>;
  for (const k of Object.keys(c)) c[k] = positif(c[k]);
  state.reprisal = positif(state.reprisal);
  state.planet = fini(state.planet) && state.planet >= 1 ? Math.floor(state.planet) : 1;
  if (!Object.prototype.hasOwnProperty.call(DIFFICULTIES, state.difficulty)) state.difficulty = 'normal';
  if (!Array.isArray(state.genes)) state.genes = [];
  state.genes = state.genes.filter((g) => typeof g === 'string');
  if (!Array.isArray(state.scars)) state.scars = [];
  state.scars = state.scars.filter((x) => objet(x));
  state.conquered = state.conquered === true;
  if (!fini(state.calmBonus) || state.calmBonus <= 0) state.calmBonus = 1;
  for (const k of ['boons', 'paliers', 'legacy'] as const) {
    const v = state[k];
    if (v !== undefined) state[k] = Array.isArray(v) ? v.filter((x) => typeof x === 'string') : (k === 'legacy' ? undefined : []);
  }
  if (state.legacy === undefined) delete state.legacy;
  if (state.legacyLevels !== undefined && !objet(state.legacyLevels)) delete state.legacyLevels;
  if (state.bossSlain !== undefined && !Array.isArray(state.bossSlain)) delete state.bossSlain;
  if (state.ui !== undefined && !objet(state.ui)) delete state.ui;

  // évolution : stade fini, modificateurs numériques
  const e = state.evo;
  if (!(fini(e.stage) && e.stage >= 1)) e.stage = 1;
  e.done = Array.isArray(e.done) ? e.done.filter((x) => typeof x === 'string') : [];
  if (!objet(e.levels)) e.levels = {};
  for (const k of Object.keys(e.levels)) if (!fini(e.levels[k])) delete e.levels[k];
  const mods = e.mods as unknown as Record<string, unknown>;
  for (const k of Object.keys(BASE_MODS) as (keyof typeof BASE_MODS)[]) if (typeof mods[k] !== typeof BASE_MODS[k] || (typeof mods[k] === 'number' && !fini(mods[k]))) mods[k] = BASE_MODS[k];

  // assaut en cours
  const w = state.waves;
  if (w.phase !== 'calme' && w.phase !== 'assaut') w.phase = 'calme';
  w.number = fini(w.number) && w.number >= 1 ? Math.floor(w.number) : 1;
  // minuteries : seulement finies (un compte à rebours peut être négatif)
  if (!fini(w.timer)) w.timer = 0;
  if (!fini(w.spawnTimer)) w.spawnTimer = 0;
  w.alerte = positif(w.alerte);
  if (!fini(w.dir)) w.dir = 0;
  if (typeof w.mechaDone !== 'boolean') w.mechaDone = w.number > 10;
  if (w.boss !== undefined && w.boss !== null && !Object.prototype.hasOwnProperty.call(HUMANS, w.boss)) delete w.boss;
  w.queue = w.queue.filter((h) => typeof h === 'string' && Object.prototype.hasOwnProperty.call(HUMANS, h));

  // états annexes : un état abîmé est oublié (absent d'une ancienne sauvegarde, il se reforme au tic suivant)
  if (state.convoi !== undefined && !(objet(state.convoi) && fini(state.convoi.next) && fini(state.convoi.count) && fini(state.convoi.pillages))) delete state.convoi;
  const m = state.meteores;
  if (m !== undefined && !(objet(m) && fini(m.next) && fini(m.count) && fini(m.relies) && fini(m.voles) && Array.isArray(m.frags) && m.frags.every((f) => objet(f) && fini(f.x) && fini(f.y)))) delete state.meteores;
  const me = state.weather;
  if (me !== undefined && !(objet(me) && typeof me.kind === 'string' && Object.prototype.hasOwnProperty.call(METEO, me.kind) && fini(me.until) && fini(me.next))) delete state.weather;
  if (state.alarm !== undefined && !(objet(state.alarm) && fini(state.alarm.x) && fini(state.alarm.y) && fini(state.alarm.tick))) delete state.alarm;
  if (state.rucheLoin !== undefined && !fini(state.rucheLoin)) delete state.rucheLoin;
}
