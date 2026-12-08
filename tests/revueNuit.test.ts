// Revue de correction des fonctionnalités de la nuit : noctules endormies dont le perchoir disparaît, restes d’une planète à l’autre.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { spawnCreature, tickCombat } from '../src/sim/combat';
import { TPS, tkey } from '../src/sim/types';
import type { GameState, Organ } from '../src/sim/types';
import { makeState } from './_fauxMonde';

const JOUR = 0;

function etat(tick: number): GameState {
  const s = makeState(100000);
  s.tick = tick;
  for (let x = -6; x <= 80; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function perchoir(s: GameState, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'perchoir', x, y, hp: 240, maxHp: 240, connected: true, cooldown: 1e9, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}

describe('perchoir retiré pendant le sommeil', () => {
  it('les noctules endormies ne se téléportent pas au perchoir le plus proche : elles y volent', () => {
    const s = etat(JOUR);
    const a = perchoir(s, 10, 0), b = perchoir(s, 60, 0);
    const c = spawnCreature(s, 'noctule', 10.4, 0.6);
    c.home = a.id; c.perche = true;
    run(s, 5);
    s.organs.delete(a.id); s.organAt.delete(tkey(10, 0));
    const x0 = c.x;
    run(s, 2);
    expect(Math.abs(c.x - x0)).toBeLessThan(2); // avant la correction : saut de 50 tuiles en un tic
    expect(c.perche).not.toBe(true);
    run(s, 40 * TPS);
    expect(c.perche).toBe(true);
    expect(Math.hypot(c.x - (b.x + 0.5), c.y - (b.y + 0.5))).toBeLessThan(1);
  });
});
