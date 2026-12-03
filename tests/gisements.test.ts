/** Gisements libres : fonction pure de lecture. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../src/sim/sim';
import { serialize } from '../src/sim/save';
import { GISEMENTS, gisementsLibres } from '../src/sim/gisements';
import { nodeAt } from '../src/sim/world';
import type { Segment } from '../src/sim/types';
import { tkey } from '../src/sim/types';

const centre = (s: ReturnType<typeof createGame>) => ({ x: s.brain.x, y: s.brain.y });

describe('gisementsLibres', () => {
  it('rend des cibles valides, au plus max', () => {
    const s = createGame(7);
    const l = gisementsLibres(s, centre(s));
    expect(l.length).toBeGreaterThan(0);
    expect(l.length).toBeLessThanOrEqual(GISEMENTS.max);
    for (const g of l) {
      const n = nodeAt(s, g.x, g.y);
      expect(n).not.toBeNull();
      expect(n!.kind).toBe(g.kind);
      expect(n!.amount).toBeGreaterThan(0);
      expect(s.segments.has(tkey(g.x, g.y))).toBe(false);
      expect(g.tuiles).toBeGreaterThanOrEqual(1);
      expect(g.reste).toBeGreaterThan(0);
    }
  });

  it('types différents en tête, puis tri par distance', () => {
    const s = createGame(7);
    const l = gisementsLibres(s, centre(s), { max: 50 });
    const kinds = new Set<number>(l.map((g) => g.kind));
    const tete = l.slice(0, kinds.size);
    expect(new Set<number>(tete.map((g) => g.kind)).size).toBe(kinds.size);
    const suite = l.slice(kinds.size);
    for (let i = 1; i < suite.length; i++) expect(suite[i].dist).toBeGreaterThanOrEqual(suite[i - 1].dist);
    for (let i = 1; i < tete.length; i++) expect(tete[i].dist).toBeGreaterThanOrEqual(tete[i - 1].dist);
  });

  it('est pure et déterministe', () => {
    const s = createGame(7);
    const avant = JSON.stringify(serialize(s));
    const n = s.chunks.size;
    const a = gisementsLibres(s, centre(s));
    const b = gisementsLibres(s, centre(s));
    expect(a).toEqual(b);
    expect(JSON.stringify(serialize(s))).toBe(avant);
    expect(s.chunks.size).toBe(n);
  });

  it('écarte un amas pris par un segment', () => {
    const s = createGame(7);
    const l = gisementsLibres(s, centre(s));
    const g = l[0];
    s.segments.set(tkey(g.x, g.y), { x: g.x, y: g.y, parent: -1, connected: true } as Segment);
    for (const h of gisementsLibres(s, centre(s), { max: 50 })) {
      if (h.kind === g.kind) expect(Math.hypot(h.x - g.x, h.y - g.y)).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('respecte max et rayon', () => {
    const s = createGame(7);
    expect(gisementsLibres(s, centre(s), { max: 2 }).length).toBeLessThanOrEqual(2);
    // point sans nœud : on cherche une tuile vide dans la zone de sécurité du cerveau
    expect(gisementsLibres(s, { x: s.brain.x + 3, y: s.brain.y }, { rayon: 1 })).toEqual([]);
  });
});
