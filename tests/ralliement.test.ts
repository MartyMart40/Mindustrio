// Drapeau de ralliement : convergence, attaque dans le rayon, postures non affectées, repli prioritaire, déterminisme.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: (s: any, x: number, y: number) => Math.abs(x - s.brain.x) <= (s.brain.r ?? 1) && Math.abs(y - s.brain.y) <= (s.brain.r ?? 1),
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (!seg) return;
    if (seg.connected && (s.alarm === undefined || s.tick - s.alarm.tick >= 30)) s.alarm = { x: seg.x, y: seg.y, tick: s.tick };
    if ((seg.hp -= dmg) <= 0) { s.segments.delete(key); s.events.push({ type: 'coupe', x: seg.x, y: seg.y }); }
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

import { BASE_MODS, RALLIEMENT } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { centreRalliement, setRalliement } from '../src/sim/ralliement';
import { emptyStock } from '../src/sim/stock';
import type { Creature, GameState, Organ, OrganId, Outpost, PostureId, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';

function makeState(): GameState {
  return {
    version: 1, seed: 1, tick: 0, rng: 1, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1e9, maxHp: 1e9, digest: 0 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 3, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number, posture?: PostureId): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: 1e9, maxHp: 1e9, connected: true, cooldown: 0, building: 0 };
  if (posture) o.posture = posture;
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function addSegment(s: GameState, x: number, y: number, hp = 1e9): Segment {
  const seg: Segment = { x, y, parent: -1, hp, maxHp: hp, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}
/** Tapis carré autour de (x,y). */
function tapis(s: GameState, x: number, y: number, r: number): void {
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) s.tapis.add(tkey(x + dx, y + dy));
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}
const dist = (a: { x: number; y: number }, x: number, y: number): number => Math.hypot(a.x - x, a.y - y);


/** Humain immobile et increvable, hors du tapis (la laisse de la Chasse l'ignore sans drapeau). */
function cible(s: GameState, x: number, y: number, type: 'soldat' | 'drone' = 'soldat'): ReturnType<typeof spawnHuman> {
  const h = spawnHuman(s, type, x, y);
  h.hp = h.maxHp = 1e9; h.cooldown = 1e9; h.retarget = 1e9;
  return h;
}
const hold = (h: { x: number; y: number }, x: number, y: number): void => { h.x = x; h.y = y; };
function scene(posture: PostureId = 'chasse', type: 'rampant' | 'libellule' | 'behemoth' = 'rampant'): { s: GameState; c: Creature; home: Organ } {
  const s = makeState();
  tapis(s, 30, 0, 6);
  addSegment(s, 30, 0);
  const home = addOrgan(s, 'couveuse', 30, 2, posture);
  const c = spawnCreature(s, type, 30.5, 0.5);
  c.home = home.id; c.hp = c.maxHp = 1e9;
  return { s, c, home };
}

describe('commande ralliement', () => {
  it('pose un seul drapeau, le déplace, le lève', () => {
    const s = makeState();
    expect(s.ralliement).toBeUndefined();
    expect(setRalliement(s, { x: 5, y: 7 }).ok).toBe(true);
    expect(s.ralliement).toEqual({ x: 5, y: 7 });
    expect(centreRalliement(s)).toEqual({ x: 5.5, y: 7.5 });
    expect(setRalliement(s, { x: -3, y: 2 }).ok).toBe(true);
    expect(s.ralliement).toEqual({ x: -3, y: 2 });
    expect(setRalliement(s, null).ok).toBe(true);
    expect(s.ralliement).toBeUndefined();
    expect(setRalliement(s, null).ok).toBe(false);
    expect(setRalliement(s, { x: 1.5, y: 2 }).ok).toBe(false);
    expect(setRalliement(s, { x: NaN, y: 2 }).ok).toBe(false);
  });
});

describe('convergence', () => {
  it('sans drapeau elle reste du côté de l’assaut ; avec, elle rejoint le drapeau', () => {
    const a = scene();
    run(a.s, 20 * TPS);
    expect(dist(a.c, 80.5, 0.5)).toBeGreaterThan(40);
    const b = scene();
    setRalliement(b.s, { x: 80, y: 0 });
    run(b.s, 40 * TPS);
    expect(dist(b.c, 80.5, 0.5)).toBeLessThan(5);
  });
  it('une volante et une méga obéissent comme les autres', () => {
    for (const type of ['libellule', 'behemoth'] as const) {
      const { s, c } = scene('chasse', type);
      setRalliement(s, { x: 60, y: 0 });
      run(s, 60 * TPS);
      expect(dist(c, 60.5, 0.5)).toBeLessThan(6);
    }
  });
});

describe('attaque dans le rayon', () => {
  it('un humain hors du tapis dans le rayon est ciblé et blessé ; un humain hors du rayon non', () => {
    const { s, c } = scene();
    setRalliement(s, { x: 70, y: 0 });
    const dedans = cible(s, 70 + RALLIEMENT.radius - 1.5, 0.5);
    const dehors = cible(s, 70.5, 40.5);
    dedans.hp = dedans.maxHp = 1e9;
    for (let i = 0; i < 60 * TPS; i++) { run(s, 1); hold(dedans, 70 + RALLIEMENT.radius - 1.5, 0.5); hold(dehors, 70.5, 40.5); }
    expect(dedans.hp).toBeLessThan(1e9);
    expect(dehors.hp).toBe(1e9);
    expect(c.target).toBe(dedans.id);
  });
  it('un volant attaque un humain du rayon', () => {
    const { s, c } = scene('chasse', 'libellule');
    setRalliement(s, { x: 70, y: 0 });
    const h = cible(s, 72.5, 0.5, 'drone');
    for (let i = 0; i < 30 * TPS; i++) { run(s, 1); hold(h, 72.5, 0.5); }
    expect(c.target).toBe(h.id);
    expect(h.hp).toBeLessThan(1e9);
  });
  it('cible un avant-poste, un bastion et une forteresse du rayon, pas ceux au loin', () => {
    for (const kind of [undefined, 'bastion', 'forteresse'] as const) {
      const { s, c } = scene();
      setRalliement(s, { x: 150, y: 0 });
      const mk = (x: number): Outpost => {
        const p: Outpost = { id: s.nextId++, x, y: 0, hp: 1e9, maxHp: 1e9, cooldown: 1e9, spawnTimer: 1e9, level: 1, reserve: 0 };
        if (kind) p.kind = kind;
        s.outposts.set(p.id, p);
        return p;
      };
      const loin = mk(250), pres = mk(150 + RALLIEMENT.radius - 2);
      run(s, 120 * TPS);
      expect(c.target).toBe(pres.id);
      expect(c.target).not.toBe(loin.id);
      expect(dist(c, pres.x + 0.5, 0.5)).toBeLessThan(5);
    }
  });
  it('Assaut obéit aussi', () => {
    const { s, c } = scene('siege');
    setRalliement(s, { x: 70, y: 0 });
    const h = cible(s, 70.5, 0.5);
    for (let i = 0; i < 60 * TPS; i++) { run(s, 1); hold(h, 70.5, 0.5); }
    expect(c.target).toBe(h.id);
  });
});

describe('poursuite bornée', () => {
  it('une proie du réseau loin du drapeau et pas au contact ne détourne pas la créature ; au contact, oui', () => {
    const loin = scene();
    setRalliement(loin.s, { x: 70, y: 0 });
    loin.c.x = 70.5; loin.c.y = 0.5;
    const h = cible(loin.s, 33.5, 4.5);
    // le fantassin est sur le tapis : la Chasse normale le viserait
    for (let i = 0; i < 30 * TPS; i++) { run(loin.s, 1); hold(h, 33.5, 4.5); }
    expect(loin.c.target).toBe(0);
    expect(h.hp).toBe(1e9);
    expect(dist(loin.c, 70.5, 0.5)).toBeLessThan(5);
    const pres = scene();
    setRalliement(pres.s, { x: 70, y: 0 });
    pres.c.x = 45.5; pres.c.y = 0.5;
    const g = cible(pres.s, 33.5, 4.5);
    for (let i = 0; i < 30 * TPS; i++) { run(pres.s, 1); hold(g, 33.5, 4.5); }
    expect(pres.c.target).toBe(g.id);
    expect(g.hp).toBeLessThan(1e9);
  });
  it('un avant-poste loin du drapeau, hors de portée de contact, n’est pas cherché', () => {
    const { s, c } = scene();
    setRalliement(s, { x: 70, y: 0 });
    c.x = 70.5; c.y = 0.5;
    const p: Outpost = { id: s.nextId++, x: 70, y: 60, hp: 1e9, maxHp: 1e9, cooldown: 1e9, spawnTimer: 1e9, level: 1, reserve: 0 };
    s.outposts.set(p.id, p);
    run(s, 60 * TPS);
    expect(c.target).toBe(0);
    expect(dist(c, 70.5, 0.5)).toBeLessThan(5);
  });
  it('une structure compte dans le rayon dès que son bord y touche (bastion à rayon + 1)', () => {
    const { s, c } = scene();
    setRalliement(s, { x: 150, y: 0 });
    const p: Outpost = { id: s.nextId++, x: 150 + RALLIEMENT.radius + 1, y: 0, hp: 1e9, maxHp: 1e9, cooldown: 1e9, spawnTimer: 1e9, level: 1, reserve: 0, kind: 'bastion' };
    s.outposts.set(p.id, p);
    run(s, 120 * TPS);
    expect(c.target).toBe(p.id);
  });
  it('un chasseur (veilleur) ne suit pas le drapeau', () => {
    const { s, c } = scene('chasse', 'rampant');
    const v = spawnCreature(s, 'veilleur', 30.5, 1.5);
    v.home = c.home; v.hp = v.maxHp = 1e9;
    setRalliement(s, { x: 150, y: 0 });
    run(s, 80 * TPS);
    expect(dist(c, 150.5, 0.5)).toBeLessThan(10);
    expect(dist(v, 150.5, 0.5)).toBeGreaterThan(60);
  });
});

describe('postures non affectées', () => {
  it('Garde et Patrouille des lignes ignorent le drapeau', () => {
    for (const posture of ['garde', 'escorte'] as const) {
      const { s, c } = scene(posture);
      setRalliement(s, { x: 70, y: 0 });
      const h = cible(s, 70.5, 0.5);
      for (let i = 0; i < 40 * TPS; i++) { run(s, 1); hold(h, 70.5, 0.5); }
      expect(c.target).toBe(0);
      expect(dist(c, 30.5, 0.5)).toBeLessThan(20);
      expect(h.hp).toBe(1e9);
    }
  });
});

describe('repli prioritaire', () => {
  it('une créature blessée rentre au foyer au lieu de rejoindre le drapeau', () => {
    const { s, c, home } = scene();
    setRalliement(s, { x: 70, y: 0 });
    c.x = 45.5; c.y = 0.5;
    c.hp = c.maxHp * 0.1;
    run(s, 10 * TPS);
    expect(c.retreat).toBe(true);
    expect(c.target).toBe(0);
    expect(dist(c, home.x + 0.5, home.y + 0.5)).toBeLessThan(dist({ x: 45.5, y: 0.5 }, home.x + 0.5, home.y + 0.5));
    expect(c.x).toBeLessThan(45.5);
  });
});

describe('déterminisme', () => {
  it('deux parties identiques avec drapeau donnent les mêmes créatures et humains', () => {
    const play = (): string => {
      const { s, home } = scene();
      for (let i = 0; i < 5; i++) { const q = spawnCreature(s, 'rampant', 31 + i, 1 + i * 0.5); q.home = home.id; }
      setRalliement(s, { x: 60, y: 3 });
      cible(s, 63.5, 3.5, 'drone'); spawnHuman(s, 'soldat', 58.5, 5.5);
      run(s, 30 * TPS);
      return JSON.stringify([...s.creatures.values()].map((c) => [c.id, c.x, c.y, c.hp, c.target])) + JSON.stringify([...s.humans.values()].map((h) => [h.id, h.x, h.y, h.hp]));
    };
    expect(play()).toBe(play());
  });
});
