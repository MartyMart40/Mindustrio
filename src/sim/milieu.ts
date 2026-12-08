/**
 * MILIEU DE PARTIE (contenu-01) : adaptations (1 parmi 2, tous les 4 assauts) et pulsions
 * (objectif chronométré facultatif). Aucun appel à rand(state) : tout tirage passe par hash2,
 * le flux du générateur de la partie ne bouge donc pas.
 */
import { ADN, ADAPTS, ADAPT_ORDER, ADAPT_RULES, MILIEU, PULSIONS, PULSION_RULES } from '../content/content';
import type { PulsionDef } from '../content/content';
import { applyMods } from './evolution';
import { rangsAdn } from './adn';
import { hash2 } from './rng';
import { palierValue } from './sites';
import { gain } from './stock';
import type { CmdResult, Cost, GameState } from './types';
import { TPS } from './types';

function mixSeed(seed: number, planet: number): number {
  return (seed ^ Math.imul(Math.max(1, planet | 0), 0x9e3779b1)) | 0;
}

/** Offre numéro k (0 pour la première) : deux adaptations, jamais revues ensuite. Pure. */
export function adaptOffer(seed: number, planet: number, k: number): [string, string] | null {
  const ordre = ADAPT_ORDER.slice();
  if (k < 0 || k >= ADAPT_RULES.max || 2 * k + 1 >= ordre.length) return null;
  const s = mixSeed(seed, planet);
  for (let i = ordre.length - 1; i > 0; i--) {
    const j = Math.floor(hash2(s, i, 301) * (i + 1));
    const t = ordre[i]; ordre[i] = ordre[j]; ordre[j] = t;
  }
  return [ordre[2 * k], ordre[2 * k + 1]];
}

/** Offres en attente de réponse (0 si aucune). */
export function adaptPending(state: GameState): number {
  return Math.max(0, (state.adapt?.offers ?? 0) - (state.adapt?.taken.length ?? 0));
}

/** Multiplicateur du budget des assauts : les humains s'adaptent aussi. */
export function adaptBudget(state: GameState): number {
  return 1 + ADAPT_RULES.budgetPer * (state.adapt?.taken.length ?? 0) + ADN.parRang * rangsAdn(state.evo.mods); // ADN : plus l'ADN est fort, plus les assauts sont nombreux
}

/** Commande 'adapter'. */
export function adapter(state: GameState, id: string): CmdResult {
  if (state.gameOver) return { ok: false, reason: 'La partie est terminée.' };
  if (adaptPending(state) <= 0 || state.adapt === undefined) return { ok: false, reason: 'Aucune adaptation à choisir.' };
  const o = adaptOffer(state.seed, state.planet, state.adapt.taken.length);
  if (o === null || !o.includes(id)) return { ok: false, reason: 'Cette adaptation n’est pas proposée.' };
  applyMods(state, ADAPTS[id].mods);
  state.adapt.taken.push(id);
  state.events.push({ type: 'adaptPrise', id });
  return { ok: true };
}

/** Pulsion en cours : progression, temps restant, multiplicateur de série. Null sans pulsion. */
export function pulsionStatus(state: GameState): { def: PulsionDef; have: number; want: number; left: number; mult: number } | null {
  const cur = state.pulsions?.cur;
  if (cur === undefined || state.pulsions === undefined) return null;
  const def = PULSIONS.find((d) => d.id === cur.id);
  if (def === undefined) return null;
  const have = Math.max(0, palierValue(state, def.stat) - cur.base);
  const left = Math.max(0, Math.ceil((cur.until - state.tick) / TPS));
  const mult = 1 + PULSION_RULES.serieBonus * Math.min(PULSION_RULES.serieMax, state.pulsions.serie);
  return { def, have, want: def.want, left, mult };
}

function possible(state: GameState, def: PulsionDef): boolean {
  switch (def.stat) {
    case 'sitesCaptured': return (state.sites ?? []).some((s) => !s.done);
    case 'outpostsDestroyed': {
      for (const o of state.outposts.values()) if (o.kind !== 'bastion' && o.kind !== 'forteresse') return true;
      return false;
    }
    case 'animalsEaten': return state.animals.size >= 4;
    case 'absorbed.minerai_fer': case 'absorbed.methane': case 'absorbed.ichor':
    case 'produced.chitine': case 'produced.neurogel':
      return palierValue(state, def.stat) > 0;
    default: return true;
  }
}

/** Une fois par seconde : offres d'adaptation et pulsions. */
export function tickMilieu(state: GameState): void {
  if (state.tick % TPS !== 0 || state.gameOver) return;
  if (MILIEU.adaptations) {
    const surv = Math.max(0, state.waves.number - 1);
    const due = surv < ADAPT_RULES.fromWave ? 0 : Math.min(ADAPT_RULES.max, 1 + Math.floor((surv - ADAPT_RULES.fromWave) / ADAPT_RULES.every));
    if (due > 0) {
      const a = (state.adapt ??= { taken: [], offers: 0 });
      while (a.offers < due) {
        const o = adaptOffer(state.seed, state.planet, a.offers);
        if (o === null) break;
        a.offers++;
        state.events.push({ type: 'adaptOffre', a: o[0], b: o[1] });
      }
    }
  }
  if (!MILIEU.pulsions) return;
  if (state.pulsions === undefined) {
    if (state.waves.number < PULSION_RULES.fromWave) return;
    state.pulsions = { next: state.tick, n: 0, done: 0, failed: 0, serie: 0 };
  }
  const p = state.pulsions;
  if (p.cur !== undefined) {
    const cur = p.cur;
    const def = PULSIONS.find((d) => d.id === cur.id);
    if (def === undefined) { p.cur = undefined; return; }
    const have = palierValue(state, def.stat) - cur.base;
    if (have >= def.want) {
      const mult = 1 + PULSION_RULES.serieBonus * Math.min(PULSION_RULES.serieMax, p.serie);
      const r: Cost = {};
      for (const k in def.reward) r[k as keyof Cost] = Math.round((def.reward[k as keyof Cost] as number) * mult);
      gain(state, r);
      p.serie++; p.done++;
      state.events.push({ type: 'pulsion', etat: 'reussie', id: def.id, gain: r });
    } else if (state.tick >= cur.until) {
      p.serie = 0; p.failed++;
      state.events.push({ type: 'pulsion', etat: 'ratee', id: def.id });
    } else return;
    p.last = cur.id; p.cur = undefined; p.next = state.tick + PULSION_RULES.rest;
    return;
  }
  if (state.tick >= p.next && state.waves.phase === 'calme') {
    const stade = state.evo.stage;
    const eligibles = PULSIONS.filter((d) => stade >= d.minStage && stade <= (d.maxStage ?? 4) && d.id !== p.last && possible(state, d));
    if (eligibles.length === 0) { p.next = state.tick + PULSION_RULES.retry; return; }
    const i = Math.floor(hash2(mixSeed(state.seed, state.planet), p.n, 311) * eligibles.length);
    const def = eligibles[i];
    p.cur = { id: def.id, base: palierValue(state, def.stat), until: state.tick + def.ticks };
    p.n++;
    state.events.push({ type: 'pulsion', etat: 'debut', id: def.id });
  }
}
