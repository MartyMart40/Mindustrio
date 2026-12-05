// Banquise : le grand froid ralentit la pousse des tentacules hors du tapis, pas dessus.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { HEALING } from '../src/content/content';
import { startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

const HEAL = HEALING.perSec;
beforeEach(() => { HEALING.perSec = 0; resetWorld(); });
afterEach(() => { HEALING.perSec = HEAL; });

/** Tics pour pousser un tentacule du cerveau jusqu'à `longueur` tuiles à l'est. */
function ticsPour(planet: number, longueur: number): number {
  const s: GameState = makeState(100000);
  s.planet = planet;
  const r = startGrowth(s, { x: 0, y: 0 }, { x: longueur, y: 0 });
  expect(r.ok).toBe(true);
  let n = 0;
  while (s.growth.length > 0 && n < 20000) { s.tick++; tickTentacles(s); n++; }
  expect(s.growth.length).toBe(0);
  return n;
}

describe('banquise : grand froid', () => {
  it('une pousse longue met plus de temps qu\'en prairie, au plus 1 / 0,7 fois plus', () => {
    const prairie = ticsPour(1, 40), banquise = ticsPour(7, 40);
    expect(banquise).toBeGreaterThan(prairie * 1.25);
    expect(banquise).toBeLessThanOrEqual(Math.ceil(prairie / 0.7) + 2);
  });
  it('sous le tapis de la colonie, la pousse garde sa vitesse', () => {
    const s: GameState = makeState(100000);
    s.planet = 7;
    // toute la future ligne est déjà sous le tapis : aucun gel
    for (let x = 0; x <= 5; x++) s.tapis.add(tkey(x, 0));
    const r = startGrowth(s, { x: 0, y: 0 }, { x: 5, y: 0 });
    expect(r.ok).toBe(true);
    let n = 0;
    while (s.growth.length > 0 && n < 5000) { s.tick++; tickTentacles(s); n++; }
    expect(n).toBe(ticsPour(1, 5));
  });
  it('rien ne change hors banquise', () => {
    expect(ticsPour(3, 20)).toBe(ticsPour(1, 20));
  });
});
