// Brouilleur : posé à la main dans le bac à sable (sans mocks de simulation).
import { describe, expect, it } from 'vitest';
import { humainsBac } from '../src/sim/bac';
import { applyCommand, createGame } from '../src/sim/sim';

describe('bac à sable', () => {
  it('le brouilleur se pose à la main ; un soldat, non', () => {
    const s = createGame(1, { difficulty: 'normal', planet: 5, bac: { stade: 3 } });
    expect(humainsBac()).toEqual(['brouilleur']);
    expect(applyCommand(s, { type: 'bac', act: { k: 'boss', id: 'brouilleur', x: 12, y: 12 } }).ok).toBe(true);
    expect([...s.humans.values()].some((h) => h.type === 'brouilleur')).toBe(true);
    expect(applyCommand(s, { type: 'bac', act: { k: 'boss', id: 'soldat', x: 12, y: 12 } }).ok).toBe(false);
  });
});
