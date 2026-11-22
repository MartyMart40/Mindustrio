/**
 * ÉVOLUTION et CERVEAU : achats dans l'arbre, stades, digestion lente du cerveau,
 * régénération, dégâts au cerveau.
 */
import { BRAIN, DIGEST, EVOLUTIONS, ORGANS, STAGE_NAMES, TENTACLE } from '../content/content';
import type { EvolutionDef } from '../content/content';
import { canAfford, pay } from './stock';
import { growBrain } from './tentacles';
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
function rescaleHp(state: GameState): void {
  const m = state.evo.mods.organHp;
  for (const s of state.segments.values()) {
    const maxHp = TENTACLE.hp[s.level] * m;
    if (maxHp > s.maxHp) s.hp += maxHp - s.maxHp;
    s.maxHp = maxHp;
    if (s.hp > maxHp) s.hp = maxHp;
  }
  for (const o of state.organs.values()) {
    const maxHp = ORGANS[o.type].hp * m;
    if (maxHp > o.maxHp) o.hp += maxHp - o.maxHp;
    o.maxHp = maxHp;
    if (o.hp > maxHp) o.hp = maxHp;
  }
}

export function evolve(state: GameState, id: string): CmdResult {
  const check = canEvolve(state, id);
  if (!check.ok) return check;
  const def = BY_ID.get(id) as EvolutionDef;
  if (!pay(state, evolutionCost(state, id))) return { ok: false, reason: 'Ressources insuffisantes.' };
  const evo = state.evo;
  if (def.mods) {
    for (const k in def.mods) evo.mods[k as keyof Mods] += def.mods[k as keyof Mods] as number;
    if (def.mods.organHp) rescaleHp(state);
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

/** Digestion lente du minerai brut en stock, régénération du cerveau. */
export function tickBrain(state: GameState): void {
  const brain = state.brain;
  if (brain.hp > 0 && brain.hp < brain.maxHp) {
    brain.hp += (BRAIN.regenPerSec * state.evo.mods.brainRegen) / TPS;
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
  }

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
