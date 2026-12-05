/** Cibles du bouton Voir : logique pure, sans DOM. */
import type { GameState, Pt } from '../sim/types';
import { tkeyX, tkeyY } from '../sim/types';

/**
 * La tuile de tapis vivant libre la plus proche de `vise`, hors du cerveau : le bouton Voir d'un objectif
 * qui demande de poser sur le tapis ne doit jamais montrer un sol où la pose est refusée (« Hors du tapis vivant »).
 * Renvoie `vise` tel quel si le tapis est vide.
 */
export function pointSurTapis(state: GameState, vise: Pt): Pt {
  const r = (state.brain.r ?? 1) + 1;
  let best: Pt | null = null, bd = Infinity;
  for (const k of state.tapis) {
    const x = tkeyX(k), y = tkeyY(k);
    if (state.organAt.has(k) || state.segments.has(k)) continue;
    if (Math.abs(x - state.brain.x) <= r && Math.abs(y - state.brain.y) <= r) continue;
    const d = (x - vise.x) * (x - vise.x) + (y - vise.y) * (y - vise.y);
    if (d < bd || (d === bd && best !== null && (y < best.y || (y === best.y && x < best.x)))) { bd = d; best = { x, y }; }
  }
  return best || vise;
}
