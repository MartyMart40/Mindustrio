// sim-08 : règles de biome et météo côté tentacules et organes, sur le faux monde.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { METEO, ORGANS } from '../src/content/content';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, MeteoId } from '../src/sim/types';
import { NodeKind, TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld, setNode } from './_fauxMonde';

/** Planètes : 2 marais, 3 steppe, 4 massif, 5 jungle, 6 cendres. */
function on(planet: number, weather?: MeteoId): GameState {
  const s = makeState(100000);
  s.planet = planet;
  s.stock.fer = 100000; s.stock.or = 100000; s.stock.chitine = 100000;
  s.evo.stage = 2;
  if (weather) s.weather = { kind: weather, until: 1e9, next: 2e9 };
  rebuildDerived(s);
  return s;
}
/** Tics pour pousser une ligne droite du cerveau jusqu'à (x, 0). */
function growTime(s: GameState, x: number, owner?: number): number {
  expect(startGrowth(s, { x: 0, y: 0 }, { x, y: 0 }, owner).ok).toBe(true);
  let n = 0;
  while (s.growth.length > 0 && n < 100000) { s.tick++; tickTentacles(s); n++; }
  return n;
}

beforeEach(() => resetWorld());

describe('marais : sol spongieux', () => {
  it('les tentacules poussent 25 % moins vite (et la pluie de cendres divise encore par deux)', () => {
    const a = growTime(on(1), 30), b = growTime(on(2), 30);
    expect(b / a).toBeGreaterThan(1.25);
    expect(b / a).toBeLessThan(1.42);
    const c = growTime(on(6, 'cendres'), 30);
    expect(c / a).toBeGreaterThan(1.8);
    expect(c / a).toBeLessThan(2.2);
    // hors épisode, les cendres ne ralentissent rien
    const d = growTime(on(6), 30);
    expect(d).toBe(a);
  });

  it('les mycéliums rendent 50 % de plus en marais, 40 % de moins en cendres', () => {
    const yieldOn = (planet: number): number => {
      const s = on(planet);
      growTime(s, 10);
      expect(placeOrgan(s, 'mycelium', 5, 2).ok).toBe(true);
      const o = s.organs.get(s.organAt.get(tkey(5, 2)) as number)!;
      o.building = 0;
      s.tick = TPS * 100;
      tickOrgans(s);
      return s.brain.myc ?? 0;
    };
    const base = ORGANS.mycelium.yield ?? 0;
    expect(yieldOn(1)).toBeCloseTo(base, 9);
    expect(yieldOn(2)).toBeCloseTo(base * 1.5, 9);
    expect(yieldOn(6)).toBeCloseTo(base * 0.6, 9);
  });
});

describe('massif : roche vive', () => {
  it('1000 absorptions de fer livrent 30 % de minerai en plus, à 5 % près', () => {
    const run = (planet: number): number => {
      const s = on(planet);
      s.stock.minerai_fer = 0;
      s.evo.mods.absorbRate = 20; // pour aller vite
      setNode(12, 0, NodeKind.GisementFer, 1000);
      growTime(s, 12);
      for (let i = 0; i < 200000 && (s.segments.get(tkey(12, 0))?.rooted || [...s.segments.values()].some((g) => g.item !== null)); i++) {
        s.tick++; tickTentacles(s);
      }
      return s.stock.minerai_fer;
    };
    expect(run(1)).toBe(1000);
    const m = run(4);
    expect(m).toBeGreaterThan(1300 * 0.95);
    expect(m).toBeLessThan(1300 * 1.05);
  });
});

describe('jungle : forêt vorace', () => {
  it('une branche de nodule qui ne transporte rien est rongée en quelques minutes ; ailleurs, rien', () => {
    const s = on(5);
    growTime(s, 8, 999);
    const n0 = s.segments.size;
    expect([...s.segments.values()].every((g) => g.auto)).toBe(true);
    const hp0 = s.segments.get(tkey(4, 0))!.hp;
    for (let i = 0; i < 60 * TPS; i++) { s.tick++; tickTentacles(s); }
    expect(s.segments.get(tkey(4, 0))!.hp).toBeLessThan(hp0);
    for (let i = 0; i < 6 * 60 * TPS; i++) { s.tick++; tickTentacles(s); }
    expect(s.segments.size).toBeLessThan(n0);
    // la jungle n'est pas une attaque : aucune alarme pour les créatures
    expect(s.alarm).toBeUndefined();

    // même branche en prairie : intacte
    const p = on(1);
    growTime(p, 8, 999);
    for (let i = 0; i < 7 * 60 * TPS; i++) { p.tick++; tickTentacles(p); }
    expect(p.segments.size).toBe(n0);
  });

  it('ni un segment qui a transporté, ni une ligne du joueur ne sont rongés', () => {
    const s = on(5);
    growTime(s, 8, 999);
    for (const g of s.segments.values()) g.flowed = 1;
    const t = on(5);
    growTime(t, 8);
    const n = s.segments.size;
    for (let i = 0; i < 7 * 60 * TPS; i++) { s.tick++; tickTentacles(s); t.tick++; tickTentacles(t); }
    expect(s.segments.size).toBe(n);
    expect(t.segments.size).toBe(n);
    for (const g of s.segments.values()) expect(g.hp).toBe(g.maxHp);
  });
});

describe('cendres et steppe : météo sur les tentacules', () => {
  it('pendant la pluie de cendres, l\'absorption ralentit de moitié', () => {
    const count = (w?: MeteoId): number => {
      const s = on(6, w);
      s.stock.minerai_fer = 0;
      setNode(6, 0, NodeKind.GisementFer, 10000);
      growTime(s, 6);
      for (let i = 0; i < 60 * TPS; i++) { s.tick++; tickTentacles(s); }
      return s.stock.minerai_fer;
    };
    const a = count(), b = count('cendres');
    expect(METEO.cendres.effets.absorb).toBe(0.5);
    expect(b / a).toBeGreaterThan(0.4);
    expect(b / a).toBeLessThan(0.6);
  });
});
