/**
 * Mesure des revenus côté interface : la simulation ne tient que des totaux,
 * on en tire des débits sur une fenêtre glissante.
 */
import { ITEM_ORDER } from '../content/content';
import { TPS } from '../sim/types';
import type { GameState, ItemId } from '../sim/types';
import { uiState } from './objectives';

const STEP = 10;            // tics entre deux relevés
const KEEP = 70 * TPS;      // historique conservé

interface Sample { tick: number; cum: number[]; net: number[] }

export class Meter {
  private samples: Sample[] = [];
  private cum: number[] = ITEM_ORDER.map(() => 0);
  /** variation signée du stock depuis le début (revenus moins dépenses de toute nature) */
  private netCum: number[] = ITEM_ORDER.map(() => 0);
  private prevAbs: number[] | null = null;
  private prevStock: number[] = [];
  private lastTick = -1;
  private seed = 0;

  reset(): void {
    this.samples.length = 0;
    this.cum = ITEM_ORDER.map(() => 0);
    this.netCum = ITEM_ORDER.map(() => 0);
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
        this.netCum[i] += stock[i] - this.prevStock[i];
      }
    }
    this.prevAbs = abs; this.prevStock = stock;
    this.lastTick = state.tick;
    this.samples.push({ tick: state.tick, cum: this.cum.slice(), net: this.netCum.slice() });
    while (this.samples.length > 2 && state.tick - this.samples[0].tick > KEEP) this.samples.shift();
  }

  /** Revenu moyen par seconde de jeu sur les dernières `seconds` secondes. */
  rate(id: ItemId, seconds: number): number {
    return this.slope(id, seconds, 'cum');
  }

  /** Solde moyen par seconde de jeu : variation réelle du stock (revenus moins toutes les dépenses), négatif quand il baisse. */
  net(id: ItemId, seconds: number): number {
    return this.slope(id, seconds, 'net');
  }

  private slope(id: ItemId, seconds: number, field: 'cum' | 'net'): number {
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
    return ((now[field][i] - old[field][i]) / span) * TPS;
  }
}

/** Historique de la partie pour l'écran de défaite : biomasse et alerte au fil du temps. */
export class History {
  /**
   * Triplets (seconde de jeu, biomasse, alerte) rangés dans `state.ui.hist` : l'historique
   * est sauvegardé avec la partie et survit donc au rechargement.
   */
  static data(state: GameState): number[] {
    const ui = uiState(state);
    if (!Array.isArray(ui.hist)) ui.hist = [];
    return ui.hist as number[];
  }

  reset(): void { /* l'historique vit dans la partie : rien à vider ici */ }

  sample(state: GameState): void {
    const ui = uiState(state);
    const d = History.data(state);
    const step = typeof ui.histStep === 'number' && ui.histStep > 0 ? ui.histStep : 10;
    const t = Math.floor(state.tick / TPS);
    if (d.length && t - d[d.length - 3] < step) return;
    d.push(t, Math.round(state.stock.biomasse), Math.round(state.waves.alerte));
    if (d.length > 3 * 200) {
      // trop de points : on n'en garde qu'un sur deux et on espace les suivants
      const k: number[] = [];
      for (let i = 0; i < d.length; i += 6) k.push(d[i], d[i + 1], d[i + 2]);
      ui.hist = k; ui.histStep = step * 2;
    }
  }
}
