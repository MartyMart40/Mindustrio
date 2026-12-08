/**
 * Échelle d'une planète : difficulté choisie × numéro de planète. Fichier léger (aucune
 * dépendance vers les autres systèmes) pour que combat.ts et waves.ts puissent le lire.
 */
import { CARACTERES, CONQUEST, DIFFICULTIES, PLANET_BUDGET_AJUST, PLANET_STEP, biomeOf } from '../content/content';
import type { BiomeRules, CaractereDef } from '../content/content';
import { reglesDefi } from './defi';
import { hash2 } from './rng';
import type { GameState } from './types';

/** Multiplicateur de richesse du sol d'une planète (pur : sert aussi à generateChunk). */
export function planetRichness(planet: number): number {
  return 1 + PLANET_STEP.richness * (Math.max(1, planet) - 1);
}

/** enemy : dégâts des humains et vie des sites ; hp : vie des humains (plafonnée : le nombre, pas la robustesse) ; budget : taille des assauts ; richness : quantités des nœuds. */
export function planetScale(state: GameState): { enemy: number; hp: number; budget: number; richness: number } {
  const d = DIFFICULTIES[state.difficulty] ?? DIFFICULTIES.normal;
  const n = Math.max(1, state.planet ?? 1) - 1;
  return {
    enemy: d.enemy * (1 + PLANET_STEP.enemy * n),
    hp: d.enemy * Math.min(PLANET_STEP.hpCap, 1 + PLANET_STEP.hp * n),
    budget: d.budget * (1 + PLANET_STEP.budget * n) * (PLANET_BUDGET_AJUST[n + 1] ?? 1),
    richness: planetRichness(state.planet ?? 1),
  };
}

// ================================================================ règles de biome et caractère (sim-08)
const NO_RULES: BiomeRules = {};
/** Règles du biome de la planète en cours (objet vide en prairie). Pur. */
export function biomeRules(state: GameState): BiomeRules {
  return reglesDefi(state, biomeOf(state.planet ?? 1).regles ?? NO_RULES); // défi du jour : règles du modificateur par-dessus
}

/** Graine de la planète suivante (essaimage depuis la planète `planet` de graine `seed`). */
export function nextSeed(seed: number, planet: number): number {
  let h = (seed ^ Math.imul(planet + 1, 0x9e3779b9)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}
/** Inverse exact de nextSeed : graine de la planète `planet` d'où l'on a essaimé vers `seed`. */
export function prevSeed(seed: number, planet: number): number {
  let h = seed | 0;
  h = h ^ (h >>> 16);
  h = Math.imul(h, 0x7ed1b41d);
  h = h ^ (h >>> 13) ^ (h >>> 26);
  h = Math.imul(h, 0xa5cb9243);
  h = h ^ (h >>> 16);
  return (h ^ Math.imul(planet + 1, 0x9e3779b9)) | 0;
}

/**
 * Index du caractère de la colonie de la planète `planet` pour la graine `seed` (-1 : planète 1, aucun).
 * Jamais deux fois de suite le même le long d'une vraie chaîne d'essaimages : la planète
 * précédente est retrouvée par prevSeed (sa graine est une fonction inversible de la nôtre).
 */
function traitIndex(seed: number, planet: number): number {
  const p = Math.max(1, Math.floor(planet));
  if (p < 2) return -1;
  const n = CARACTERES.length;
  let i = Math.floor(hash2(seed | 0, p, 77) * n) % n;
  if (p > 2 && i === traitIndex(prevSeed(seed, p - 1), p - 1)) i = (i + 1 + Math.floor(hash2(seed | 0, p, 78) * (n - 1))) % n;
  return i;
}
/** Caractère de la colonie (null sur la planète 1). Pur, recalculé : stocké nulle part. */
export function planetTrait(seed: number, planet: number): CaractereDef | null {
  const i = traitIndex(seed, planet);
  return i < 0 ? null : CARACTERES[i];
}
/** Caractère de la planète en cours. */
export const traitOf = (state: GameState): CaractereDef | null => planetTrait(state.seed, state.planet ?? 1);
// ================================================================ fin sim-08

export interface PlanetTarget { kind: 'bastion' | 'forteresse'; x: number; y: number; index: number }

let targetsMemo: { seed: number; planet: number; list: PlanetTarget[] } | null = null;

/**
 * Emplacements VOULUS des cibles de conquête : les bastions (index 0..n-1, du plus proche au
 * plus lointain) puis la forteresse, répartis dans des directions différentes à des distances
 * croissantes. Pur (graine + planète). world.ts (planetTargets) les ajuste ensuite au terrain,
 * pour que chacun soit atteignable à pied depuis la zone de départ.
 */
export function rawTargets(seed: number, planet: number): PlanetTarget[] {
  if (targetsMemo !== null && targetsMemo.seed === seed && targetsMemo.planet === planet) return targetsMemo.list;
  const p = Math.max(1, Math.floor(planet));
  // sim-08 : la colonie fortifiée a un bastion de plus
  const n = Math.min(CONQUEST.bastionsMax, CONQUEST.bastionsBase + CONQUEST.bastionsPerPlanet * (p - 1) + (planetTrait(seed, p)?.bastions ?? 0));
  const s = (seed ^ Math.imul(p, 0x51ed270b)) | 0;
  const a0 = hash2(s, 1, 90) * Math.PI * 2;
  const slice = (Math.PI * 2) / (n + 1);
  const list: PlanetTarget[] = [];
  // les parts du cercle sont distribuées dans un ordre mélangé, pour que deux bastions de suite ne soient pas voisins
  const stride = n + 1 > 3 ? Math.floor((n + 1) / 2) + ((n + 1) % 2 === 0 ? 1 : 0) : 1;
  const coprime = (a: number, b: number): boolean => { while (b) { const t = a % b; a = b; b = t; } return a === 1; };
  let step = stride;
  while (!coprime(step, n + 1)) step++;
  const gap = Math.min(CONQUEST.distStep, CONQUEST.lastBastionDist / Math.max(1, n - 1));
  for (let i = 0; i <= n; i++) {
    const fortress = i === n;
    const angle = a0 + ((i * step) % (n + 1)) * slice + (hash2(s, i, 91) - 0.5) * slice * 0.4;
    // les bastions s'échelonnent sans sortir de la zone couverte par les chemins ; la forteresse est toujours plus loin
    const dist = fortress
      ? Math.max(
        Math.min(CONQUEST.fortressDistMax, CONQUEST.fortressDist + CONQUEST.fortressDistPerPlanet * (p - 1)),
        CONQUEST.firstDist + gap * (n - 1) + 25,
      ) + hash2(s, i, 92) * 15
      : CONQUEST.firstDist + gap * i + hash2(s, i, 92) * 12;
    list.push({ kind: fortress ? 'forteresse' : 'bastion', x: Math.round(Math.cos(angle) * dist), y: Math.round(Math.sin(angle) * dist), index: i });
  }
  targetsMemo = { seed, planet, list };
  return list;
}

/** Multiplicateur de vie des bastions restants et de la forteresse, selon les représailles. */
export const reprisalLevel = (state: GameState): number => Math.min(CONQUEST.reprisalCap, state.reprisal ?? 0);
export const reprisalBoost = (state: GameState): number => 1 + CONQUEST.reprisal.hp * reprisalLevel(state);
/** sim-07 : multiplicateur de dégâts des bastions restants et de la forteresse, selon les représailles. */
export const reprisalDamage = (state: GameState): number => 1 + CONQUEST.reprisal.damage * reprisalLevel(state);

/** Phase d'une forteresse ouverte selon sa part de vie (1, 2 ou 3). */
export function fortressPhaseOf(hp: number, maxHp: number): 1 | 2 | 3 {
  const F = CONQUEST.fortressPhases;
  const r = maxHp > 0 ? hp / maxHp : 1;
  return r < F.p3 ? 3 : r < F.p2 ? 2 : 1;
}

/** sim-07 : réserve pleine de la garnison d'un bastion ou de la forteresse sur la planète en cours. */
export function garrisonMax(state: GameState, kind: 'bastion' | 'forteresse'): number {
  const G = CONQUEST.garrisonPool;
  const n = Math.max(1, Math.floor(state.planet ?? 1)) - 1;
  return kind === 'forteresse' ? G.fortress + G.fortressPerPlanet * n : G.bastion + G.bastionPerPlanet * n;
}

/**
 * Pose dans l'état les bastions et la forteresse de la planète (au début d'une partie, ou
 * au chargement d'une sauvegarde d'avant la conquête). Ils existent sans que leur morceau
 * soit chargé : l'interface peut les montrer, les créatures s'y rendre.
 */
export function seedTargets(state: GameState, targets: PlanetTarget[]): void {
  // sim-08 : roche vive (massif) et colonie fortifiée renforcent bastions et forteresse
  const enemy = planetScale(state).enemy * (biomeRules(state).bastionHp ?? 1) * (traitOf(state)?.fortHp ?? 1);
  for (const t of targets) {
    const fortress = t.kind === 'forteresse';
    const def = fortress ? CONQUEST.fortress : CONQUEST.bastion;
    const late = fortress && (state.planet ?? 1) >= CONQUEST.fortressHpLate.from ? CONQUEST.fortressHpLate.mult : 1;
    const hp = Math.round(def.hp * enemy * late);
    const id = state.nextId++;
    state.outposts.set(id, {
      id, x: t.x, y: t.y, hp, maxHp: hp, cooldown: 0, spawnTimer: def.garrisonTicks, level: 1 + t.index,
      kind: t.kind, patrolTimer: def.patrolTicks, sorties: 0, reserve: garrisonMax(state, t.kind),
      ...(fortress ? { shielded: true } : {}),
    });
  }
}
