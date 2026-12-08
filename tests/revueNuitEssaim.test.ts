// Revue de correction : rien de la nuit (fusées, braises, nuit suivie) ne survit à l’essaimage.
import { describe, expect, it } from 'vitest';
import { SWARM } from '../src/content/content';
import { swarm, swarmOptions } from '../src/sim/planet';
import { createGame } from '../src/sim/sim';
import type { ItemId } from '../src/sim/types';

describe('essaimage : rien de la nuit ne survit à la planète', () => {
  it('fusées, braises et nuit suivie sont effacées', () => {
    const s = createGame(5, { planet: 3 });
    s.conquered = true;
    for (const k in SWARM.cost) s.stock[k as ItemId] = (SWARM.cost[k as ItemId] as number) + 5;
    s.fusees = [{ x0: 1, y0: 1, x: 2, y: 2, t: 10 }];
    s.braises = [{ x: 1, y: 1, r: 1, ttl: 5, max: 5 }];
    s.nuitNoctules = { perdue: true };
    expect(swarm(s, swarmOptions(s)[0]).ok).toBe(true);
    expect(s.planet).toBe(4);
    expect(s.fusees).toBeUndefined();
    expect(s.braises).toBeUndefined();
    expect(s.nuitNoctules).toBeUndefined();
  });
});
