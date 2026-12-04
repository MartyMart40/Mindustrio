/** Spawner de tapis : il étale le tapis vivant autour de lui sans être un segment. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { ORGANS, ORGAN_ORDER } from '../src/content/content';
import { canPlaceOrgan, damageOrgan, placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { rebuildDerived, removeAt, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Organ } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

beforeEach(() => resetWorld());

/** Tentacule de (2,0) à (10,0) poussé, stade 2. */
function base(): GameState {
  const s = makeState(5000);
  s.stock.fer = 1000;
  s.evo.stage = 2;
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); tickTentacles(s); }
}
const spawner = (s: GameState): Organ => [...s.organs.values()].find((o) => o.type === 'spawner') as Organ;

describe('spawner de tapis', () => {
  it('fiche : stade 2, tapis, dans le menu, rayon positif', () => {
    const d = ORGANS.spawner;
    expect(d.place).toBe('tapis');
    expect(d.stage).toBe(2);
    expect(d.tapisRadius).toBeGreaterThan(0);
    expect(d.name).toBe('Spawner de tapis');
    expect(ORGAN_ORDER).toContain('spawner');
  });

  it('exige du tapis sous lui, puis étend la zone constructible une fois poussé', () => {
    const s = base();
    expect(canPlaceOrgan(s, 'spawner', 10, 12).ok).toBe(false);
    expect(placeOrgan(s, 'spawner', 10, 2).ok).toBe(true);
    // en pousse : pas encore de tapis
    expect(s.tapis.has(tkey(10, 6))).toBe(false);
    run(s, ORGANS.spawner.buildTicks + 2);
    expect(s.tapis.has(tkey(10, 6))).toBe(true);
    expect(canPlaceOrgan(s, 'epine', 10, 6).ok).toBe(true);
    expect(spawner(s).connected).toBe(true);
  });

  it('un spawner posé sur le tapis d\'un autre s\'allume à son tour', () => {
    const s = base();
    placeOrgan(s, 'spawner', 10, 2);
    run(s, ORGANS.spawner.buildTicks + 2);
    expect(placeOrgan(s, 'spawner', 10, 6).ok).toBe(true);
    run(s, ORGANS.spawner.buildTicks + 2);
    expect(s.tapis.has(tkey(10, 10))).toBe(true);
  });

  it('détruit ou retiré : son tapis recule, et ce qu\'il portait est coupé', () => {
    const s = base();
    placeOrgan(s, 'spawner', 10, 2);
    run(s, ORGANS.spawner.buildTicks + 2);
    placeOrgan(s, 'epine', 10, 6);
    expect(s.tapis.has(tkey(10, 6))).toBe(true);
    const o = spawner(s);
    damageOrgan(s, o.id, 1e6);
    run(s, 2);
    expect(s.tapis.has(tkey(10, 6))).toBe(false);
    const epine = [...s.organs.values()].find((g) => g.type === 'epine') as Organ;
    expect(epine.connected).toBe(false);
    // retrait par le joueur
    const t = base();
    placeOrgan(t, 'spawner', 10, 2);
    run(t, ORGANS.spawner.buildTicks + 2);
    expect(removeAt(t, 10, 2).ok).toBe(true);
    run(t, 2);
    expect(t.tapis.has(tkey(10, 6))).toBe(false);
  });

  it('une coupe du tentacule éteint le spawner qui en dépendait', () => {
    const s = base();
    placeOrgan(s, 'spawner', 10, 2);
    run(s, ORGANS.spawner.buildTicks + 2);
    expect(s.tapis.has(tkey(10, 6))).toBe(true);
    removeAt(s, 8, 0); // coupe la fin du tentacule
    run(s, 2);
    expect(spawner(s).connected).toBe(false);
    expect(s.tapis.has(tkey(10, 6))).toBe(false);
  });

  it('survit à la sauvegarde', () => {
    const s = base();
    placeOrgan(s, 'spawner', 10, 2);
    run(s, ORGANS.spawner.buildTicks + 2);
    const t = deserialize(serialize(s));
    expect(t.tapis.has(tkey(10, 6))).toBe(true);
  });
});
