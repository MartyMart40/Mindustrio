import type { Cost, GameState, ItemId, Stock } from './types';

export const emptyStock = (): Stock => ({
  biomasse: 0, minerai_fer: 0, minerai_or: 0, fer: 0, or: 0, methane: 0, ichor: 0, chitine: 0, neurogel: 0, adn: 0,
});

export function canAfford(state: GameState, cost: Cost, mult = 1): boolean {
  for (const k in cost) if (state.stock[k as ItemId] < (cost[k as ItemId] as number) * mult) return false;
  return true;
}
/** Paie si possible. Renvoie faux sans rien retirer sinon. */
export function pay(state: GameState, cost: Cost, mult = 1): boolean {
  if (!canAfford(state, cost, mult)) return false;
  for (const k in cost) state.stock[k as ItemId] -= (cost[k as ItemId] as number) * mult;
  return true;
}
export function gain(state: GameState, cost: Cost, mult = 1): void {
  for (const k in cost) state.stock[k as ItemId] += (cost[k as ItemId] as number) * mult;
}
/** Un paquet arrive au cerveau : entre au stock et aux statistiques. */
export function deliver(state: GameState, item: ItemId, n = 1): void {
  state.stock[item] += n;
  state.stats.absorbed[item] += n;
}
