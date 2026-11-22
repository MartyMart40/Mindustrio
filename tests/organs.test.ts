import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { ORGANS } from '../src/content/content';
import { canPlaceOrgan, damageOrgan, placeOrgan, tickOrgans } from '../src/sim/organs';
import { damageSegment, rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState } from '../src/sim/types';
import { NodeKind, Terrain, TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld, setNode, setTerrain } from './_fauxMonde';

function run(state: GameState, n: number): void {
  for (let i = 0; i < n; i++) { state.tick++; tickTentacles(state); tickOrgans(state); }
}
/** État au stade voulu, riche, avec un tentacule de (2,0) à (10,0). */
function base(stage = 3): GameState {
  const s = makeState(5000);
  s.stock.fer = 1000; s.stock.or = 1000;
  s.evo.stage = stage;
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) run(s, 1);
  return s;
}
const organ = (s: GameState) => [...s.organs.values()][0];

beforeEach(() => resetWorld());

describe('pose', () => {
  it('pose une épine sur le tapis et paie', () => {
    const s = base(1);
    const bio = s.stock.biomasse;
    expect(canPlaceOrgan(s, 'epine', 8, 2).ok).toBe(true);
    expect(s.stock.biomasse).toBe(bio);
    expect(placeOrgan(s, 'epine', 8, 2).ok).toBe(true);
    expect(s.stock.biomasse).toBe(bio - 25);
    const o = organ(s);
    expect(o).toMatchObject({ type: 'epine', x: 8, y: 2, hp: 120, maxHp: 120, cooldown: 0, connected: true });
    expect(o.building).toBe(ORGANS.epine.buildTicks);
    expect(s.organAt.get(tkey(8, 2))).toBe(o.id);
  });

  it('applique organHp aux points de vie', () => {
    const s = base(1);
    s.evo.mods.organHp = 1.5;
    placeOrgan(s, 'epine', 8, 2);
    expect(organ(s).maxHp).toBe(180);
  });

  it('refuse les emplacements invalides pour un organe de tapis', () => {
    const s = base(1);
    setTerrain(8, 1, Terrain.Eau);
    setNode(7, 1, NodeKind.Arbre, 10);
    const cases: [number, number][] = [
      [8, 0],   // sur un segment
      [20, 20], // hors du tapis
      [1, 1],   // cerveau
      [8, 1],   // eau
      [7, 1],   // nœud
    ];
    for (const [x, y] of cases) {
      const r = canPlaceOrgan(s, 'epine', x, y);
      expect(r.ok, `${x},${y}`).toBe(false);
      expect(r.reason).toBeTruthy();
      expect(placeOrgan(s, 'epine', x, y).ok).toBe(false);
    }
    expect(s.organs.size).toBe(0);
    expect(placeOrgan(s, 'epine', 8, 2).ok).toBe(true);
    expect(canPlaceOrgan(s, 'epine', 8, 2).ok).toBe(false); // déjà un organe
  });

  it('refuse si le stade ou le stock ne suffit pas', () => {
    const s = base(1);
    expect(canPlaceOrgan(s, 'paroi', 8, 2).ok).toBe(false);
    expect(canPlaceOrgan(s, 'couveuse', 8, 2).ok).toBe(false);
    s.evo.stage = 2;
    expect(canPlaceOrgan(s, 'paroi', 8, 2).ok).toBe(true);
    s.stock.fer = 5;
    const r = placeOrgan(s, 'paroi', 8, 2);
    expect(r.ok).toBe(false);
    expect(s.stock.fer).toBe(5);
    expect(s.organs.size).toBe(0);
  });

  it('le digesteur se greffe sur un segment relié, un seul par segment', () => {
    const s = base(2);
    expect(canPlaceOrgan(s, 'digesteur', 8, 2).ok).toBe(false); // pas un segment
    expect(placeOrgan(s, 'digesteur', 8, 0).ok).toBe(true);
    const o = organ(s);
    expect(s.segments.get(tkey(8, 0))!.organ).toBe(o.id);
    expect(canPlaceOrgan(s, 'digesteur', 8, 0).ok).toBe(false);
    // segment coupé : refus
    damageSegment(s, tkey(4, 0), 9999);
    run(s, 1);
    expect(canPlaceOrgan(s, 'digesteur', 6, 0).ok).toBe(false);
    expect(canPlaceOrgan(s, 'digesteur', 3, 0).ok).toBe(true);
  });
});

describe('vie des organes', () => {
  it('décompte la pousse', () => {
    const s = base(1);
    placeOrgan(s, 'epine', 8, 2);
    run(s, ORGANS.epine.buildTicks - 1);
    expect(organ(s).building).toBe(1);
    run(s, 5);
    expect(organ(s).building).toBe(0);
  });

  it('damageOrgan retire l\'organe à 0 hp', () => {
    const s = base(2);
    placeOrgan(s, 'digesteur', 8, 0);
    const o = organ(s);
    damageOrgan(s, o.id, 100);
    expect(s.organs.size).toBe(1);
    expect(o.hp).toBe(50);
    damageOrgan(s, o.id, 100);
    expect(s.organs.size).toBe(0);
    expect(s.organAt.size).toBe(0);
    expect(s.segments.get(tkey(8, 0))!.organ).toBe(0);
    damageOrgan(s, o.id, 100); // sans effet
  });

  it('une paroi détruite libère sa tuile', () => {
    const s = base(2);
    placeOrgan(s, 'paroi', 8, 2);
    damageOrgan(s, organ(s).id, 9999);
    expect(s.organAt.has(tkey(8, 2))).toBe(false);
    expect(canPlaceOrgan(s, 'paroi', 8, 2).ok).toBe(true);
  });

  it('un organe coupé du réseau est inactif et perd 4 hp par seconde', () => {
    const s = base(2);
    placeOrgan(s, 'epine', 8, 2);
    placeOrgan(s, 'digesteur', 9, 0);
    damageSegment(s, tkey(5, 0), 9999);
    run(s, 1);
    const epine = [...s.organs.values()].find((o) => o.type === 'epine')!;
    expect(epine.connected).toBe(false);
    const b = epine.building;
    const hp = epine.hp;
    run(s, TPS);
    expect(epine.building).toBe(b);
    expect(epine.hp).toBeCloseTo(hp - 4, 4);
    // le digesteur en ligne disparaît avec son segment (40 hp à 8/s = 5 s)
    run(s, TPS * 5);
    expect([...s.organs.values()].some((o) => o.type === 'digesteur')).toBe(false);
    run(s, TPS * 30);
    expect(s.organs.size).toBe(0);
    expect(s.organAt.size).toBe(0);
  });

  it('un organe isolé se reconnecte quand un tentacule revient', () => {
    const s = base(1);
    placeOrgan(s, 'epine', 8, 2);
    damageSegment(s, tkey(8, 0), 9999);
    run(s, 1);
    expect(organ(s).connected).toBe(false);
    expect(startGrowth(s, { x: 7, y: 0 }, { x: 8, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(organ(s).connected).toBe(true);
  });
});

describe('couveuse', () => {
  it('fait éclore jusqu\'au plafond en payant chaque éclosion', () => {
    const s = base(3);
    placeOrgan(s, 'couveuse', 8, 2);
    const def = ORGANS.couveuse;
    run(s, def.buildTicks);
    expect(s.creatures.size).toBe(0);
    const bio = s.stock.biomasse;
    run(s, 1);
    expect(s.creatures.size).toBe(1);
    const c = [...s.creatures.values()][0];
    expect(c).toMatchObject({ type: 'rampant', x: 8.5, y: 2.5 });
    expect(s.stock.biomasse).toBe(bio - 18);
    run(s, (def.spawnTicks as number) - 1);
    expect(s.creatures.size).toBe(1);
    run(s, 2);
    expect(s.creatures.size).toBe(2);
    run(s, (def.spawnTicks as number) * 6);
    expect(s.creatures.size).toBe(def.brood);
    expect(s.stock.biomasse).toBe(bio - 18 * 4);
    // une seconde couveuse double le plafond
    placeOrgan(s, 'couveuse', 6, 2);
    run(s, (def.spawnTicks as number) * 8);
    expect(s.creatures.size).toBe(8);
  });

  it('ne fait rien sans biomasse', () => {
    const s = base(3);
    placeOrgan(s, 'couveuse', 8, 2);
    s.stock.biomasse = 10;
    run(s, ORGANS.couveuse.buildTicks + 100);
    expect(s.creatures.size).toBe(0);
    expect(s.stock.biomasse).toBe(10);
    s.stock.biomasse = 20;
    run(s, 1);
    expect(s.creatures.size).toBe(1);
  });
});

describe('matrice et plafond par type', () => {
  const countOf = (s: GameState, type: string): number => [...s.creatures.values()].filter((c) => c.type === type).length;

  it('la matrice fait éclore des broyeurs en payant biomasse et chitine', () => {
    const s = base(3);
    s.stock.chitine = 200;
    expect(placeOrgan(s, 'matrice', 8, 2).ok).toBe(true);
    const def = ORGANS.matrice;
    expect(s.stock.chitine).toBe(200 - (def.cost.chitine as number));
    const chitine = s.stock.chitine;
    run(s, def.buildTicks + 1);
    expect(countOf(s, 'broyeur')).toBe(1);
    expect(s.stock.chitine).toBe(chitine - (def.spawnCost!.chitine as number));
    run(s, (def.spawnTicks as number) * 5);
    expect(countOf(s, 'broyeur')).toBe(def.brood);
    expect(s.creatures.size).toBe(def.brood);
  });

  it('refuse la matrice sans chitine', () => {
    const s = base(3);
    expect(placeOrgan(s, 'matrice', 8, 2).ok).toBe(false);
  });

  it('le plafond se compte par type : rampants et broyeurs ne se gênent pas', () => {
    const s = base(3);
    s.stock.chitine = 500;
    placeOrgan(s, 'matrice', 8, 2);
    placeOrgan(s, 'couveuse', 6, 2);
    run(s, (ORGANS.matrice.spawnTicks as number) * 6);
    expect(countOf(s, 'rampant')).toBe(ORGANS.couveuse.brood);
    expect(countOf(s, 'broyeur')).toBe(ORGANS.matrice.brood);
    // des broyeurs en trop ne bloquent pas les rampants, et inversement
    for (const c of [...s.creatures.values()]) if (c.type === 'rampant') s.creatures.delete(c.id);
    for (let i = 0; i < 5; i++) {
      const id = s.nextId++;
      s.creatures.set(id, { id, type: 'broyeur', x: 0, y: 0, hp: 1, maxHp: 1, cooldown: 0, target: 0 });
    }
    run(s, (ORGANS.couveuse.spawnTicks as number) * 6);
    expect(countOf(s, 'rampant')).toBe(ORGANS.couveuse.brood);
    expect(countOf(s, 'broyeur')).toBe((ORGANS.matrice.brood as number) + 5);
  });

  it('couvées nombreuses : le plafond suit mods.brood', () => {
    const s = base(3);
    s.evo.mods.brood = 1.5;
    placeOrgan(s, 'couveuse', 8, 2);
    run(s, (ORGANS.couveuse.spawnTicks as number) * 10);
    expect(s.creatures.size).toBe(6);
  });

  it('une matrice en construction ou coupée ne compte pas dans le plafond', () => {
    const s = base(3);
    s.stock.chitine = 500;
    placeOrgan(s, 'couveuse', 8, 2);
    placeOrgan(s, 'couveuse', 6, 2);
    [...s.organs.values()][1].building = 1e9;
    run(s, (ORGANS.couveuse.spawnTicks as number) * 10);
    expect(s.creatures.size).toBe(ORGANS.couveuse.brood);
  });
});
