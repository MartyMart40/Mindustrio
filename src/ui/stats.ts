/**
 * Mesure des revenus côté interface : la simulation ne tient que des totaux,
 * on en tire des débits sur une fenêtre glissante.
 */
import { ITEM_ORDER } from '../content/content';
import { TPS } from '../sim/types';
import type { GameState, ItemId } from '../sim/types';

const STEP = 10;            // tics entre deux relevés
const KEEP = 70 * TPS;      // historique conservé

interface Sample { tick: number; cum: number[] }

export class Meter {
  private samples: Sample[] = [];
  private cum: number[] = ITEM_ORDER.map(() => 0);
  private prevAbs: number[] | null = null;
  private prevStock: number[] = [];
  private lastTick = -1;
  private seed = 0;

  reset(): void {
    this.samples.length = 0;
    this.cum = ITEM_ORDER.map(() => 0);
    this.prevAbs = null;
    this.lastTick = -1;
  }

  /** À appeler souvent : ne relève que tous les STEP tics. */
  sample(state: GameState): void {
    if (state.tick < this.lastTick || state.seed !== this.seed) { this.reset(); this.seed = state.seed; }
    if (this.prevAbs !== null && state.tick - this.lastTick < STEP) return;
    const abs = ITEM_ORDER.map((id) => state.stats.absorbed[id] || 0);
    const stock = ITEM_ORDER.map((id) => state.stock[id] || 0);
    if (this.prevAbs !== null) {
      for (let i = 0; i < ITEM_ORDER.length; i++) {
        // revenu = ce qui a été absorbé, ou à défaut ce qui est apparu dans le stock (digestion, butin)
        const gain = Math.max(abs[i] - this.prevAbs[i], stock[i] - this.prevStock[i], 0);
        this.cum[i] += gain;
      }
    }
    this.prevAbs = abs; this.prevStock = stock;
    this.lastTick = state.tick;
    this.samples.push({ tick: state.tick, cum: this.cum.slice() });
    while (this.samples.length > 2 && state.tick - this.samples[0].tick > KEEP) this.samples.shift();
  }

  /** Revenu moyen par seconde de jeu sur les dernières `seconds` secondes. */
  rate(id: ItemId, seconds: number): number {
    const n = this.samples.length;
    if (n < 2) return 0;
    const i = ITEM_ORDER.indexOf(id);
    const now = this.samples[n - 1];
    const from = now.tick - seconds * TPS;
    let k = n - 2;
    while (k > 0 && this.samples[k - 1].tick >= from) k--;
    const old = this.samples[k];
    const span = now.tick - old.tick;
    if (span <= 0) return 0;
    return ((now.cum[i] - old.cum[i]) / span) * TPS;
  }
}

/** Historique de la partie pour l'écran de défaite : biomasse et alerte au fil du temps. */
export class History {
  /** triplets : seconde de jeu, biomasse, alerte */
  data: number[] = [];
  private last = -1e9;
  private step = 5 * TPS;
  private seed = 0;

  reset(): void { this.data = []; this.last = -1e9; this.step = 5 * TPS; }

  sample(state: GameState): void {
    if (state.seed !== this.seed || state.tick < this.last) { this.reset(); this.seed = state.seed; }
    if (state.tick - this.last < this.step) return;
    this.last = state.tick;
    this.data.push(state.tick / TPS, state.stock.biomasse, state.waves.alerte);
    if (this.data.length > 3 * 480) {
      // trop de points : on n'en garde qu'un sur deux et on espace les suivants
      const d: number[] = [];
      for (let i = 0; i < this.data.length; i += 6) d.push(this.data[i], this.data[i + 1], this.data[i + 2]);
      this.data = d; this.step *= 2;
    }
  }
}
