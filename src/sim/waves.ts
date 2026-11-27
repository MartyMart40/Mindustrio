/**
 * ASSAUTS : niveau d'alerte, minuterie, direction annoncée, composition, apparition.
 */
import { CONQUEST, DIFFICULTIES, HUMANS, ORGANS, WAVES } from '../content/content';
import { planetScale } from './scale';
import { spawnHuman } from './combat';
import { marchSeconds } from './path';
import { rand } from './rng';
import type { GameState, HumanId, Outpost } from './types';
import { NodeKind, TPS } from './types';
import { nodeAt } from './world';

/** types du tirage ordinaire : le titan n'en fait jamais partie. */
const TYPES: HumanId[] = ['soldat', 'incinerateur', 'drone', 'marcheur', 'eclaireur', 'sapeur', 'artilleur', 'barge'];
/** poids de tirage de base de chaque type. */
const BASE_WEIGHT: Record<HumanId, number> = {
  soldat: 6, incinerateur: 2.5, drone: 2, marcheur: 1, titan: 0,
  eclaireur: 2, sapeur: 1.2, artilleur: 0.8, barge: 0.5,
};
/** tics entre deux recalculs de l'alerte. */
const ALERTE_EVERY = 30;
/** un assaut dont il reste des humains se termine quand même après ce délai sans apparition. */
const ASSAULT_TIMEOUT = 90 * TPS;
/** écart latéral maximal des apparitions (tuiles). */
const LATERAL = 8;
/** un assaut sur BOSS_EVERY est un assaut de boss. */
export const BOSS_EVERY = 10;
/** plafond d'unités par assaut : au-delà, le budget part en unités plus lourdes. */
const MAX_UNITS = 300;

/** Niveau d'alerte courant, selon WAVES.alerte. Pur. */
export function computeAlerte(state: GameState): number {
  const w = WAVES.alerte;
  // un arbre compte très peu : c'est en vidant les gisements qu'on alarme la colonie
  let rooted = 0;
  for (const s of state.segments.values()) if (s.rooted && s.connected) {
    const n = nodeAt(state, s.x, s.y);
    rooted += n && n.kind === NodeKind.Arbre ? w.treeFactor : 1;
  }
  let evolutions = state.evo.done.length;
  for (const k in state.evo.levels) evolutions += state.evo.levels[k];
  return w.perRooted * rooted
    + w.perOrgan * state.organs.size
    + w.perCreature * state.creatures.size
    + w.perStage * (state.evo.stage - 1)
    + w.perEvolution * evolutions
    + w.perMinute * (state.tick / TPS / 60)
    + w.perOutpostKilled * state.stats.outpostsDestroyed;
}

/** Budget de l'assaut numéro n pour ce niveau d'alerte (doublé tous les 10 assauts). */
function budgetFor(n: number, alerte: number): number {
  // les premiers assauts sont adoucis : la colonie met du temps à prendre la menace au sérieux
  const ramp = Math.min(1, WAVES.rampStart + WAVES.rampPerWave * n);
  const b = (WAVES.budgetBase + WAVES.budgetPerWave * n + alerte * WAVES.budgetPerAlerte) * ramp;
  return Math.floor(n % 10 === 0 ? b * 2 : b);
}

/** Poids de tirage adaptés à la défense du joueur. */
function weights(state: GameState, budget: number): Record<HumanId, number> {
  let ground = 0, air = 0, walls = 0, linked = 0;
  for (const s of state.segments.values()) if (s.connected) linked++;
  for (const o of state.organs.values()) {
    const def = ORGANS[o.type];
    if (def.blocks) walls++;
    if (def.range) {
      if (def.hitsGround) ground++;
      if (def.hitsAir) air++;
    }
  }
  const w = { ...BASE_WEIGHT };
  // beaucoup de défenses au sol et peu d'aiguillons : les humains passent par les airs
  w.drone *= 1 + Math.min(2.5, Math.max(0, ground - 2 * air) / 5);
  // beaucoup de parois : lance-flammes
  w.incinerateur *= 1 + Math.min(2.5, walls / 8);
  // gros budgets : plus d'unités lourdes plutôt qu'une marée de soldats
  w.marcheur *= 1 + budget / 60;
  w.drone *= 1 + budget / 240;
  // sim-01 : beaucoup de parois, des sapeurs ; beaucoup de défenses au sol, des artilleurs ;
  // un grand réseau, des éclaireurs ; des aiguillons nombreux découragent barges et drones
  w.sapeur *= 1 + Math.min(2.5, walls / 8);
  if (ground > 12) w.artilleur *= 1 + Math.min(2, (ground - 12) / 10);
  if (linked > 400) w.eclaireur *= 1 + Math.min(2, (linked - 400) / 400);
  if (air >= 6) { w.barge *= 0.5; w.drone *= 0.7; } else w.barge *= 1.5;
  return w;
}

/** Dépense le budget de l'assaut n en unités (plus les titans d'un assaut de boss). rnd renvoie [0,1). */
function compose(state: GameState, n: number, alerte: number, rnd: () => number): HumanId[] {
  let budget = Math.floor(budgetFor(n, alerte) * planetScale(state).budget * (1 + CONQUEST.reprisal.budget * (state.reprisal ?? 0)));
  const w = weights(state, budget);
  const avail = TYPES.filter((t) => HUMANS[t].fromWave <= n);
  const queue: HumanId[] = [];
  for (;;) {
    // une fois le plafond d'unités proche, seuls les types assez chers pour écouler le reste sont tirés
    const slots = MAX_UNITS - queue.length;
    if (slots <= 0) break;
    const minCost = budget / slots;
    let total = 0;
    let fallback: HumanId | null = null;
    for (const t of avail) {
      const c = HUMANS[t].cost;
      if (c > budget) continue;
      if (!fallback || c > HUMANS[fallback].cost) fallback = t;
      if (c >= minCost) total += w[t];
    }
    if (!fallback) break;
    let pick: HumanId = fallback;
    if (total > 0) {
      let r = rnd() * total;
      for (const t of avail) {
        const c = HUMANS[t].cost;
        if (c > budget || c < minCost) continue;
        pick = t;
        r -= w[t];
        if (r < 0) break;
      }
    }
    queue.push(pick);
    budget -= HUMANS[pick].cost;
  }
  // assaut de boss : les titans ferment la marche, hors budget
  if (n % BOSS_EVERY === 0) for (let i = Math.floor(n / BOSS_EVERY); i > 0; i--) queue.push('titan');
  return queue;
}

/**
 * Composition du prochain assaut pour l'alerte courante (aperçu pour l'interface), plus
 * `etaSeconds` : temps de marche estimé (secondes) des premiers arrivés, de la source annoncée
 * jusqu'au cerveau, le long du chemin (0 si inconnu). Pur.
 */
export function previewWave(state: GameState): WavePreview {
  // copie locale du générateur (même algorithme que rng.ts) : l'état n'est pas touché
  let s = state.rng;
  const rnd = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // pendant un assaut, le « prochain » est le suivant
  const n = state.waves.phase === 'assaut' ? state.waves.number + 1 : state.waves.number;
  const out = {} as Record<HumanId, number>;
  for (const t of Object.keys(HUMANS) as HumanId[]) out[t] = 0;
  for (const t of compose(state, n, state.waves.alerte, rnd)) out[t]++;
  let eta = 0;
  for (const t of Object.keys(out) as HumanId[]) {
    if (out[t] === 0) continue;
    const m = marchSeconds(state, HUMANS[t].speed, HUMANS[t].flying);
    if (m > 0 && (eta === 0 || m < eta)) eta = m;
  }
  return { ...out, etaSeconds: Math.round(eta) };
}

/** Aperçu du prochain assaut : nombre d'unités par type, et temps de marche estimé. */
export type WavePreview = Record<HumanId, number> & { etaSeconds: number };

/** Plus grande projection des segments reliés sur la direction, depuis le cerveau. */
function reachAlong(state: GameState, dir: number): number {
  const ux = Math.cos(dir), uy = Math.sin(dir);
  const bx = state.brain.x, by = state.brain.y;
  let reach = (state.brain.r ?? 1) + 1; // le cerveau lui-même
  for (const s of state.segments.values()) {
    if (!s.connected) continue;
    const p = (s.x - bx) * ux + (s.y - by) * uy;
    if (p > reach) reach = p;
  }
  return reach;
}

/**
 * Source de l'assaut : un bastion encore debout, à tour de rôle, sinon la forteresse.
 * Détruire un bastion ferme donc un front pour de bon. Sans aucun site, l'assaut
 * arrive d'une direction tirée au hasard, comme avant.
 */
function pickSource(state: GameState, n: number): Outpost | null {
  const list = [...state.outposts.values()].filter((o) => o.kind === 'bastion').sort((a, b) => a.id - b.id);
  if (list.length > 0) return list[(n - 1) % list.length];
  for (const o of state.outposts.values()) if (o.kind === 'forteresse') return o;
  return null;
}

/** Annonce (ou rétablit) la source et la direction du prochain assaut. */
function announce(state: GameState): void {
  const w = state.waves;
  const src = pickSource(state, w.number);
  if (src) {
    w.src = src.id;
    w.dir = Math.atan2(src.y + 0.5 - (state.brain.y + 0.5), src.x + 0.5 - (state.brain.x + 0.5));
  } else {
    w.src = 0;
  }
}

export function tickWaves(state: GameState): void {
  const w = state.waves;
  // la source annoncée doit exister ; sinon on en choisit une autre (vérification une fois par seconde)
  if (w.phase === 'calme' && state.tick % TPS === 0 && !(w.src && state.outposts.has(w.src))) announce(state);
  if (state.tick % ALERTE_EVERY === 0) w.alerte = computeAlerte(state);

  if (w.phase === 'calme') {
    if (--w.timer > 0) return;
    w.timer = 0;
    w.alerte = computeAlerte(state);
    w.queue = compose(state, w.number, w.alerte, () => rand(state));
    w.reach = reachAlong(state, w.dir);
    w.spawnTimer = 0;
    w.phase = 'assaut';
    state.events.push({ type: 'assautDebut', number: w.number });
    return;
  }

  // phase 'assaut' ; une fois la file vide, spawnTimer descend sous zéro et sert de délai de fin
  w.spawnTimer--;
  if (w.queue.length > 0) {
    if (w.spawnTimer > 0) return;
    const type = w.queue.shift() as HumanId;
    const src = w.src ? state.outposts.get(w.src) : undefined;
    if (src) {
      // les humains sortent du bastion annoncé
      spawnHuman(state, type, src.x + 0.5 + (rand(state) * 2 - 1) * 3, src.y + 0.5 + (rand(state) * 2 - 1) * 3);
      w.spawnTimer = w.queue.length > 0 ? WAVES.spawnEvery : 0;
      return;
    }
    const ux = Math.cos(w.dir), uy = Math.sin(w.dir);
    const dist = (w.reach ?? reachAlong(state, w.dir)) + WAVES.spawnMargin;
    const lat = (rand(state) * 2 - 1) * LATERAL;
    spawnHuman(state, type,
      state.brain.x + 0.5 + ux * dist - uy * lat,
      state.brain.y + 0.5 + uy * dist + ux * lat);
    w.spawnTimer = w.queue.length > 0 ? WAVES.spawnEvery : 0;
    return;
  }
  if (state.humans.size > 0 && w.spawnTimer > -ASSAULT_TIMEOUT) return;

  state.events.push({ type: 'assautFin', number: w.number });
  w.phase = 'calme';
  w.timer = Math.round(WAVES.calm * (DIFFICULTIES[state.difficulty] ?? DIFFICULTIES.normal).calm * Math.pow(CONQUEST.reprisal.calm, state.reprisal ?? 0) * (state.calmBonus ?? 1));
  w.number++;
  w.dir = rand(state) * Math.PI * 2; // repli si aucun site n'existe
  announce(state);
  w.spawnTimer = 0;
  w.reach = undefined;
}
