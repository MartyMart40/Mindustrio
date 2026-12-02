/**
 * ÉVOLUTION et CERVEAU : achats dans l'arbre, stades, digestion lente du cerveau,
 * régénération, dégâts au cerveau.
 */
import { BRAIN, DIGEST, EVOLUTIONS, ORGANS, OVERDRIVE, STAGE_NAMES, TENTACLE } from '../content/content';
import type { EvolutionDef } from '../content/content';
import { canAfford, pay } from './stock';
import { growBrain, rebuildDerived } from './tentacles';
import type { CmdResult, Cost, GameState, ItemId, Mods } from './types';
import { TPS } from './types';

const BY_ID = new Map<string, EvolutionDef>(EVOLUTIONS.map((e) => [e.id, e]));

/** Dernier tic où 'cerveauTouche' a été émis (hors état : simple confort d'interface). */
const lastHitEvent = new WeakMap<GameState, number>();

/** Coût courant d'une évolution (tient compte du niveau pour les répétables). */
export function evolutionCost(state: GameState, id: string): Cost {
  const def = BY_ID.get(id);
  if (!def) return {};
  if (!def.repeatable) return { ...def.cost };
  const mult = Math.pow(def.costGrowth ?? 1, state.evo.levels[id] ?? 0);
  const cost: Cost = {};
  for (const k in def.cost) {
    cost[k as ItemId] = Math.ceil((def.cost[k as ItemId] as number) * mult - 1e-9);
  }
  return cost;
}

export function canEvolve(state: GameState, id: string): CmdResult {
  const def = BY_ID.get(id);
  if (!def) return { ok: false, reason: 'Évolution inconnue.' };
  const evo = state.evo;
  if (!def.repeatable && evo.done.includes(id)) return { ok: false, reason: 'Déjà acquise.' };
  // sim-03 : drapeau déjà posé (gène Racines amphibies) ; voie exclusive déjà choisie
  if (def.flag && evo[def.flag]) return { ok: false, reason: 'Déjà acquise.' };
  if (def.excludes) {
    for (const x of def.excludes) {
      if (evo.done.includes(x)) return { ok: false, reason: `Incompatible avec : ${BY_ID.get(x)?.name ?? x}.` };
    }
  }
  if (def.toStage !== undefined && evo.stage >= def.toStage) return { ok: false, reason: 'Stade déjà atteint.' };
  if (evo.stage < def.stage) {
    return { ok: false, reason: `Stade ${STAGE_NAMES[def.stage] ?? def.stage} requis.` };
  }
  if (def.requires) {
    for (const r of def.requires) {
      if (!evo.done.includes(r) && !(evo.levels[r] > 0)) {
        return { ok: false, reason: `Requiert : ${BY_ID.get(r)?.name ?? r}.` };
      }
    }
  }
  if (!canAfford(state, evolutionCost(state, id))) return { ok: false, reason: 'Ressources insuffisantes.' };
  return { ok: true };
}

/** Organes et segments suivent la nouvelle solidité : la vie gagnée est donnée. */
export function rescaleHp(state: GameState): void {
  const m = state.evo.mods.organHp;
  const wall = state.evo.mods.wallHp ?? 1;
  for (const s of state.segments.values()) {
    const maxHp = TENTACLE.hp[s.level] * m;
    if (maxHp > s.maxHp) s.hp += maxHp - s.maxHp;
    s.maxHp = maxHp;
    if (s.hp > maxHp) s.hp = maxHp;
  }
  for (const o of state.organs.values()) {
    const maxHp = ORGANS[o.type].hp * m * (ORGANS[o.type].blocks ? wall : 1);
    if (maxHp > o.maxHp) o.hp += maxHp - o.maxHp;
    o.maxHp = maxHp;
    if (o.hp > maxHp) o.hp = maxHp;
  }
}

/** Le cerveau suit son multiplicateur de vie (offrande, sim-04) : la vie gagnée est donnée. */
function rescaleBrain(state: GameState): void {
  const brain = state.brain;
  const size = BRAIN.sizes[state.evo.stage] ?? BRAIN.sizes[1];
  const maxHp = size.hp * state.evo.mods.brainHp;
  if (maxHp > brain.maxHp) { brain.hp += maxHp - brain.maxHp; brain.maxHp = maxHp; }
}

export function evolve(state: GameState, id: string): CmdResult {
  const check = canEvolve(state, id);
  if (!check.ok) return check;
  const def = BY_ID.get(id) as EvolutionDef;
  if (!pay(state, evolutionCost(state, id))) return { ok: false, reason: 'Ressources insuffisantes.' };
  const evo = state.evo;
  if (def.mods) {
    for (const k in def.mods) evo.mods[k as keyof Mods] += def.mods[k as keyof Mods] as number;
    if (def.mods.organHp || def.mods.wallHp) rescaleHp(state);
    // sim-03 : le tapis change de largeur, tout ce qui en dépend est recalculé
    if (def.mods.tapisRadius) { state.dirty = true; rebuildDerived(state); }
    if (def.mods.brainHp) rescaleBrain(state);
  }
  if (def.flag) evo[def.flag] = true;
  if (def.repeatable) evo.levels[id] = (evo.levels[id] ?? 0) + 1;
  else evo.done.push(id);
  if (def.toStage !== undefined && def.toStage > evo.stage) {
    evo.stage = def.toStage;
    growBrain(state);
    state.events.push({ type: 'stade', stage: evo.stage });
  }
  state.events.push({ type: 'evolution', id });
  return { ok: true };
}

// ================================================================ voies (sim-03)
/** État d'une option de voie : 'prise' (acquise), 'exclue' (l'autre l'est), 'libre'. */
export type VoieEtat = 'libre' | 'prise' | 'exclue';
/** Les paires de voies exclusives, dans l'ordre de EVOLUTIONS, avec l'état de chaque option. Pure. */
export function voies(state: GameState): { voie: string; options: { id: string; etat: VoieEtat }[] }[] {
  const out: { voie: string; options: { id: string; etat: VoieEtat }[] }[] = [];
  for (const e of EVOLUTIONS) {
    if (e.voie === undefined) continue;
    let pair = out.find((p) => p.voie === e.voie);
    if (pair === undefined) { pair = { voie: e.voie, options: [] }; out.push(pair); }
    const etat: VoieEtat = state.evo.done.includes(e.id) ? 'prise'
      : (e.excludes ?? []).some((x) => state.evo.done.includes(x)) ? 'exclue' : 'libre';
    pair.options.push({ id: e.id, etat });
  }
  return out;
}
// ================================================================ fin voies (sim-03)

/** Dégâts au cerveau-mère (événement 'cerveauTouche', limité à un par seconde). */
export function damageBrain(state: GameState, dmg: number): void {
  if (!(dmg > 0)) return;
  const brain = state.brain;
  brain.hp -= dmg;
  if (brain.hp < 0) brain.hp = 0;
  const last = lastHitEvent.get(state);
  if (last === undefined || state.tick - last >= TPS || state.tick < last) {
    lastHitEvent.set(state, state.tick);
    state.events.push({ type: 'cerveauTouche' });
  }
}

const RAW = Object.keys(DIGEST) as ItemId[];

// ================================================================ économie (sim-04)
/** Seuil de pourrissement courant : BRAIN.rot.above, plus perPoche par poche de réserve reliée et poussée. */
export function rotThreshold(state: GameState): number {
  let n = 0;
  for (const o of state.organs.values()) if (o.type === 'poche' && o.connected && o.building === 0) n++;
  return BRAIN.rot.above + n * BRAIN.rot.perPoche;
}

/** Vrai pendant les OVERDRIVE.ticks tics d'un surrégime. */
export function overdriveOn(state: GameState): boolean {
  const od = state.brain.overdrive;
  return od !== undefined && state.tick < od.until;
}

/** Vérifie sans rien modifier qu'un surrégime peut être lancé. */
export function canOverdrive(state: GameState): CmdResult {
  if (state.evo.stage < OVERDRIVE.stage) return { ok: false, reason: `Stade ${STAGE_NAMES[OVERDRIVE.stage]} requis.` };
  const od = state.brain.overdrive;
  if (od !== undefined && state.tick < od.until) return { ok: false, reason: 'Le surrégime est déjà lancé.' };
  if (od !== undefined && state.tick < od.ready) {
    return { ok: false, reason: `Le cerveau récupère encore ${Math.ceil((od.ready - state.tick) / TPS)} s.` };
  }
  if (state.stock.biomasse < OVERDRIVE.cost) return { ok: false, reason: `Il faut ${OVERDRIVE.cost} de biomasse.` };
  return { ok: true };
}

/** Lance le surrégime : paie, fixe la fin et la fin de récupération, événement 'surregime'. */
export function overdrive(state: GameState): CmdResult {
  const check = canOverdrive(state);
  if (!check.ok) return check;
  state.stock.biomasse -= OVERDRIVE.cost;
  const until = state.tick + OVERDRIVE.ticks;
  state.brain.overdrive = { until, ready: until + OVERDRIVE.recover };
  state.events.push({ type: 'surregime', on: true });
  return { ok: true };
}
// ================================================================ fin économie (sim-04)

/** Digestion lente du minerai brut en stock, régénération du cerveau. */
export function tickBrain(state: GameState): void {
  const brain = state.brain;
  if (brain.hp > 0 && brain.hp < brain.maxHp) {
    brain.hp += (BRAIN.regenPerSec * state.evo.mods.brainRegen * (overdriveOn(state) ? OVERDRIVE.regen : 1)) / TPS;
    if (brain.hp > brain.maxHp) brain.hp = brain.maxHp;
  }

  // métabolisme : une fois par seconde
  if (state.tick % TPS === 0) {
    const u = BRAIN.upkeep;
    const cost = (state.segments.size * u.perSegment + state.organs.size * u.perOrgan + state.creatures.size * u.perCreature)
      * state.evo.mods.upkeep;
    brain.upkeep = cost;
    if (state.stock.biomasse < BRAIN.forage.below) state.stock.biomasse += BRAIN.forage.perSec;
    state.stock.biomasse -= cost;
    brain.famine = state.stock.biomasse <= 0;
    if (brain.famine) { state.stock.biomasse = 0; brain.hp -= u.famineDamagePerSec; }
    // pourrissement des réserves au-delà du seuil (sim-04)
    const above = state.stock.biomasse - rotThreshold(state);
    const rot = above > 0 ? above * BRAIN.rot.rate : 0;
    state.stock.biomasse -= rot;
    brain.rot = rot;
  }
  // fin du surrégime (sim-04)
  if (brain.overdrive !== undefined && state.tick === brain.overdrive.until) state.events.push({ type: 'surregime', on: false });

  // le compteur ne tourne que s'il y a du minerai à digérer
  let any = false;
  for (let i = 0; i < RAW.length; i++) if (state.stock[RAW[i]] >= 1) { any = true; break; }
  if (!any) { brain.digest = 0; return; }
  brain.digest += state.evo.mods.brainDigest;
  if (brain.digest < BRAIN.digestTicks) return;
  brain.digest = 0;
  // alterne entre les minerais présents, d'un cycle à l'autre
  const turn = Math.floor(state.tick / BRAIN.digestTicks);
  for (let i = 0; i < RAW.length; i++) {
    const raw = RAW[(turn + i) % RAW.length];
    if (state.stock[raw] >= 1) {
      state.stock[raw] -= 1;
      state.stock[DIGEST[raw] as ItemId] += 1;
      return;
    }
  }
}
