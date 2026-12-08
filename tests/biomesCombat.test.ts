// sim-08 : règles de biome et météo côté combat (marais, crue, tempête de poussière, pluie de cendres).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: (s: any, x: number, y: number) => Math.abs(x - s.brain.x) <= (s.brain.r ?? 1) && Math.abs(y - s.brain.y) <= (s.brain.r ?? 1),
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) s.segments.delete(key);
  },
}));
vi.mock('../src/sim/organs', () => ({
  damageOrgan: (s: any, id: number, dmg: number) => {
    const o = s.organs.get(id);
    if (o && (o.hp -= dmg) <= 0) { s.organs.delete(id); s.organAt.delete((o.x + 32768) * 65536 + (o.y + 32768)); }
  },
  sectorRadius: () => 0,
}));
vi.mock('../src/sim/evolution', () => ({
  damageBrain: (s: any, dmg: number) => { s.brain.hp -= dmg; },
}));
vi.mock('../src/sim/world', () => ({}));

import { BASE_MODS, CORPSE_BIOMASS, HUMANS, ORGANS } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, MeteoId, Organ, OrganId } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';

function makeState(planet = 1, weather?: MeteoId): GameState {
  const s: GameState = {
    version: 1, seed: 1, tick: 0, rng: 1, nextId: 1,
    planet, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1500, maxHp: 1500, digest: 0 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
  if (weather) s.weather = { kind: weather, until: 1e9, next: 2e9 };
  return s;
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}
/** Tics pour qu'un soldat parcoure 10 tuiles vers le cerveau. */
function cross(s: GameState): number {
  const h = spawnHuman(s, 'soldat', 35.5, 0.5); h.hp = 1e9;
  let n = 0;
  while (h.x > 25.5 && n < 10000) { run(s, 1); n++; }
  return n;
}

describe('marais et crue : les humains à pied ralentissent', () => {
  it('un soldat met 25 % de temps en plus en marais, et encore 33 % de plus pendant la crue', () => {
    const a = cross(makeState(1)), b = cross(makeState(2)), c = cross(makeState(2, 'crue'));
    expect(Math.abs(a - 10 / HUMANS.soldat.speed * TPS)).toBeLessThanOrEqual(2);
    expect(b / a).toBeCloseTo(1.25, 1);
    expect(c / a).toBeCloseTo(1 / (0.8 * 0.75), 1);
  });
  it('un drone ne ralentit pas', () => {
    const t = (s: GameState): number => {
      const h = spawnHuman(s, 'drone', 35.5, 0.5); h.hp = 1e9;
      let n = 0;
      while (h.x > 25.5 && n < 10000) { run(s, 1); n++; }
      return n;
    };
    expect(t(makeState(2, 'crue'))).toBe(t(makeState(1)));
  });
});

describe('tempête de poussière (steppe)', () => {
  it('les drones restent immobiles pendant la tempête, et repartent après', () => {
    const s = makeState(3, 'poussiere');
    const h = spawnHuman(s, 'drone', 30.5, 0.5);
    const ttl = h.ttl;
    run(s, 200);
    expect(h.x).toBe(30.5);
    expect(h.ttl).toBe(ttl);
    s.weather!.until = s.tick;
    run(s, 50);
    expect(h.x).toBeLessThan(30.5);
  });
  it('les défenses voient moins loin : une épine ne tire plus à 4 tuiles', () => {
    const hit = (w?: MeteoId): number => {
      const s = makeState(3, w);
      s.stock.biomasse = 1e6;
      addOrgan(s, 'epine', 30, 3);
      const h = spawnHuman(s, 'soldat', 34.5, 3.5); h.hp = 1e9; h.cooldown = 1e9;
      for (let i = 0; i < 100; i++) { s.tick++; tickCombat(s); h.x = 34.5; h.y = 3.5; }
      return 1e9 - h.hp;
    };
    expect(hit()).toBeGreaterThan(0);
    expect(hit('poussiere')).toBe(0);
  });
});

describe('pluie de cendres', () => {
  it('les morts nourrissent double pendant la pluie', () => {
    const kill = (w?: MeteoId): number => {
      const s = makeState(6, w);
      s.tapis.add(tkey(10, 0));
      spawnHuman(s, 'soldat', 10.5, 0.5).hp = 0;
      run(s, 1);
      return s.stock.biomasse;
    };
    expect(kill()).toBe(CORPSE_BIOMASS);
    expect(kill('cendres')).toBe(2 * CORPSE_BIOMASS);
  });
});
