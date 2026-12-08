// sim-03 : crochets de combat des voies et des gènes (ronces, cadence, dépouilles, spores, glu).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: (s: any, x: number, y: number) => Math.abs(x - s.brain.x) <= (s.brain.r ?? 1) && Math.abs(y - s.brain.y) <= (s.brain.r ?? 1),
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) { s.segments.delete(key); s.events.push({ type: 'coupe', x: seg.x, y: seg.y }); }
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

import { BASE_MODS, CORPSE_BIOMASS, CORPSE_REACH, HUMANS, ORGANS } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, Mods, Organ, OrganId, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';

function makeState(mods: Partial<Mods> = {}): GameState {
  return {
    version: 1, seed: 1, tick: 0, rng: 1, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1500, maxHp: 1500, digest: 0 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS, ...mods }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function addSegment(s: GameState, x: number, y: number, hp = 40): Segment {
  const seg: Segment = { x, y, parent: -1, hp, maxHp: hp, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}

describe('ronces (thorns)', () => {
  it('un soldat de 35 pv qui frappe un segment de près meurt après 9 coups, sans aucune défense', () => {
    const s = makeState({ thorns: 4 });
    addSegment(s, 50, 0, 1e9);
    const h = spawnHuman(s, 'soldat', 51.5, 0.5);
    expect(h.hp).toBe(35);
    let hits = 0;
    for (let i = 0; i < 2000 && s.humans.has(h.id); i++) {
      const before = h.cooldown;
      run(s, 1);
      if (s.humans.has(h.id) && h.cooldown === HUMANS.soldat.cooldown && before !== HUMANS.soldat.cooldown) hits++;
      else if (!s.humans.has(h.id)) hits++;
    }
    expect(s.humans.has(h.id)).toBe(false);
    expect(hits).toBe(9);
    expect(s.stats.humansKilled).toBe(1);
  });
  it('sans ronces, ou de loin (soldat à 4 tuiles), rien ne revient', () => {
    const s = makeState();
    addSegment(s, 50, 0, 1e9);
    const h = spawnHuman(s, 'soldat', 51.5, 0.5);
    run(s, 600);
    expect(h.hp).toBe(35);
    const t = makeState({ thorns: 4 });
    addSegment(t, 50, 0, 1e9);
    const far = spawnHuman(t, 'soldat', 54.4, 0.5);
    run(t, 600);
    expect(far.hp).toBe(35);
  });
});

describe('cadence (fireRate)', () => {
  it('avec fireRate 1.35, une épine tire 35 % de coups en plus en 600 tics', () => {
    const shots = (rate: number): number => {
      const s = makeState({ fireRate: rate });
      s.stock.biomasse = 1e6;
      addOrgan(s, 'epine', 30, 3);
      const h = spawnHuman(s, 'soldat', 33.5, 3.5); h.hp = 1e12; h.ttl = 1e9;
      h.cooldown = 1e9; // il ne riposte pas
      const hp0 = h.hp;
      // il ne bouge pas : on le remet en place à chaque tic
      for (let i = 0; i < 600; i++) { s.tick++; tickCombat(s); h.x = 33.5; h.y = 3.5; }
      return Math.round((hp0 - h.hp) / (ORGANS.epine.damage as number));
    };
    const base = shots(1), fast = shots(1.35);
    expect(base).toBe(Math.ceil(600 / ((ORGANS.epine.cooldown as number) + 1)));
    expect(fast / base).toBeGreaterThan(1.3);
    expect(fast / base).toBeLessThan(1.4);
  });
});

describe('dépouilles (corpse, corpseReach, leech)', () => {
  const kill = (mods: Partial<Mods>, x = 10): GameState => {
    const s = makeState(mods);
    s.tapis.add(tkey(10, 0));
    s.brain.hp = 1000;
    spawnHuman(s, 'soldat', x + 0.5, 0.5).hp = 0;
    run(s, 1);
    return s;
  };
  it('corpse 2.5 : un soldat tué sur le tapis rend 20 de biomasse au lieu de 8', () => {
    expect(kill({}).stock.biomasse).toBe(CORPSE_BIOMASS);
    expect(kill({ corpse: 2.5 }).stock.biomasse).toBe(20);
    expect(kill({ corpse: 0 }).stock.biomasse).toBe(0);
    expect(kill({ corpse: -0.5 }).stock.biomasse).toBe(0);
  });
  it('leech 3 : le cerveau regagne 3 points de vie par humain tué sur le tapis', () => {
    expect(kill({ leech: 3 }).brain.hp).toBe(1003);
    expect(kill({ leech: 3 }, 40).brain.hp).toBe(1000);
  });
  it('corpseReach 2 : la dépouille est ramassée deux fois plus loin', () => {
    expect(kill({}, 10 + CORPSE_REACH + 3).stock.biomasse).toBe(0);
    expect(kill({ corpseReach: 2 }, 10 + 2 * CORPSE_REACH).stock.biomasse).toBe(CORPSE_BIOMASS);
  });
});

describe('spores de mort (deathBurst)', () => {
  it('une créature qui meurt inflige 30 aux humains à pied à moins de 1.5 tuile, pas aux drones ni plus loin', () => {
    const s = makeState({ deathBurst: 30 });
    const c = spawnCreature(s, 'rampant', 20.5, 0.5);
    const near = spawnHuman(s, 'marcheur', 21.5, 0.5);
    const air = spawnHuman(s, 'drone', 20.5, 1.5);
    const far = spawnHuman(s, 'marcheur', 23.5, 0.5);
    for (const h of [near, air, far]) { h.cooldown = 1e9; h.retarget = 1e9; }
    const hp = near.hp;
    c.hp = 0;
    run(s, 1);
    expect(s.creatures.size).toBe(0);
    expect(hp - near.hp).toBeCloseTo(30, 6);
    expect(air.hp).toBe(air.maxHp);
    expect(far.hp).toBe(far.maxHp);
    const t = makeState();
    const c2 = spawnCreature(t, 'rampant', 20.5, 0.5);
    const n2 = spawnHuman(t, 'marcheur', 21.5, 0.5); n2.cooldown = 1e9; n2.retarget = 1e9;
    c2.hp = 0;
    run(t, 1);
    expect(n2.hp).toBe(n2.maxHp);
  });
});

describe('tapis gluant (slow)', () => {
  it('slow 0.2 : un soldat met 25 % de temps en plus pour traverser 10 tuiles de tapis', () => {
    const cross = (slow: number): number => {
      const s = makeState({ slow });
      for (let x = 20; x < 40; x++) for (let y = -2; y <= 2; y++) s.tapis.add(tkey(x, y));
      const h = spawnHuman(s, 'soldat', 35.5, 0.5); h.hp = 1e9;
      let n = 0;
      while (h.x > 25.5 && n < 10000) { run(s, 1); n++; }
      return n;
    };
    const a = cross(0), b = cross(0.2);
    expect(Math.abs(a - 10 / HUMANS.soldat.speed * TPS)).toBeLessThanOrEqual(2);
    expect(b / a).toBeCloseTo(1.25, 1);
  });
});
