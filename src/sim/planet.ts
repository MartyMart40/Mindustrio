/**
 * PLANÈTES : échelle de difficulté, conditions de domination, essaimage vers la planète suivante.
 */
import { GENES, ITEMS, SWARM } from '../content/content';
import { planetTargets } from './world';
import { biomeOf } from '../content/content';
import { legacyOf } from './evolution';
import { nextSeed, planetTrait, rawTargets } from './scale';
import { canAfford, pay } from './stock';
import { createGame } from './sim';
import { forgetCombat } from './combat';
import { forgetPath } from './path';
import { rebuildDerived } from './tentacles';
import type { CmdResult, GameState, ItemId } from './types';

export { planetScale } from './scale';
export { planetTargets } from './world';

/** État de la conquête de la planète, pour l'interface. */
export function conquestStatus(state: GameState): { bastions: number; bastionsTotal: number; fortressOpen: boolean; conquered: boolean; reprisal: number } {
  let total = 0;
  for (const t of planetTargets(state.seed, state.planet)) if (t.kind === 'bastion') total++;
  let standing = 0, shielded = false;
  for (const p of state.outposts.values()) {
    if (p.kind === 'bastion' && p.hp > 0) standing++;
    else if (p.kind === 'forteresse' && p.shielded) shielded = true;
  }
  return {
    bastions: Math.max(0, total - standing), bastionsTotal: total,
    fortressOpen: !shielded, conquered: state.conquered === true, reprisal: state.reprisal ?? 0,
  };
}

/** Conditions pour essaimer, dans l'ordre d'affichage (have >= want : remplie). */
export function dominationProgress(state: GameState): { label: string; have: number; want: number }[] {
  const c = conquestStatus(state);
  const out = [
    { label: 'Bastions détruits', have: c.bastions, want: c.bastionsTotal },
    { label: c.conquered ? 'Forteresse détruite' : c.fortressOpen ? 'Forteresse ouverte : à détruire' : 'Forteresse sous bouclier', have: c.conquered ? 1 : 0, want: 1 },
  ];
  for (const k in SWARM.cost) {
    const id = k as ItemId;
    out.push({ label: `${ITEMS[id].name} en stock`, have: Math.floor(state.stock[id]), want: SWARM.cost[id] as number });
  }
  return out;
}

export function canSwarm(state: GameState): CmdResult {
  if (state.gameOver) return { ok: false, reason: 'La partie est terminée.' };
  if (!state.conquered) return { ok: false, reason: 'Il faut détruire la forteresse pour conquérir la planète.' };
  if (!canAfford(state, SWARM.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };
  return { ok: true };
}


/** Trois gènes proposés pour le prochain essaimage : déterministes, jamais déjà acquis. */
export function swarmOptions(state: GameState): string[] {
  const left = GENES.filter((g) => !state.genes.includes(g.id)).map((g) => g.id);
  // mélange déterministe (graine + planète), sans toucher au générateur de la partie
  let h = nextSeed(state.seed, state.planet * 31 + 7);
  for (let i = left.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) | 0;
    const j = ((h >>> 8) % (i + 1) + (i + 1)) % (i + 1);
    const tmp = left[i]; left[i] = left[j]; left[j] = tmp;
  }
  return left.slice(0, 3);
}

/**
 * Essaime : paie le coût, puis réinitialise l'état EN PLACE (même objet) pour la planète
 * suivante, avec le gène choisi en plus. Les statistiques sont versées dans `career`.
 */
export function swarm(state: GameState, gene: string): CmdResult {
  const check = canSwarm(state);
  if (!check.ok) return check;
  const options = swarmOptions(state);
  if (options.length > 0 && !options.includes(gene)) return { ok: false, reason: 'Ce gène ne fait pas partie des trois proposés.' };
  if (!pay(state, SWARM.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };
  const genes = options.includes(gene) ? [...state.genes, gene] : [...state.genes];
  const career = { ...state.career };
  career.planets++;
  career.waves += state.waves.number - 1;
  career.humansKilled += state.stats.humansKilled;
  career.outpostsDestroyed += state.stats.outpostsDestroyed;
  career.animalsEaten += state.stats.animalsEaten;
  career.segmentsGrown += state.stats.segmentsGrown;
  career.ticks += state.tick;
  const fresh = createGame(nextSeed(state.seed, state.planet), { difficulty: state.difficulty, planet: state.planet + 1, genes, ...legacyOf(state) }); // sim-08 : héritage
  fresh.career = career;
  fresh.stock.adn += state.stock.adn; // l'ADN non dépensé voyage
  if (state.defi !== undefined) fresh.defi = state.defi; // le défi du jour survit à l'essaimage
  if (state.bac !== undefined) fresh.bac = state.bac; // le bac à sable aussi (réglages gardés)
  if (state.megasEclos !== undefined) fresh.megasEclos = [...state.megasEclos]; // le Serpent céleste, une fois débloqué, le reste d'une planète à l'autre
  fresh.events.push({ type: 'essaimage', planet: fresh.planet });
  Object.assign(state, fresh);
  // projectiles et feux en l'air, nuit suivie : propres à l'ancien monde (Object.assign ne retire pas ce que `fresh` n'a pas), ils ne passent pas à la planète suivante
  for (const k of ['fusees', 'braises', 'nuitNoctules', 'bombes', 'flaques', 'lances', 'chutesZep'] as const) delete state[k];
  // sim-08 : les champs de l'ancienne planète remis à undefined disparaissent, comme après un rechargement
  for (const k of Object.keys(state) as (keyof GameState)[]) if (state[k] === undefined) delete state[k];
  // les caches de module sont rangés par objet d'état : celui-ci est le même, son monde a changé
  forgetPath(state);
  forgetCombat(state);
  state.dirty = true;
  rebuildDerived(state);
  return { ok: true };
}

// ================================================================ aperçu (sim-08)
/** La planète suivante, pour l'écran d'essaimage : biome, caractère de la colonie, bastions. Pur. */
export function swarmPreview(state: GameState): { planet: number; biome: { id: string; name: string; desc: string };
  trait: { id: string; name: string; desc: string } | null; bastions: number } {
  const planet = state.planet + 1;
  const seed = nextSeed(state.seed, state.planet);
  const b = biomeOf(planet);
  const t = planetTrait(seed, planet);
  return {
    planet,
    biome: { id: b.id, name: b.name, desc: b.desc },
    trait: t ? { id: t.id, name: t.name, desc: t.desc } : null,
    bastions: rawTargets(seed, planet).filter((x) => x.kind === 'bastion').length,
  };
}
