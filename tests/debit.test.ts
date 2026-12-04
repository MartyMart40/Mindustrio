/** Débit du cerveau : plafond de matériaux par minute, neutre par défaut. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { BRAIN, INTAKE_NEUTRAL } from '../src/content/content';
import { deserialize, serialize } from '../src/sim/save';
import { intakeCap, rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

const SAVED = BRAIN.sizes.map((z) => z.intake);
beforeEach(() => resetWorld());
afterEach(() => { BRAIN.sizes.forEach((z, i) => { z.intake = SAVED[i]; }); });

function base(): GameState {
  const s = makeState(5000);
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 6, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
/** Remplit la racine à chaque tic pendant `secs` secondes et renvoie la biomasse absorbée. */
function absorbedIn(s: GameState, secs: number): number {
  const root = s.segments.get(tkey(2, 0)) ?? [...s.segments.values()].find((g) => g.parent === -1)!;
  const before = s.stats.absorbed.biomasse;
  for (let i = 0; i < secs * TPS; i++) {
    s.tick++;
    for (const g of s.segments.values()) if (g.item === null) { g.item = 'biomasse'; g.progress = 99; }
    tickTentacles(s);
  }
  void root;
  return s.stats.absorbed.biomasse - before;
}

describe('débit du cerveau', () => {
  it('neutre par défaut : aucun plafond, aucun crédit gardé', () => {
    expect(BRAIN.sizes.every((z) => z.intake === INTAKE_NEUTRAL)).toBe(true);
    const s = base();
    expect(intakeCap(s)).toBe(Infinity);
    absorbedIn(s, 5);
    expect(s.intake).toBeUndefined();
  });

  it('plafonné : ne dépasse pas le débit par minute, et le multiplicateur d\'évolution le relève', () => {
    for (const z of BRAIN.sizes) z.intake = 120; // 2 paquets par seconde
    const s = base();
    const got = absorbedIn(s, 30);
    expect(got).toBeGreaterThan(40);
    expect(got).toBeLessThanOrEqual(2 * 30 + 12);
    const t = base();
    t.evo.mods.intake = 2;
    expect(intakeCap(t)).toBe(240);
    const more = absorbedIn(t, 30);
    expect(more).toBeGreaterThan(got * 1.6);
  });

  it('le crédit survit à la sauvegarde', () => {
    for (const z of BRAIN.sizes) z.intake = 120;
    const s = base();
    absorbedIn(s, 3);
    const t = deserialize(serialize(s));
    expect(t.intake).toBe(s.intake);
  });
});
