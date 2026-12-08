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
  sectorRadius: (_s: unknown, t: string) => (t === 'nodule' ? 7 : 0),
}));
vi.mock('../src/sim/evolution', () => ({
  damageBrain: (s: any, dmg: number) => { s.brain.hp -= dmg; },
}));
vi.mock('../src/sim/world', () => ({}));

import { BASE_MODS, BOSS, HUMANS, ORGANS } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, Organ, OrganId, Segment } from '../src/sim/types';
import { tkey } from '../src/sim/types';

function makeState(seed = 1): GameState {
  return {
    version: 1, seed, tick: 0, rng: seed | 0, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1500, maxHp: 1500, digest: 0 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 10, phase: 'assaut', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number, over: Partial<Organ> = {}): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0, ...over };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function addSegment(s: GameState, x: number, y: number): Segment {
  const seg: Segment = { x, y, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}

describe('boss : contenu', () => {
  it('deux boss, marqués, sans coût de budget, avec des chiffres de méga-bibitte', () => {
    for (const id of ['mecha', 'croiseur'] as const) {
      expect(HUMANS[id].boss).toBe(true);
      expect(HUMANS[id].cost).toBe(0);
      expect(HUMANS[id].hp).toBeGreaterThanOrEqual(20000);
      expect(BOSS.reward[id].or).toBeGreaterThan(0);
    }
    expect(HUMANS.croiseur.flying).toBe(true);
    expect(HUMANS.mecha.flying).toBe(false);
    expect(HUMANS.mecha.hp).toBeGreaterThanOrEqual(25000);
  });
});

describe('Mécha-goliath', () => {
  it('annonce son arrivée et reste bien plus longtemps que les autres humains', () => {
    const s = makeState();
    const h = spawnHuman(s, 'mecha', 60.5, 0.5);
    expect(s.events.some((e) => e.type === 'bossArrive' && e.boss === 'mecha' && e.id === h.id)).toBe(true);
    expect(h.ttl).toBeGreaterThan(BOSS.stayTicks);
    expect(h.hp).toBe(HUMANS.mecha.hp);
  });
  it('son canon détruit un organe par tir, à longue portée, les défenses d\'abord', () => {
    const s = makeState();
    const mur = addOrgan(s, 'paroi', 50, 0, { hp: 1e9 });
    const epine = addOrgan(s, 'epine', 54, 3, { hp: 1e9 });
    const h = spawnHuman(s, 'mecha', 60.5, 0.5);
    h.cd2 = 0; h.retarget = 1e9; h.cooldown = 1e9; // immobile, il ne fait que tirer
    run(s, 1);
    // l'épine (défense) part avant la paroi plus proche d'un pas de l'autre
    expect(s.organs.has(epine.id)).toBe(false);
    expect(s.organs.has(mur.id)).toBe(true);
    expect(s.events.some((e) => e.type === 'bossCanon')).toBe(true);
    // le tir suivant n'arrive qu'après le rechargement
    run(s, BOSS.mecha.cannonEvery - 2);
    expect(s.organs.has(mur.id)).toBe(true);
    run(s, 4);
    expect(s.organs.has(mur.id)).toBe(false);
  });
  it('ne tire pas sur un organe hors de portée du canon', () => {
    const s = makeState();
    const loin = addOrgan(s, 'epine', 20, 0, { hp: 1e9 });
    const h = spawnHuman(s, 'mecha', 20 + BOSS.mecha.cannonRange + 3, 0.5);
    h.cd2 = 0; h.retarget = 1e9; h.cooldown = 1e9;
    run(s, 30);
    expect(s.organs.has(loin.id)).toBe(true);
    expect(s.events.some((e) => e.type === 'bossCanon')).toBe(false);
  });
  it('son lance-flammes brûle de près les tentacules et les créatures au sol', () => {
    const s = makeState();
    for (let x = 20; x <= 24; x++) addSegment(s, x, 0);
    const h = spawnHuman(s, 'mecha', 22.5, 2.5);
    h.cd2 = 1e9;
    const c = spawnCreature(s, 'rampant', 22.5, 4.5);
    const hp0 = c.hp;
    run(s, 40);
    expect(s.segments.size).toBeLessThan(5);
    expect(c.hp).toBeLessThan(hp0);
  });
  it('un pas fait trembler le sol : un événement bossPas tous les stepEvery tics de marche', () => {
    const s = makeState();
    const h = spawnHuman(s, 'mecha', 60.5, 0.5);
    h.cd2 = 1e9;
    run(s, BOSS.mecha.stepEvery * 3 + 2);
    const pas = s.events.filter((e) => e.type === 'bossPas').length;
    expect(pas).toBeGreaterThanOrEqual(2);
    expect(pas).toBeLessThanOrEqual(4);
  });
  it('il est lent : bien moins vite qu\'un titan, et pas atteint par les tirs sans ligne de mire (vie énorme)', () => {
    expect(HUMANS.mecha.speed).toBeLessThan(HUMANS.titan.speed);
  });
});

describe('Croiseur aérien', () => {
  it('vole vers le cerveau, s\'y fige et reste en l\'air', () => {
    const s = makeState();
    const h = spawnHuman(s, 'croiseur', 40.5, 0.5);
    const d0 = Math.abs(h.x - 0.5);
    run(s, 200);
    expect(Math.abs(h.x - 0.5)).toBeLessThan(d0);
    h.x = BOSS.croiseur.holdDist + 2.5; h.y = 0.5;
    run(s, 300);
    expect(h.x).toBeGreaterThan(BOSS.croiseur.holdDist - 0.5);
    expect(h.x).toBeLessThan(BOSS.croiseur.holdDist + 3);
  });
  it('largue des soldats en route, au plus dropMax fois', () => {
    const s = makeState();
    const h = spawnHuman(s, 'croiseur', 400.5, 0.5);
    h.cd2 = 0; h.cd3 = 1e9;
    run(s, 2);
    expect(s.humans.size).toBe(1 + BOSS.croiseur.dropN);
    expect([...s.humans.values()].filter((u) => u.type === 'soldat').length).toBe(BOSS.croiseur.dropN);
    expect(s.events.some((e) => e.type === 'debarquement')).toBe(true);
    for (let k = 0; k < 20; k++) { h.cd2 = 0; run(s, 2); for (const u of [...s.humans.values()]) if (u.type !== 'croiseur') s.humans.delete(u.id); }
    expect(h.drops).toBe(BOSS.croiseur.dropMax);
  });
  it('bombarde une ligne vers le cerveau : organes et tentacules touchés le long de la passe', () => {
    const s = makeState();
    const sur = addOrgan(s, 'paroi', 14, 0, { hp: 60 });
    const loin = addOrgan(s, 'paroi', 14, 12, { hp: 60 });
    for (let x = 10; x <= 18; x++) addSegment(s, x, 0);
    const h = spawnHuman(s, 'croiseur', 20.5, 0.5);
    h.cd3 = 0; h.cd2 = 1e9;
    h.y = 0.5;
    run(s, BOSS.croiseur.bombs * BOSS.croiseur.bombTics + 4);
    expect(s.events.filter((e) => e.type === 'bossBombe').length).toBe(BOSS.croiseur.bombs);
    expect(s.organs.has(loin.id)).toBe(true);
    expect(s.organs.has(sur.id)).toBe(false);
    expect(s.segments.size).toBeLessThan(9);
  });
  it('un organe antiaérien l\'atteint, pas une épine', () => {
    const stock = (type: OrganId): number => {
      const s = makeState();
      s.stock.biomasse = 1000;
      addOrgan(s, type, 40, 0, { hp: 1e9 });
      const h = spawnHuman(s, 'croiseur', 43.5, 0.5);
      h.cd2 = 1e9; h.cd3 = 1e9;
      run(s, 30);
      return h.hp;
    };
    expect(stock('epine')).toBe(HUMANS.croiseur.hp);
    expect(stock('aiguillon')).toBeLessThan(HUMANS.croiseur.hp);
  });
});

describe('chute d\'un boss', () => {
  it('verse la récompense, note la chute et annonce l\'événement', () => {
    for (const id of ['mecha', 'croiseur'] as const) {
      const s = makeState();
      const h = spawnHuman(s, id, 60.5, 0.5);
      h.hp = 0;
      const avant = { ...s.stock };
      run(s, 1);
      expect(s.humans.size).toBe(0);
      for (const k of Object.keys(BOSS.reward[id]) as (keyof typeof BOSS.reward.mecha)[]) expect(s.stock[k] - avant[k]).toBe(BOSS.reward[id][k]);
      expect(s.bossSlain).toEqual([id]);
      const ev = s.events.find((e) => e.type === 'bossTombe');
      expect(ev && ev.type === 'bossTombe' && ev.boss).toBe(id);
    }
  });
  it('un humain ordinaire ne verse rien et ne compte pas', () => {
    const s = makeState();
    const h = spawnHuman(s, 'titan', 60.5, 0.5);
    h.hp = 0;
    run(s, 1);
    expect(s.bossSlain).toBeUndefined();
    expect(s.stock.or).toBe(0);
  });
});

describe('boss : déterminisme', () => {
  it('deux parties identiques donnent le même état', () => {
    const play = (): string => {
      const s = makeState(3);
      for (let i = 0; i < 6; i++) addOrgan(s, i % 2 ? 'epine' : 'paroi', 30 + i, i % 3);
      for (let x = 20; x < 30; x++) addSegment(s, x, 0);
      spawnHuman(s, 'mecha', 55.5, 0.5);
      spawnHuman(s, 'croiseur', 70.5, 4.5);
      for (let i = 0; i < 1500; i++) { s.tick++; tickCombat(s); }
      return JSON.stringify([[...s.humans], [...s.organs], [...s.segments], s.rng, s.nextId, s.events, s.fx]);
    };
    expect(play()).toBe(play());
  });
});
