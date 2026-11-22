// Partie complète sans affichage : vérifie que tous les systèmes tiennent ensemble.
import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { nodeAt } from '../src/sim/world';
import { NodeKind, TPS } from '../src/sim/types';
import type { GameState } from '../src/sim/types';
import { WAVES } from '../src/content/content';

function nearest(state: GameState, kind: NodeKind, maxR: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bd = Infinity;
  for (let y = -maxR; y <= maxR; y++) for (let x = -maxR; x <= maxR; x++) {
    const n = nodeAt(state, x, y);
    if (n && n.kind === kind) { const d = x * x + y * y; if (d < bd) { bd = d; best = { x, y }; } }
  }
  return best;
}
const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) tick(s); };

describe('partie complète', () => {
  it('pousse un tentacule vers un arbre et gagne de la biomasse', () => {
    const s = createGame(1234);
    const tree = nearest(s, NodeKind.Arbre, 14)!;
    expect(tree).toBeTruthy();
    const before = s.stock.biomasse;
    const r = applyCommand(s, { type: 'pousser', from: { x: 0, y: 0 }, to: tree });
    expect(r.ok).toBe(true);
    expect(s.stock.biomasse).toBeLessThan(before);
    run(s, 40 * TPS);
    expect(s.segments.size).toBeGreaterThan(0);
    expect(s.stats.absorbed.biomasse).toBeGreaterThan(0);
  });

  it('subit un assaut et finit par perdre sans défense', () => {
    const s = createGame(99);
    run(s, WAVES.firstDelay + 5 * TPS);
    expect(s.humans.size + s.waves.queue.length).toBeGreaterThan(0);
    for (let i = 0; i < 40 * 60 * TPS && !s.gameOver; i++) tick(s);
    expect(s.gameOver).toBe(true);
  });

  it('est déterministe et se sauvegarde', () => {
    const play = () => {
      const s = createGame(7);
      const tree = nearest(s, NodeKind.Arbre, 14)!;
      applyCommand(s, { type: 'pousser', from: { x: 0, y: 0 }, to: tree });
      run(s, 60 * TPS);
      return s;
    };
    const a = play(), b = play();
    expect(serialize(a)).toBe(serialize(b));
    const c = deserialize(serialize(a));
    run(a, 30 * TPS); run(c, 30 * TPS);
    expect(c.stock).toEqual(a.stock);
    expect(c.segments.size).toBe(a.segments.size);
    expect(c.rng).toBe(a.rng);
  });
});
