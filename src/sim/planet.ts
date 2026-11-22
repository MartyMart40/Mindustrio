/**
 * PLANÈTES : échelle de difficulté, conditions de domination, essaimage vers la planète suivante.
 */
import { GENES, ITEMS, STAGE_NAMES, SWARM } from '../content/content';
import { canAfford, pay } from './stock';
import { createGame } from './sim';
import type { CmdResult, GameState, ItemId } from './types';

export { planetScale } from './scale';

/** Conditions pour essaimer, dans l'ordre d'affichage (have >= want : remplie). */
export function dominationProgress(state: GameState): { label: string; have: number; want: number }[] {
  const out = [
    { label: `Stade ${STAGE_NAMES[SWARM.stage]}`, have: state.evo.stage, want: SWARM.stage },
    { label: 'Assauts survécus', have: state.waves.number - 1, want: SWARM.waves },
  ];
  if (SWARM.outposts > 0) out.push({ label: 'Avant-postes détruits', have: state.stats.outpostsDestroyed, want: SWARM.outposts });
  for (const k in SWARM.cost) {
    const id = k as ItemId;
    out.push({ label: `${ITEMS[id].name} en stock`, have: Math.floor(state.stock[id]), want: SWARM.cost[id] as number });
  }
  return out;
}

export function canSwarm(state: GameState): CmdResult {
  if (state.gameOver) return { ok: false, reason: 'La partie est terminée.' };
  for (const c of dominationProgress(state)) {
    if (c.have < c.want) return { ok: false, reason: `Il manque : ${c.label} (${c.have} / ${c.want}).` };
  }
  if (!canAfford(state, SWARM.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };
  return { ok: true };
}

/** Graine de la planète suivante, dérivée de la graine et du numéro de planète. */
function nextSeed(seed: number, planet: number): number {
  let h = (seed ^ Math.imul(planet + 1, 0x9e3779b9)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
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
  const fresh = createGame(nextSeed(state.seed, state.planet), { difficulty: state.difficulty, planet: state.planet + 1, genes });
  fresh.career = career;
  fresh.events.push({ type: 'essaimage', planet: fresh.planet });
  Object.assign(state, fresh);
  return { ok: true };
}
