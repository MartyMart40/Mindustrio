// Serpent céleste : le compteur de méga-bibittes écloses suit l'essaimage (sans le faux monde de serpent.test.ts).
import { describe, expect, it } from 'vitest';
import { swarmOptions } from '../src/sim/planet';
import { serpentDebloque } from '../src/sim/serpent';
import { applyCommand, createGame } from '../src/sim/sim';

describe('déblocage du Serpent céleste et essaimage', () => {
  it('le compteur survit au changement de planète', () => {
    const s = createGame(12, { planet: 1 });
    s.megasEclos = ['reine', 'behemoth'];
    s.conquered = true; s.stock.ichor = 100;
    expect(applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] }).ok).toBe(true);
    expect(s.planet).toBe(2);
    expect(s.megasEclos).toEqual(['reine', 'behemoth']);
    expect(serpentDebloque(s)).toBe(true);
  });
  it('sans méga écloses, rien n apparaît dans l état après l essaimage', () => {
    const s = createGame(13, { planet: 1 });
    s.conquered = true; s.stock.ichor = 100;
    expect(applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] }).ok).toBe(true);
    expect(s.megasEclos).toBeUndefined();
    expect(serpentDebloque(s)).toBe(false);
  });
});
