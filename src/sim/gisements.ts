/**
 * Gisements libres : lecture PURE de l'état. Jamais d'écriture dans `state`, pas de `rngNext`, pas d'événement,
 * pas de `getChunk` ni `ensureArea` (seul `nodeAt` est utilisé, qui ne charge rien).
 */
import { isBrainTile } from './tentacles';
import type { GameState, Pt } from './types';
import { NodeKind, tkey } from './types';
import { nodeAt } from './world';

export const GISEMENTS = {
  /** demi-côté du carré fouillé autour du centre, en tuiles */
  rayon: 26,
  /** gisements rendus au plus */
  max: 6,
};

/** Un amas de nœuds voisins du même type, sans tentacule dessus. */
export interface Gisement {
  /** la tuile de l'amas la plus proche du réseau : la cible à proposer */
  x: number; y: number;
  kind: NodeKind;
  /** tuiles de l'amas vues dans le carré, et quantité restante cumulée */
  tuiles: number; reste: number;
  /** distance (euclidienne, arrondie) de la cible au point relié le plus proche */
  dist: number;
}

export function gisementsLibres(state: GameState, centre: Pt, opts?: { rayon?: number; max?: number }): Gisement[] {
  const rayon = opts?.rayon ?? GISEMENTS.rayon;
  const max = opts?.max ?? GISEMENTS.max;
  const cx = Math.round(centre.x), cy = Math.round(centre.y);
  const x0 = cx - rayon, x1 = cx + rayon, y0 = cy - rayon, y1 = cy + rayon;
  const w = x1 - x0 + 1;
  const kinds = new Map<number, NodeKind>();
  const amounts = new Map<number, number>();
  const idx = (x: number, y: number): number => (y - y0) * w + (x - x0);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const n = nodeAt(state, x, y);
      if (n !== null && n.amount > 0) { kinds.set(idx(x, y), n.kind); amounts.set(idx(x, y), n.amount); }
    }
  }
  // points reliés : cerveau et segments connectés dans le grand carré
  const pts: Pt[] = [{ x: state.brain.x, y: state.brain.y }];
  const R2 = 2 * rayon;
  for (const s of state.segments.values()) {
    if (s.connected && Math.abs(s.x - cx) <= R2 && Math.abs(s.y - cy) <= R2) pts.push({ x: s.x, y: s.y });
  }
  const vu = new Set<number>();
  const out: Gisement[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i0 = idx(x, y);
      if (!kinds.has(i0) || vu.has(i0)) continue;
      const kind = kinds.get(i0) as NodeKind;
      const amas: Pt[] = [];
      const pile: Pt[] = [{ x, y }];
      vu.add(i0);
      while (pile.length) {
        const p = pile.pop() as Pt;
        amas.push(p);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = p.x + dx, ny = p.y + dy;
            if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
            const j = idx(nx, ny);
            if (vu.has(j) || kinds.get(j) !== kind) continue;
            vu.add(j);
            pile.push({ x: nx, y: ny });
          }
        }
      }
      if (amas.some((p) => state.segments.has(tkey(p.x, p.y)) || isBrainTile(state, p.x, p.y))) continue;
      let reste = 0;
      let best: Pt | null = null, bd = Infinity;
      for (const p of amas) {
        reste += amounts.get(idx(p.x, p.y)) ?? 0;
        let d = Infinity;
        for (const q of pts) { const e = (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y); if (e < d) d = e; }
        if (d < bd || (d === bd && best !== null && (p.y < best.y || (p.y === best.y && p.x < best.x)))) { bd = d; best = p; }
      }
      if (best === null) continue;
      out.push({ x: best.x, y: best.y, kind, tuiles: amas.length, reste, dist: Math.round(Math.sqrt(bd)) });
    }
  }
  out.sort((a, b) => a.dist - b.dist || a.y - b.y || a.x - b.x);
  const premiers: Gisement[] = [], autres: Gisement[] = [];
  const types = new Set<NodeKind>();
  for (const g of out) { if (types.has(g.kind)) autres.push(g); else { types.add(g.kind); premiers.push(g); } }
  return premiers.concat(autres).slice(0, max);
}
