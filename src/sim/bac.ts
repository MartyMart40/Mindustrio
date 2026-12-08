/**
 * MODE BAC À SABLE : une partie séparée où l'on essaie les contenus très chers (méga-bibittes, boss, merveilles, météos,
 * biomes lointains) sans les mériter. Tout passe par la commande `bac` : les gestes sont rejouables et sauvegardés avec la
 * partie (`state.bac` porte les réglages). Hors bac à sable (`state.bac` absent) rien d'ici ne s'exécute : le déterminisme
 * d'une partie normale est inchangé. Les hauts faits, le record personnel et le défi ne comptent pas (voir l'interface).
 */
import { CREATURES, HUMANS, KRAKEN, METEO, ORGANS } from '../content/content';
import { spawnCreature, spawnHuman } from './combat';
import { tailleLac } from './kraken';
import { forcerEclipse } from './eclipse';
import { forcerPluie } from './meteores';
import { placeOrgan } from './organs';
import { rand } from './rng';
import { noterMega } from './serpent';
import type { BacAct, CmdResult, CreatureId, GameState, ItemId } from './types';
import { Terrain } from './types';
import { imposerMeteo } from './weather';
import { terrainAt } from './world';

/** Seuil sous lequel les ressources illimitées se remplissent, et niveau auquel elles remontent. */
export const BAC_SEUIL = 50000;
export const BAC_PLEIN = 99999;
/** Ce que donne « +10 000 de tout ». */
export const BAC_PLUS = 10000;
/** Planètes proposées au choix, et stades de départ. */
export const BAC_PLANETES = 33;
export const BAC_STADES = 4;
/** Clé de la sauvegarde du bac à sable (jamais celle de la partie principale ni du défi). */
export const BAC_SAVE_KEY = 'voracine.bac.sauvegarde.v1';

const ITEMS: ItemId[] = ['biomasse', 'minerai_fer', 'minerai_or', 'fer', 'or', 'methane', 'ichor', 'chitine', 'neurogel'];

/** Une partie de bac à sable ? */
export const estBac = (state: { bac?: unknown }): boolean => state.bac !== undefined;

const refus = (reason: string): CmdResult => ({ ok: false, reason });

/** Créatures proposées par le panneau, dans l'ordre : les petites d'abord, les mégas en fin de liste. */
export function creaturesBac(): CreatureId[] {
  const ids = Object.keys(CREATURES) as CreatureId[];
  const mega = (id: CreatureId): number => (CREATURES[id].mega === true ? 1 : 0);
  return ids.map((id, i) => ({ id, i })).sort((a, b) => mega(a.id) - mega(b.id) || a.i - b.i).map((e) => e.id);
}

/** Les boss humains (Mécha-goliath, Croiseur aérien, Zeppelin-forteresse). */
export function bossBac(): ('mecha' | 'croiseur' | 'zeppelin')[] {
  return (Object.keys(HUMANS) as (keyof typeof HUMANS)[]).filter((id) => HUMANS[id].boss === true) as ('mecha' | 'croiseur' | 'zeppelin')[];
}

/** Les humains rares qu'on peut poser à la main, hors boss (ceux dont la définition porte `bac`). */
export function humainsBac(): ('brouilleur')[] {
  return (Object.keys(HUMANS) as (keyof typeof HUMANS)[]).filter((id) => HUMANS[id].bac === true && HUMANS[id].boss !== true) as ('brouilleur')[];
}

/** Vérifie sans rien changer si `id` peut apparaître en (x, y). Sert à la fois à l'ordre et à la visée de l'interface. */
export function planCreatureBac(state: GameState, id: CreatureId, x: number, y: number): CmdResult {
  const def = CREATURES[id];
  if (def === undefined) return refus('Créature inconnue.');
  const tx = Math.floor(x), ty = Math.floor(y);
  const terrain = terrainAt(state, tx, ty);
  if (def.kraken === true) {
    if (terrain !== Terrain.Eau) return refus('Le Kraken naît dans l’eau : touche un grand lac.');
    if (tailleLac(state, tx, ty, KRAKEN.lacMin) < KRAKEN.lacMin) return refus('Ce plan d’eau est trop petit : il faut un lac de ' + KRAKEN.lacMin + ' tuiles d’eau reliées.');
  } else if (def.flying !== true && terrain !== Terrain.Sol) {
    return refus(terrain === Terrain.Eau ? 'Cette créature ne nage pas : touche le sol.' : 'Touche une tuile de sol praticable.');
  }
  if (def.cap !== undefined) {
    let n = 0;
    for (const c of state.creatures.values()) if (c.type === id && c.hp > 0) n++;
    if (n >= def.cap) return refus(def.name + ' est déjà en vie : il n’y en a qu’un à la fois.');
  }
  return { ok: true };
}

function apparaitre(state: GameState, id: CreatureId, x: number, y: number): CmdResult {
  const chk = planCreatureBac(state, id, x, y);
  if (!chk.ok) return chk;
  const def = CREATURES[id];
  const cx = Math.floor(x) + 0.5, cy = Math.floor(y) + 0.5;
  if (def.swarm !== undefined) {
    // nuée : de min à max créatures d'un coup, en couronne autour du point touché
    const k = def.swarm.min + Math.floor(rand(state) * (def.swarm.max - def.swarm.min + 1));
    for (let i = 0; i < k; i++) {
      const a = rand(state) * Math.PI * 2, r = 0.3 + rand(state) * 0.9;
      spawnCreature(state, id, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    state.events.push({ type: 'nuee', x: cx, y: cy, n: k });
    return { ok: true };
  }
  const c = spawnCreature(state, id, cx, cy);
  if (def.mega === true) {
    state.events.push({ type: 'megaEclot', creature: id, x: c.x, y: c.y });
    if (noterMega(state, id)) state.events.push({ type: 'serpentPret' });
  }
  return { ok: true };
}

/** Exécute une action du bac à sable. Refusée hors d'une partie de bac à sable. */
export function actionBac(state: GameState, act: BacAct): CmdResult {
  const bac = state.bac;
  if (bac === undefined) return refus('Réservé au mode Bac à sable.');
  switch (act.k) {
    case 'illimite':
      if (act.on) bac.illimite = true; else delete bac.illimite;
      if (act.on) tickBac(state);
      return { ok: true };
    case 'ressources':
      for (const k of ITEMS) state.stock[k] += BAC_PLUS;
      return { ok: true };
    case 'sansHumains':
      if (act.on) {
        bac.sansHumains = true;
        // l'assaut en cours est annulé : plus rien ne sort, les humains présents tombent
        state.waves.queue = [];
        for (const h of state.humans.values()) h.hp = 0;
      } else delete bac.sansHumains;
      return { ok: true };
    case 'heure':
      if (act.heure === 'auto') delete bac.heure; else bac.heure = act.heure;
      return { ok: true };
    case 'creature':
      return apparaitre(state, act.id, act.x, act.y);
    case 'boss': {
      if (HUMANS[act.id]?.boss !== true && HUMANS[act.id]?.bac !== true) return refus('Ce n’est pas un boss.');
      spawnHuman(state, act.id, Math.floor(act.x) + 0.5, Math.floor(act.y) + 0.5);
      return { ok: true };
    }
    case 'assaut': {
      const w = state.waves;
      if (bac.sansHumains === true) return refus('Les humains sont désactivés : réactive-les d’abord.');
      if (w.phase === 'assaut') return refus('Un assaut est déjà en cours.');
      w.timer = 1; // l'assaut part au tic suivant, composé comme les autres
      return { ok: true };
    }
    case 'meteores':
      return forcerPluie(state);
    case 'eclipse':
      return forcerEclipse(state);
    case 'meteo':
      if (METEO[act.id] === undefined) return refus('Météo inconnue.');
      imposerMeteo(state, act.id);
      return { ok: true };
    case 'organe': {
      const def = ORGANS[act.id];
      if (def === undefined) return refus('Organe inconnu.');
      return placeOrgan(state, act.id, Math.floor(act.x), Math.floor(act.y), true);
    }
  }
}

/** Un tic de bac à sable (appelé en fin de tic) : les ressources illimitées se remplissent. */
export function tickBac(state: GameState): void {
  const bac = state.bac;
  if (bac === undefined || bac.illimite !== true) return;
  for (const k of ITEMS) if (state.stock[k] < BAC_SEUIL) state.stock[k] = BAC_PLEIN;
  state.brain.rot = 0;
}
