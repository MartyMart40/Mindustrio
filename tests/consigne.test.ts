// sim-06 : consigne des couveuses (éclosion choisie, prix, posture) par applyCommand, et sauvegarde.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { CREATURES, ORGANS } from '../src/content/content';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Organ } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

function couveuse(): { s: GameState; o: Organ } {
  const s = makeState(100000);
  s.stock.fer = 1000; s.stock.methane = 1000; s.stock.chitine = 1000;
  s.evo.stage = 3;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  expect(placeOrgan(s, 'couveuse', 5, 2).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(5, 2)) as number) as Organ;
  o.building = 0;
  return { s, o };
}

beforeEach(() => resetWorld());

describe('consigne', () => {
  it("la couveuse fait éclore la créature choisie, à son prix", () => {
    const { s, o } = couveuse();
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'cracheuse' }).ok).toBe(true);
    const bio = s.stock.biomasse, ch4 = s.stock.methane;
    s.tick++; tickOrgans(s);
    const c = [...s.creatures.values()][0];
    expect(c.type).toBe('cracheuse');
    expect(c.home).toBe(o.id);
    expect(bio - s.stock.biomasse).toBeCloseTo(CREATURES.cracheuse.cost!.biomasse as number, 6);
    expect(ch4 - s.stock.methane).toBeCloseTo(2, 6);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'veilleur' }).ok).toBe(true);
    o.cooldown = 0;
    const chit = s.stock.chitine;
    s.tick++; tickOrgans(s);
    expect([...s.creatures.values()].map((x) => x.type)).toEqual(['cracheuse', 'veilleur']);
    expect(chit - s.stock.chitine).toBeCloseTo(1, 6);
    // la matrice garde le broyeur
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'broyeur' }).ok).toBe(false);
    expect(ORGANS.couveuse.spawns).not.toContain('broyeur');
  });
  it('la consigne survit à la sauvegarde ; une ancienne sauvegarde sans consigne est en chasse', () => {
    const { s, o } = couveuse();
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'veilleur', posture: 'escorte' });
    s.alarm = { x: 3, y: 0, tick: s.tick };
    const r = deserialize(serialize(s));
    const o2 = r.organs.get(o.id) as Organ;
    expect(o2.posture).toBe('escorte');
    expect(o2.hatch).toBe('veilleur');
    expect(r.alarm).toEqual(s.alarm);
    const raw = JSON.parse(serialize(s));
    for (const [, v] of raw.organs.v as [number, Record<string, unknown>][]) { delete v.posture; delete v.hatch; }
    delete raw.alarm;
    const old = deserialize(JSON.stringify(raw));
    expect(old.organs.get(o.id)?.posture).toBeUndefined();
    expect(old.alarm).toBeUndefined();
    old.tick++; tickOrgans(old);
    expect([...old.creatures.values()][0].type).toBe('rampant');
  });
});
