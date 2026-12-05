// ailes : ruche ailée et cocon royal (pose, éclosion, prix, plafond des méga, annonce, sauvegarde).
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { BROOD_RESERVE, CREATURES, MEGA_RESERVE, ORGANS } from '../src/content/content';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Organ, OrganId } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 1000; s.stock.methane = 5000; s.stock.chitine = 5000; s.stock.or = 5000; s.stock.neurogel = 1000; s.stock.ichor = 50;
  s.evo.stage = 4;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function pose(s: GameState, type: OrganId, x: number, y: number): Organ {
  expect(placeOrgan(s, type, x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
const tic = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); } };

beforeEach(() => resetWorld());

describe('ruche ailée', () => {
  it('fait éclore des libellules à leur prix, puis des guêpes sur consigne', () => {
    const s = monde();
    s.stock.biomasse = 1000;
    const o = pose(s, 'ruche', 5, 2);
    const bio = s.stock.biomasse;
    tic(s);
    const c = [...s.creatures.values()][0];
    expect(c.type).toBe('libellule');
    expect(c.home).toBe(o.id);
    expect(bio - s.stock.biomasse).toBeCloseTo(CREATURES.libellule.cost!.biomasse as number, 6);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'guepe', posture: 'garde' }).ok).toBe(true);
    o.cooldown = 0;
    tic(s);
    expect([...s.creatures.values()].map((x) => x.type)).toEqual(['libellule', 'guepe']);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'leviathan' }).ok).toBe(false);
  });
  it('garde sa nichée : au plus 5 créatures par ruche', () => {
    const s = monde();
    s.stock.biomasse = 100000;
    const o = pose(s, 'ruche', 5, 2);
    for (let i = 0; i < 40; i++) { o.cooldown = 0; tic(s); }
    expect(s.creatures.size).toBe(ORGANS.ruche.brood);
  });
});

describe('cocon royal et méga-bibittes', () => {
  it("l'éclosion ne commence qu'à la fin de la pousse, puis dure longtemps", () => {
    const s = monde();
    s.stock.biomasse = 100000;
    expect(placeOrgan(s, 'cocon_royal', 5, 2).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(5, 2)) as number) as Organ;
    tic(s, ORGANS.cocon_royal.buildTicks + 2);
    expect(o.building).toBe(0);
    expect(s.creatures.size).toBe(0);
    expect(o.cooldown).toBeGreaterThan(100 * TPS);
    tic(s, (ORGANS.cocon_royal.spawnTicks as number) + 2);
    expect([...s.creatures.values()].map((c) => c.type)).toEqual(['leviathan']);
  });
  it("un seul vivant de chaque type, même avec deux cocons ; annonce à l'éclosion ; prix exact", () => {
    const s = monde();
    s.stock.biomasse = 100000;
    const a = pose(s, 'cocon_royal', 5, 2), b = pose(s, 'cocon_royal', 7, 2);
    applyCommand(s, { type: 'consigne', id: a.id, hatch: 'leviathan' });
    applyCommand(s, { type: 'consigne', id: b.id, hatch: 'leviathan' });
    a.cooldown = 0; b.cooldown = 0;
    const st0 = { ...s.stock };
    tic(s);
    expect(s.creatures.size).toBe(1);
    const cost = CREATURES.leviathan.cost!;
    for (const k of Object.keys(cost) as (keyof typeof cost)[]) expect(st0[k] - s.stock[k]).toBeCloseTo(cost[k] as number, 6);
    const ev = s.events.filter((e) => e.type === 'megaEclot');
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ type: 'megaEclot', creature: 'leviathan' });
    // le second cocon ne peut pas en faire un deuxième, même longtemps après
    b.cooldown = 0;
    tic(s, 5);
    expect(s.creatures.size).toBe(1);
    // mais il peut faire éclore l'autre méga
    applyCommand(s, { type: 'consigne', id: b.id, hatch: 'behemoth' });
    b.cooldown = 0;
    tic(s);
    expect([...s.creatures.values()].map((c) => c.type).sort()).toEqual(['behemoth', 'leviathan']);
    b.cooldown = 0;
    tic(s, 5);
    expect(s.creatures.size).toBe(2);
    // morte, elle peut renaître
    for (const c of [...s.creatures.values()]) if (c.type === 'leviathan') s.creatures.delete(c.id);
    a.cooldown = 0;
    tic(s);
    expect(s.creatures.size).toBe(2);
  });
  it("rien n'éclot sans la fortune demandée ni sans réserve de biomasse laissée au cerveau", () => {
    const s = monde();
    s.stock.biomasse = 5000;
    const o = pose(s, 'cocon_royal', 5, 2);
    o.cooldown = 0;
    s.stock.biomasse = 17000; // moins que le prix
    tic(s, 10);
    expect(s.creatures.size).toBe(0);
    s.stock.biomasse = (CREATURES.leviathan.cost!.biomasse as number) + MEGA_RESERVE - 1; // il ne resterait pas la réserve
    tic(s, 10);
    expect(s.creatures.size).toBe(0);
    expect(MEGA_RESERVE).toBeGreaterThan(BROOD_RESERVE);
    s.stock.biomasse += 1;
    tic(s);
    expect(s.creatures.size).toBe(1);
    expect(s.stock.biomasse).toBeCloseTo(MEGA_RESERVE, 6);
  });
  it('sauvegarde aller-retour : méga vivante, consigne, plafond et éclosion en cours', () => {
    const s = monde();
    s.stock.biomasse = 100000;
    const o = pose(s, 'cocon_royal', 5, 2);
    const r0 = pose(s, 'ruche', 8, 2);
    r0.cooldown = 1e9;
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'behemoth', posture: 'siege' });
    applyCommand(s, { type: 'consigne', id: r0.id, hatch: 'guepe', posture: 'escorte' });
    o.cooldown = 0; tic(s);
    expect([...s.creatures.values()].map((c) => c.type)).toEqual(['behemoth']);
    r0.cooldown = 0; tic(s);
    const txt = serialize(s);
    const r = deserialize(txt);
    expect([...r.creatures.values()].map((c) => [c.type, c.home])).toEqual([...s.creatures.values()].map((c) => [c.type, c.home]));
    expect(r.organs.get(o.id)).toMatchObject({ type: 'cocon_royal', hatch: 'behemoth', posture: 'siege' });
    expect(r.organs.get(r0.id)).toMatchObject({ type: 'ruche', hatch: 'guepe', posture: 'escorte' });
    expect(serialize(r)).toBe(txt);
    // le plafond tient après rechargement
    const o2 = r.organs.get(o.id) as Organ;
    o2.cooldown = 0;
    tickOrgans(r);
    expect([...r.creatures.values()].filter((c) => c.type === 'behemoth')).toHaveLength(1);
  });
  it('déterminisme : même partie, même état', () => {
    const jouer = (): string => {
      const s = monde();
      s.stock.biomasse = 100000;
      const o = pose(s, 'cocon_royal', 5, 2);
      const r = pose(s, 'ruche', 8, 2);
      applyCommand(s, { type: 'consigne', id: o.id, hatch: 'behemoth' });
      o.cooldown = 0;
      for (let i = 0; i < 400; i++) { if (i % 20 === 0) r.cooldown = 0; tic(s); }
      return serialize(s);
    };
    expect(jouer()).toBe(jouer());
  });
});
