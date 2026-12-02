/**
 * Échelle d'une planète : difficulté choisie × numéro de planète. Fichier léger (aucune
 * dépendance vers les autres systèmes) pour que combat.ts et waves.ts puissent le lire.
 */
import { CONQUEST, DIFFICULTIES, PLANET_STEP } from '../content/content';
import { hash2 } from './rng';
import type { GameState } from './types';

/** Multiplicateur de richesse du sol d'une planète (pur : sert aussi à generateChunk). */
export function planetRichness(planet: number): number {
  return 1 + PLANET_STEP.richness * (Math.max(1, planet) - 1);
}

/** enemy : vie et dégâts des humains ; budget : taille des assauts ; richness : quantités des nœuds. */
export function planetScale(state: GameState): { enemy: number; budget: number; richness: number } {
  const d = DIFFICULTIES[state.difficulty] ?? DIFFICULTIES.normal;
  const n = Math.max(1, state.planet ?? 1) - 1;
  return {
    enemy: d.enemy * (1 + PLANET_STEP.enemy * n),
    budget: d.budget * (1 + PLANET_STEP.budget * n),
    richness: planetRichness(state.planet ?? 1),
  };
}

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
  const n = Math.min(CONQUEST.bastionsMax, CONQUEST.bastionsBase + CONQUEST.bastionsPerPlanet * (p - 1));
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
export const reprisalBoost = (state: GameState): number => 1 + CONQUEST.reprisal.hp * (state.reprisal ?? 0);
/** sim-07 : multiplicateur de dégâts des bastions restants et de la forteresse, selon les représailles. */
export const reprisalDamage = (state: GameState): number => 1 + CONQUEST.reprisal.damage * (state.reprisal ?? 0);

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
  const enemy = planetScale(state).enemy;
  for (const t of targets) {
    const fortress = t.kind === 'forteresse';
    const def = fortress ? CONQUEST.fortress : CONQUEST.bastion;
    const hp = Math.round(def.hp * enemy);
    const id = state.nextId++;
    state.outposts.set(id, {
      id, x: t.x, y: t.y, hp, maxHp: hp, cooldown: 0, spawnTimer: def.garrisonTicks, level: 1 + t.index,
      kind: t.kind, patrolTimer: def.patrolTicks, sorties: 0, reserve: garrisonMax(state, t.kind),
      ...(fortress ? { shielded: true } : {}),
    });
  }
}
