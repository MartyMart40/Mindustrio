/**
 * Orchestration de la simulation : création d'une partie, pas de simulation,
 * commandes du joueur. Chaque système vit dans son propre fichier.
 */
import { BASE_MODS, BRAIN, DIFFICULTIES, GENES, PALIERS_V } from '../content/content';
import { defiCalm, tickDefi } from './defi';
import { swarm } from './planet';
import { seedTargets } from './scale';
import { SAVE_VERSION } from './save';
import { emptyStock, gain } from './stock';
import type { Career, CmdResult, Command, Difficulty, GameState, Mods } from './types';
import { TPS } from './types';
import { ensureArea, planetTargets, tickWorld } from './world';
import { cancelGrowth, rebuildDerived, refreshDerived, removeAt, startGrowth, tickTentacles } from './tentacles';
import { placeOrgan, tickOrgans, tuneOrgan } from './organs';
import { lancerPont, tickPont } from './pont';
import { deplacerRuche } from './ruche';
import { deplacerVessie } from './vessie';
import { deplacerArche } from './arche';
import { ordonnerKraken } from './kraken';
import { lancerCyclone } from './tempete';
import { tickArbre } from './arbre';
import { awakenLegacy, evolve, overdrive, stadeDepart, tickBrain } from './evolution';
import { tickWeather } from './weather';
import { tickToxique } from './toxique';
import { tickCristal } from './cristal';
import { tickVolcan } from './volcan';
import { tickCombat } from './combat';
import { tickWaves } from './waves';
import { tickConvoi } from './convoi';
import { tickEclipse } from './eclipse';
import { tickMeteores } from './meteores';
import { seedSites, tickSites } from './sites';
import { adapter, tickMilieu } from './milieu';
import { setOrders } from './orders';
import { setDrapeauCouveuse, setRalliement } from './ralliement';
import { epargner, lancerEpargne, tickEpargne } from './epargne';
import { actionBac, tickBac } from './bac';
import { WAVES } from '../content/content';

/** Mods de départ d'une planète : la base, plus les gènes acquis. */
export function startMods(genes: string[]): Mods {
  const mods: Mods = { ...BASE_MODS };
  for (const g of GENES) {
    if (!genes.includes(g.id) || !g.mods) continue;
    for (const k in g.mods) mods[k as keyof Mods] += g.mods[k as keyof Mods] as number;
  }
  return mods;
}

export const emptyCareer = (): Career => ({
  planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0,
});

export function createGame(seed: number, opts: { difficulty?: Difficulty; planet?: number; genes?: string[]; legacy?: string[]; legacyLevels?: Record<string, number>; defi?: { date: string; mod: string }; bac?: { stade?: number } } = {}): GameState {
  const genes = [...(opts.genes ?? [])];
  const mods = startMods(genes);
  const hp = BRAIN.sizes[1].hp * mods.brainHp;
  const difficulty = opts.difficulty ?? 'normal';
  const state: GameState = {
    version: SAVE_VERSION, seed, tick: 0, rng: seed | 0, nextId: 1,
    planet: Math.max(1, Math.floor(opts.planet ?? 1)), difficulty, genes, career: emptyCareer(), scars: [], reprisal: 0, conquered: false,
    chunks: new Map(),
    brain: { x: 0, y: 0, hp, maxHp: hp, digest: 0, r: BRAIN.sizes[1].r },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: true,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: Math.round((Math.floor(opts.planet ?? 1) > 1 ? WAVES.firstDelayLater : WAVES.firstDelay) * DIFFICULTIES[difficulty].calm * (opts.defi ? defiCalm(opts.defi.mod) : 1)), dir: 0, alerte: 0, queue: [], spawnTimer: 0, cadence: WAVES.spawnEvery, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    sites: [], boons: [], paliers: [], calmBonus: 1, paliersV: PALIERS_V,
    // convoi de ravitaillement : présent dès le départ (position stable dans l'état), minuterie tirée au stade 2 (next < 0)
    convoi: { next: -1, count: 0, pillages: 0 },
    // pluie de météores : présente dès le départ, minuterie tirée au stade 2 (next < 0)
    meteores: { next: -1, count: 0, relies: 0, voles: 0, frags: [] },
    events: [], fx: [], gameOver: false,
    // sim-08 : champs optionnels propres à une planète, posés explicitement (l'essaimage
    // recopie cet état sur l'ancien : rien de la planète précédente ne doit survivre)
    young: undefined, weather: undefined, alarm: undefined, ralliement: undefined, adapt: undefined, pulsions: undefined, arbre: undefined, megasEclos: undefined, epargne: undefined, eclipse: undefined,
    ...(opts.defi ? { defi: { date: opts.defi.date, mod: opts.defi.mod } } : {}), // défi du jour (absent d'une partie normale)
    ...(opts.bac ? { bac: { depart: Math.max(1, Math.min(4, Math.floor(opts.bac.stade ?? 1))) } } : {}), // bac à sable (absent d'une partie normale)
    legacy: opts.legacy && opts.legacy.length > 0 ? [...opts.legacy] : undefined,
    legacyLevels: opts.legacyLevels && Object.keys(opts.legacyLevels).length > 0 ? { ...opts.legacyLevels } : undefined,
  };
  gain(state, BRAIN.startStock);
  for (const g of GENES) if (genes.includes(g.id) && g.startBiomass) state.stock.biomasse += g.startBiomass;
  // sim-03 : gènes à drapeau (Racines amphibies : l'eau est traversable dès le départ)
  for (const g of GENES) if (genes.includes(g.id) && g.flag) state.evo[g.flag] = true;
  seedTargets(state, planetTargets(state.seed, state.planet));
  seedSites(state);
  ensureArea(state, 0, 0, 48);
  rebuildDerived(state);
  awakenLegacy(state); // sim-08 : l'héritage de stade 1 se réveille dès l'arrivée
  if (opts.bac) stadeDepart(state, opts.bac.stade ?? 1); // bac à sable : départ à un stade choisi, gratuitement
  return state;
}

/** Avance la simulation d'un tic. Ordre fixe : il fait partie du contrat. */
export function tick(state: GameState): void {
  if (state.gameOver) return;
  state.tick++;
  tickWorld(state);
  tickTentacles(state);
  tickOrgans(state);
  tickEpargne(state); // objectif d'épargne : annonce « réunie », abandon d'une cible devenue impossible
  tickPont(state); // pont aérien : vol des ballons
  tickArbre(state);
  tickSites(state);
  tickMilieu(state);
  tickBrain(state);
  tickCombat(state);
  tickWaves(state);
  if (state.bac?.sansHumains !== true) tickConvoi(state); // convoi de ravitaillement (rien en bac à sable sans humains)
  tickMeteores(state); // pluie de météores
  tickEclipse(state); // éclipse (planète 3 et plus)
  tickWeather(state); // sim-08
  tickVolcan(state); // volcan : brûlure, Chaleur, fumerolles, bombes de l'éruption (sort tout de suite ailleurs)
  tickToxique(state); // marais toxique : nuages des bulles de gaz (sort tout de suite ailleurs)
  tickCristal(state); // caverne de cristal : éclat des grappes qui résonnent (sort tout de suite ailleurs)
  tickDefi(state); // défi du jour : score figé à 20 minutes
  if (state.bac !== undefined) tickBac(state); // bac à sable : ressources illimitées
  if ((state.legacy !== undefined || state.legacyLevels !== undefined) && state.tick % TPS === 0) awakenLegacy(state); // sim-08 : par sûreté
  for (let i = state.fx.length - 1; i >= 0; i--) if (--state.fx[i].ttl <= 0) state.fx.splice(i, 1);
  refreshDerived(state); // une coupe tardive du tic ne laisse pas un dérivé périmé aux commandes et à l'interface
  if (state.brain.hp <= 0 && !state.gameOver) {
    state.brain.hp = 0;
    state.gameOver = true;
    state.events.push({ type: 'defaite' });
  }
}

export function applyCommand(state: GameState, cmd: Command): CmdResult {
  if (state.gameOver) return { ok: false, reason: 'La partie est terminée.' };
  switch (cmd.type) {
    case 'pousser': return startGrowth(state, cmd.from, cmd.to);
    case 'organe': return placeOrgan(state, cmd.organ, cmd.x, cmd.y);
    case 'retirer': return removeAt(state, cmd.x, cmd.y);
    case 'evoluer': return evolve(state, cmd.id);
    case 'adapter': return adapter(state, cmd.id);
    case 'essaimer': return swarm(state, cmd.gene);
    case 'regler': return tuneOrgan(state, cmd.id, cmd.rate, cmd.recipe);
    case 'surregime': return overdrive(state);
    case 'consigne': return setOrders(state, cmd.id, cmd.hatch, cmd.posture); // sim-06
    case 'ralliement': return setRalliement(state, cmd.pt);
    case 'drapeauCouveuse': return setDrapeauCouveuse(state, cmd.id, cmd.pt);
    case 'pont': return lancerPont(state, cmd.id, cmd.x, cmd.y);
    case 'ruche': return deplacerRuche(state, cmd.id, cmd.x, cmd.y);
    case 'vessie': return deplacerVessie(state, cmd.id, cmd.x, cmd.y);
    case 'arche': return deplacerArche(state, cmd.x, cmd.y);
    case 'kraken': return ordonnerKraken(state, cmd.x, cmd.y);
    case 'cyclone': return lancerCyclone(state, cmd.x, cmd.y);
    case 'annulerPousse': return cancelGrowth(state, cmd.id, cmd.x, cmd.y);
    case 'epargne': return epargner(state, cmd.cible);
    case 'epargneLancer': return lancerEpargne(state);
    case 'bac': return actionBac(state, cmd.act);
  }
}

export const seconds = (state: GameState): number => state.tick / TPS;
