/**
 * ÉVOLUTION et CERVEAU : achats dans l'arbre, stades, digestion lente du cerveau,
 * régénération, dégâts au cerveau.
 */
import { adnEffet } from './adn';
import { BRAIN, CREATURES, creatureLoad, DIGEST, EVOLUTIONS, ORGANS, OVERDRIVE, PONT, RECIPES, STAGE_NAMES, TENTACLE } from '../content/content';
import type { EvolutionDef } from '../content/content';
import { arbreChocEntretien, arbreRabais } from './arbre';
import { jeuneEpargne } from './epargne';
import { canAfford, pay } from './stock';
import { meduseCharge } from './meduse';
import { ouvriereCharge } from './ouvrieres';
import { pontCharge } from './pont';
import { rucheCharge } from './ruche';
import { vessieCharge } from './vessie';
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
  if (!def.repeatable) {
    const c: Cost = { ...def.cost };
    // sim-08 : le premier stade coûte moitié prix sur les planètes suivantes
    if (id === 'stade2' && (state.planet ?? 1) > 1) for (const k in c) c[k as ItemId] = Math.ceil((c[k as ItemId] as number) * LATER_STADE2);
    return c;
  }
  const mult = Math.pow(def.costGrowth ?? 1, state.evo.levels[id] ?? 0);
  const cost: Cost = {};
  for (const k in def.cost) {
    cost[k as ItemId] = Math.ceil((def.cost[k as ItemId] as number) * mult - 1e-9);
  }
  return cost;
}

/**
 * Méthane réellement nécessaire pour payer une évolution : son coût direct, plus celui du
 * neurogel qui manque encore (la glande le fabrique à partir de méthane, recette de RECIPES).
 * Le stock de méthane peut rester à zéro tant que les glandes le transforment : lire `manque`
 * pour savoir combien il reste à absorber avant que l'évolution soit payable.
 */
export function methaneBudget(state: GameState, id: string): { direct: number; viaGel: number; besoin: number; stock: number; manque: number } {
  const cost = evolutionCost(state, id);
  const direct = cost.methane ?? 0;
  const perGel = RECIPES.find((r) => r.out === 'neurogel')?.in.methane ?? 0;
  const viaGel = perGel * Math.max(0, (cost.neurogel ?? 0) - state.stock.neurogel);
  const besoin = direct + viaGel;
  return { direct, viaGel, besoin, stock: state.stock.methane, manque: Math.max(0, besoin - state.stock.methane) };
}

export function canEvolve(state: GameState, id: string): CmdResult {
  const def = BY_ID.get(id);
  if (!def) return { ok: false, reason: 'Évolution inconnue.' };
  const evo = state.evo;
  if (!def.repeatable && evo.done.includes(id)) return { ok: false, reason: 'Déjà acquise.' };
  if (def.maxLevel !== undefined && (evo.levels[id] ?? 0) >= def.maxLevel) return { ok: false, reason: 'Niveau maximal atteint.' };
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
    const maxHp = (s.aerien === true ? PONT.hp : TENTACLE.hp[s.level]) * m; // la liane aérienne reste fragile
    if (maxHp > s.maxHp) s.hp += maxHp - s.maxHp;
    s.maxHp = maxHp;
    if (s.hp > maxHp) s.hp = maxHp;
  }
  for (const o of state.organs.values()) {
    const maxHp = ORGANS[o.type].hp * m * (ORGANS[o.type].blocks ? wall : 1) * (1 + adnEffet(state.evo.mods, o.type).pv); // ADN : Carapaces et rang 4 des Dards
    if (maxHp > o.maxHp) o.hp += maxHp - o.maxHp;
    o.maxHp = maxHp;
    if (o.hp > maxHp) o.hp = maxHp;
  }
}

/** Plaques chitineuses : les créatures déjà écloses gagnent la vie en plus (la vie gagnée est donnée). */
function rescaleCreatures(state: GameState): void {
  const m = state.evo.mods;
  for (const c of state.creatures.values()) {
    const maxHp = Math.round(CREATURES[c.type].hp * (m.creatureHp + m.plates));
    if (maxHp > c.maxHp) c.hp += maxHp - c.maxHp;
    c.maxHp = maxHp;
    if (c.hp > maxHp) c.hp = maxHp;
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
  applyEvolution(state, def);
  if (def.toStage !== undefined) awakenLegacy(state); // sim-08 : l'héritage attend parfois un stade
  return { ok: true };
}

/** Ajoute des mods à l'état et recalcule ce qui en dépend (vie des organes, tapis, cerveau). */
export function applyMods(state: GameState, mods: Partial<Mods>): void {
  const evo = state.evo;
  for (const k in mods) evo.mods[k as keyof Mods] += mods[k as keyof Mods] as number;
  if (mods.organHp || mods.wallHp || mods.adnEpine || mods.adnAiguillon || mods.adnParoi) rescaleHp(state);
  // sim-03 : le tapis change de largeur, tout ce qui en dépend est recalculé
  if (mods.tapisRadius) { state.dirty = true; rebuildDerived(state); }
  if (mods.brainHp) rescaleBrain(state);
  if (mods.plates) rescaleCreatures(state);
}

/** Effets d'une évolution, sans payer : ceux d'un achat (evolve) comme d'un héritage (sim-08). */
function applyEvolution(state: GameState, def: EvolutionDef): void {
  const evo = state.evo;
  if (def.mods) applyMods(state, def.mods);
  if (def.flag) evo[def.flag] = true;
  if (def.repeatable) evo.levels[def.id] = (evo.levels[def.id] ?? 0) + 1;
  else evo.done.push(def.id);
  if (def.toStage !== undefined && def.toStage > evo.stage) {
    evo.stage = def.toStage;
    growBrain(state);
    state.events.push({ type: 'stade', stage: evo.stage });
  }
  state.events.push({ type: 'evolution', id: def.id });
}

/** Bac à sable : amène le cerveau au stade `n` (1 à 4) gratuitement, par les mêmes effets que les évolutions de stade. */
export function stadeDepart(state: GameState, n: number): void {
  for (const def of EVOLUTIONS) {
    if (def.toStage === undefined || def.toStage > n || def.toStage <= state.evo.stage) continue;
    applyEvolution(state, def);
  }
  awakenLegacy(state);
}

// ================================================================ héritage (sim-08)
/** Coût du stade Racine sur les planètes suivantes. */
export const LATER_STADE2 = 0.5;
/** Stade où se réveillent les mutations répétables héritées (Cortex). */
export const LEGACY_LEVELS_STAGE = 4;

/**
 * Réveille gratuitement les évolutions héritées dont le stade est atteint (et les prérequis
 * acquis), par le même code qu'un achat : événements 'evolution' puis 'heritage'. Les niveaux
 * répétables hérités se réveillent ensemble au stade Cortex. Appelé à la création de la
 * planète, à chaque passage de stade, et une fois par seconde par sûreté.
 */
export function awakenLegacy(state: GameState): void {
  const evo = state.evo;
  let left = state.legacy;
  for (let progress = true; left !== undefined && left.length > 0 && progress;) {
    progress = false;
    const keep: string[] = [];
    for (const id of left) {
      const def = BY_ID.get(id);
      if (!def || def.repeatable || def.toStage !== undefined || evo.done.includes(id)) { progress = true; continue; }
      if ((def.excludes ?? []).some((x) => evo.done.includes(x))) { progress = true; continue; }
      const ready = evo.stage >= def.stage && (def.requires ?? []).every((r) => evo.done.includes(r) || evo.levels[r] > 0);
      if (!ready) { keep.push(id); continue; }
      if (def.flag && evo[def.flag]) evo.done.push(id); // déjà donné par un gène : rien à appliquer
      else applyEvolution(state, def);
      state.events.push({ type: 'heritage', id });
      progress = true;
    }
    left = keep;
  }
  state.legacy = left !== undefined && left.length > 0 ? left : undefined;
  const lv = state.legacyLevels;
  if (lv !== undefined) {
    // les rangs d'ADN (plein) se réveillent dès leur stade ; les autres niveaux répétables, au stade Cortex
    for (const id of Object.keys(lv).sort()) {
      const def = BY_ID.get(id);
      if (!def || !def.repeatable) { delete lv[id]; continue; }
      if (evo.stage < (def.plein === true ? def.stage : LEGACY_LEVELS_STAGE)) continue;
      const n = Math.min(lv[id], def.maxLevel ?? lv[id]);
      for (let i = 0; i < n; i++) applyEvolution(state, def);
      if (n > 0) state.events.push({ type: 'heritage', id });
      delete lv[id];
    }
    if (Object.keys(lv).length === 0) state.legacyLevels = undefined;
  }
}

/** Ce que l'essaimage emporte : évolutions non répétables hors stades et voies, et moitié des niveaux. */
export function legacyOf(state: GameState): { legacy: string[]; legacyLevels: Record<string, number> } {
  const legacy: string[] = [];
  for (const id of [...state.evo.done, ...(state.legacy ?? [])]) {
    const def = BY_ID.get(id);
    if (!def || def.repeatable || def.toStage !== undefined || def.voie !== undefined || legacy.includes(id)) continue;
    legacy.push(id);
  }
  const legacyLevels: Record<string, number> = {};
  const levels: Record<string, number> = { ...state.evo.levels };
  for (const id in state.legacyLevels ?? {}) levels[id] = Math.max(levels[id] ?? 0, (BY_ID.get(id)?.plein === true ? 1 : 2) * (state.legacyLevels?.[id] ?? 0));
  for (const id of Object.keys(levels).sort()) {
    const def = BY_ID.get(id);
    const keep = def?.plein === true ? levels[id] ?? 0 : Math.floor((levels[id] ?? 0) / 2); // ADN : les rangs passent pleins
    if (keep > 0 && def?.repeatable) legacyLevels[id] = keep;
  }
  return { legacy, legacyLevels };
}
// ================================================================ fin héritage (sim-08)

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
    const cost = (state.segments.size * u.perSegment + state.organs.size * u.perOrgan + (creatureLoad(state) + meduseCharge(state) + ouvriereCharge(state) + pontCharge(state) + rucheCharge(state) + vessieCharge(state)) * u.perCreature)
      * state.evo.mods.upkeep * arbreChocEntretien(state) * jeuneEpargne(state) - arbreRabais(state); // Arbre-monde : aura (rabais) et choc de sa chute ; jeûne de l'épargne
    brain.upkeep = cost;
    if (state.stock.biomasse < BRAIN.forage.below) state.stock.biomasse += BRAIN.forage.perSec;
    if (state.stock.biomasse < BRAIN.rescue.below) state.stock.biomasse += BRAIN.rescue.perSec;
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
