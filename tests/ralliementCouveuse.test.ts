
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
import { drapeauPropre, setDrapeauCouveuse, setRalliement } from '../src/sim/ralliement';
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


const posNear = (c: { x: number; y: number }, x: number, y: number, r: number): boolean => dist(c, x + 0.5, y + 0.5) < r;

describe('drapeau propre de la couveuse', () => {
  it('commande : pose, déplace, retire ; refus hors couveuse', () => {
    const { s, home } = scene();
    expect(drapeauPropre(home)).toBeUndefined();
    expect(setDrapeauCouveuse(s, home.id, { x: 5, y: 6 }).ok).toBe(true);
    expect(home.drapeau).toEqual({ x: 5, y: 6 });
    expect(setDrapeauCouveuse(s, home.id, { x: -2, y: 1 }).ok).toBe(true);
    expect(home.drapeau).toEqual({ x: -2, y: 1 });
    expect(setDrapeauCouveuse(s, home.id, { x: 1.5, y: 1 }).ok).toBe(false);
    expect(setDrapeauCouveuse(s, home.id, null).ok).toBe(true);
    expect(home.drapeau).toBeUndefined();
    expect(setDrapeauCouveuse(s, home.id, null).ok).toBe(false);
    const paroi = addOrgan(s, 'paroi', 3, 3);
    expect(setDrapeauCouveuse(s, paroi.id, { x: 1, y: 1 }).ok).toBe(false);
    expect(setDrapeauCouveuse(s, 9999, { x: 1, y: 1 }).ok).toBe(false);
  });
  it('le drapeau propre passe avant le général', () => {
    const { s, c, home } = scene();
    setRalliement(s, { x: 80, y: 0 });
    setDrapeauCouveuse(s, home.id, { x: 30, y: 40 });
    run(s, 60 * TPS);
    expect(posNear(c, 30, 40, 6)).toBe(true);
    expect(dist(c, 80.5, 0.5)).toBeGreaterThan(30);
  });
  it('seules les créatures de cette couveuse le suivent, les autres gardent le général', () => {
    const { s, c, home } = scene();
    const autre = addOrgan(s, 'couveuse', 32, 2);
    const c2 = spawnCreature(s, 'rampant', 30.5, 0.5);
    c2.home = autre.id; c2.hp = c2.maxHp = 1e9;
    setRalliement(s, { x: 80, y: 0 });
    setDrapeauCouveuse(s, home.id, { x: 30, y: 40 });
    run(s, 60 * TPS);
    expect(posNear(c, 30, 40, 6)).toBe(true);
    expect(dist(c2, 80.5, 0.5)).toBeLessThan(6);
  });
  it('compatibilité : sans drapeau propre, le général reste suivi comme avant', () => {
    const { s, c } = scene();
    setRalliement(s, { x: 80, y: 0 });
    run(s, 40 * TPS);
    expect(dist(c, 80.5, 0.5)).toBeLessThan(5);
  });
  it('un drapeau propre sans drapeau général suffit, et Garde l’ignore', () => {
    const a = scene();
    setDrapeauCouveuse(a.s, a.home.id, { x: 60, y: 0 });
    run(a.s, 40 * TPS);
    expect(posNear(a.c, 60, 0, 6)).toBe(true);
    const g = scene('garde');
    setDrapeauCouveuse(g.s, g.home.id, { x: 60, y: 0 });
    run(g.s, 40 * TPS);
    expect(dist(g.c, 60.5, 0.5)).toBeGreaterThan(20);
  });
  it('retirer le drapeau propre ramène la créature vers le général', () => {
    const { s, c, home } = scene();
    setRalliement(s, { x: 80, y: 0 });
    setDrapeauCouveuse(s, home.id, { x: 30, y: 40 });
    run(s, 40 * TPS);
    setDrapeauCouveuse(s, home.id, null);
    run(s, 80 * TPS);
    expect(dist(c, 80.5, 0.5)).toBeLessThan(6);
  });
  it('attaque dans le rayon du drapeau propre', () => {
    const { s, home } = scene();
    setDrapeauCouveuse(s, home.id, { x: 70, y: 0 });
    const h = cible(s, 72.5, 0.5);
    for (let i = 0; i < 60 * TPS; i++) { run(s, 1); hold(h, 72.5, 0.5); }
    expect(h.hp).toBeLessThan(1e9);
  });
  it('couveuse détruite : son drapeau disparaît, la créature orpheline suit le général', () => {
    const { s, c, home } = scene();
    setRalliement(s, { x: 80, y: 0 });
    setDrapeauCouveuse(s, home.id, { x: 30, y: 40 });
    run(s, 10 * TPS);
    s.organs.delete(home.id); s.organAt.delete(tkey(home.x, home.y));
    expect([...s.organs.values()].some((o) => o.drapeau !== undefined)).toBe(false);
    run(s, 80 * TPS);
    expect(dist(c, 80.5, 0.5)).toBeLessThan(6);
  });
  it('déterminisme : deux parties identiques donnent les mêmes positions', () => {
    const go = (): string => {
      const { s, c, home } = scene();
      setRalliement(s, { x: 80, y: 0 });
      setDrapeauCouveuse(s, home.id, { x: 40, y: 20 });
      cible(s, 42.5, 20.5);
      run(s, 30 * TPS);
      return JSON.stringify([c.x, c.y, c.target, s.rng, s.creatures.size]);
    };
    expect(go()).toBe(go());
  });
});
