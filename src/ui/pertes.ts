/**
 * Suivi des dégâts et des pertes, vu par l'interface : la simulation ne dit pas quand un organe
 * est touché ou détruit, on compare donc son état d'un passage à l'autre. Sert aux éclats sur la
 * carte, aux messages « organe perdu » et au bilan de fin d'assaut.
 */
import type { GameState, OrganId } from '../sim/types';

export interface LossScan {
  /** organes qui viennent de perdre de la vie */
  hits: { x: number; y: number }[];
  /** organes disparus sans que le joueur les ait retirés */
  lost: { type: OrganId; x: number; y: number }[];
  /** vie perdue par le cerveau depuis le dernier passage */
  brain: number;
}

export interface WaveTally { organs: number; cuts: number; kills: number; brain: number; last: { x: number; y: number } | null }

export class Losses {
  private seen = new Map<number, { type: OrganId; x: number; y: number; hp: number }>();
  private brainHp = -1;
  private kills0 = 0;
  private tally: WaveTally = { organs: 0, cuts: 0, kills: 0, brain: 0, last: null };

  /** Repart de l'état courant sans rien signaler : nouvelle partie, chargement, retrait voulu par le joueur. */
  sync(state: GameState): void {
    this.seen.clear();
    for (const o of state.organs.values()) this.seen.set(o.id, { type: o.type, x: o.x, y: o.y, hp: o.hp });
    this.brainHp = state.brain.hp;
  }

  reset(state: GameState): void {
    this.sync(state);
    this.startWave(state);
  }

  /** Début d'un assaut : le bilan repart de zéro. */
  startWave(state: GameState): void {
    this.kills0 = state.stats.humansKilled;
    this.tally = { organs: 0, cuts: 0, kills: 0, brain: 0, last: null };
  }

  /** Un tentacule vient d'être coupé par l'ennemi. */
  noteCut(x: number, y: number): void { this.tally.cuts++; this.tally.last = { x, y }; }

  /** Bilan depuis le début de l'assaut. */
  waveTally(state: GameState): WaveTally {
    return { ...this.tally, kills: Math.max(0, state.stats.humansKilled - this.kills0) };
  }

  /** Compare l'état à celui du passage précédent. */
  scan(state: GameState): LossScan {
    const out: LossScan = { hits: [], lost: [], brain: 0 };
    if (this.brainHp >= 0 && state.brain.hp < this.brainHp - 0.01) out.brain = this.brainHp - state.brain.hp;
    this.brainHp = state.brain.hp;
    this.tally.brain += out.brain;
    for (const [id, was] of this.seen) {
      const o = state.organs.get(id);
      if (!o) {
        this.seen.delete(id);
        out.lost.push({ type: was.type, x: was.x, y: was.y });
        this.tally.organs++; this.tally.last = { x: was.x, y: was.y };
      } else if (o.hp < was.hp - 0.01) {
        out.hits.push({ x: o.x, y: o.y });
        was.hp = o.hp;
      } else was.hp = o.hp;
    }
    if (state.organs.size !== this.seen.size) {
      for (const o of state.organs.values()) if (!this.seen.has(o.id)) this.seen.set(o.id, { type: o.type, x: o.x, y: o.y, hp: o.hp });
    }
    return out;
  }
}

/** « Assaut 3 repoussé : 12 humains tués. Pertes : 2 organes, 3 segments de tentacule détruits. » */
export function waveSummary(number: number, t: WaveTally): string {
  const pl = (n: number, one: string, many: string): string => n + ' ' + (n > 1 ? many : one);
  const parts: string[] = [];
  if (t.organs) parts.push(pl(t.organs, 'organe', 'organes'));
  if (t.cuts) parts.push(pl(t.cuts, 'segment de tentacule détruit', 'segments de tentacule détruits'));
  if (t.brain >= 1) parts.push(Math.round(t.brain) + ' de vie du cerveau');
  return 'Assaut ' + number + ' repoussé' + (t.kills ? ' : ' + pl(t.kills, 'humain tué', 'humains tués') : '') + '. '
    + (parts.length ? 'Pertes : ' + parts.join(', ') + '.' : 'Aucune perte.');
}
