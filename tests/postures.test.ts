// sim-06 : cracheuse, veilleur, postures (garde, escorte, assaut), repli, consigne.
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

import { BASE_MODS, CONQUEST, CREATURE_RULES, CREATURES, ORGANS, POSTURES, POSTURE_ORDER } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { canOrder, hatchOf, setOrders } from '../src/sim/orders';
import { emptyStock } from '../src/sim/stock';
import type { Creature, GameState, Organ, OrganId, Outpost, PostureId, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { meilleurParOp } from './_chrono';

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

describe('contenu sim-06', () => {
  it('deux créatures nouvelles, quatre postures, des textes sans tiret', () => {
    expect(CREATURES.cracheuse).toMatchObject({ hp: 55, damage: 11, cooldown: 24, range: 6, speed: 1.9, aggro: 60, hitsAir: true, ranged: true });
    expect(CREATURES.veilleur).toMatchObject({ hp: 110, damage: 14, cooldown: 18, range: 1.3, speed: 3.2, aggro: 80, hunter: true });
    expect(CREATURES.cracheuse.cost).toEqual({ biomasse: 26, methane: 2 });
    expect(CREATURES.veilleur.cost).toEqual({ biomasse: 30, chitine: 1 });
    expect(ORGANS.couveuse.spawns).toEqual(['rampant', 'cracheuse', 'veilleur']);
    expect(ORGANS.matrice.spawns).toEqual(['broyeur']);
    expect(POSTURE_ORDER).toEqual(['chasse', 'garde', 'escorte', 'siege']);
    for (const id of POSTURE_ORDER) expect(POSTURES[id].name + POSTURES[id].desc).not.toMatch(/[–—]/);
    for (const c of Object.values(CREATURES)) expect(c.name + (c.desc ?? '')).not.toMatch(/[–—]/);
  });
});

describe('cracheuse', () => {
  it('tue un drone sans aide en moins de 20 s', () => {
    const s = makeState();
    tapis(s, 20, 0, 8);
    const c = spawnCreature(s, 'cracheuse', 20.5, 0.5);
    const d = spawnHuman(s, 'drone', 27.5, 0.5);
    expect(d.hp).toBe(40);
    let t = 0;
    while (s.humans.has(d.id) && t < 20 * TPS) { run(s, 1); t++; }
    expect(s.humans.has(d.id)).toBe(false);
    expect(s.creatures.has(c.id)).toBe(true);
  });
  it('garde ses distances avec un soldat (distance moyenne entre 3.5 et 6.5 sur 300 tics)', () => {
    const s = makeState();
    tapis(s, 30, 0, 12);
    const c = spawnCreature(s, 'cracheuse', 30.5, 0.5);
    c.hp = c.maxHp = 1e6;
    const h = spawnHuman(s, 'soldat', 36.5, 0.5); h.hp = 1e6;
    let sum = 0;
    for (let i = 0; i < 300; i++) { run(s, 1); sum += dist(c, h.x, h.y); }
    expect(sum / 300).toBeGreaterThan(3.5);
    expect(sum / 300).toBeLessThan(6.5);
    expect(h.hp).toBeLessThan(1e6);
  });
});

describe('veilleur', () => {
  it('entre un soldat à 5 tuiles et un artilleur à 15 tuiles, il choisit le second', () => {
    const s = makeState();
    tapis(s, 30, 0, 20);
    const c = spawnCreature(s, 'veilleur', 30.5, 0.5);
    const sol = spawnHuman(s, 'soldat', 35.5, 0.5);
    const art = spawnHuman(s, 'artilleur', 30.5, 15.5);
    for (const h of [sol, art]) { h.hp = 1e6; h.cooldown = 1e9; h.retarget = 1e9; }
    run(s, 10);
    expect(c.target).toBe(art.id);
    // un rampant, lui, prend le plus proche
    const t = makeState();
    tapis(t, 30, 0, 20);
    const r = spawnCreature(t, 'rampant', 30.5, 0.5);
    const sol2 = spawnHuman(t, 'soldat', 35.5, 0.5);
    spawnHuman(t, 'artilleur', 30.5, 15.5);
    run(t, 10);
    expect(r.target).toBe(sol2.id);
  });
  it('ne part pas aux sièges', () => {
    const s = makeState();
    addSegment(s, 30, 0);
    const p: Outpost = { id: s.nextId++, x: 45, y: 0, hp: 1e6, maxHp: 1e6, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 0 };
    s.outposts.set(p.id, p);
    const cs: Creature[] = [];
    for (let i = 0; i < 8; i++) cs.push(spawnCreature(s, 'veilleur', 30.5 + (i % 3) * 0.3, 0.5 + i * 0.3));
    run(s, 20);
    for (const c of cs) expect(c.target).not.toBe(p.id);
  });
});

describe('postures', () => {
  it("'garde' : un humain à 30 tuiles ne l'attire pas, un humain à 10 tuiles est attaqué", () => {
    const s = makeState();
    tapis(s, 0, 0, 40);
    const home = addOrgan(s, 'couveuse', 0, 20, 'garde');
    const c = spawnCreature(s, 'rampant', 0.5, 20.5); c.home = home.id; c.hp = c.maxHp = 1e6;
    const far = spawnHuman(s, 'soldat', 30.5, 20.5); far.hp = 1e9; far.cooldown = 1e9; far.retarget = 1e9;
    let maxD = 0;
    for (let i = 0; i < 600; i++) { run(s, 1); far.x = 30.5; far.y = 20.5; maxD = Math.max(maxD, dist(c, 0.5, 20.5)); }
    expect(maxD).toBeLessThan(CREATURE_RULES.guardRadius);
    expect(c.target).toBe(0);
    const near = spawnHuman(s, 'soldat', 10.5, 20.5); near.hp = 1e9; near.cooldown = 1e9; near.retarget = 1e9;
    for (let i = 0; i < 300; i++) { run(s, 1); near.x = 10.5; near.y = 20.5; }
    expect(c.target).toBe(near.id);
    expect(near.hp).toBeLessThan(1e9);
  });

  it("'escorte' : un segment frappé à 40 tuiles attire la créature, l'alarme expirée elle revient", () => {
    const s = makeState();
    tapis(s, 0, 0, 6);
    const home = addOrgan(s, 'couveuse', 3, 3, 'escorte');
    const c = spawnCreature(s, 'veilleur', 3.5, 3.5); c.home = home.id;
    addSegment(s, 40, 0);
    s.alarm = { x: 40, y: 0, tick: s.tick };
    let t = 0;
    while (dist(c, 40.5, 0.5) >= 6 && t < 30 * TPS) { run(s, 1); t++; }
    expect(t).toBeLessThan(30 * TPS);
    // en 'chasse', rien ne l'aurait attirée
    const u = makeState();
    tapis(u, 0, 0, 6);
    const home2 = addOrgan(u, 'couveuse', 3, 3);
    const c2 = spawnCreature(u, 'veilleur', 3.5, 3.5); c2.home = home2.id;
    u.alarm = { x: 40, y: 0, tick: 0 };
    run(u, 30 * TPS);
    expect(dist(c2, 40.5, 0.5)).toBeGreaterThan(20);
    // alarme expirée : retour au ralliement près du cerveau
    run(s, CREATURE_RULES.alarmTicks + 20 * TPS);
    expect(dist(c, 12.5, 0.5)).toBeLessThan(8);
  });

  it("'siege' : elle ne se détourne pas pour un humain à 20 tuiles, mais en 'chasse' si", () => {
    const go = (posture: PostureId): Creature => {
      const s = makeState();
      tapis(s, 30, 0, 30);
      addSegment(s, 30, 0);
      const p: Outpost = { id: s.nextId++, x: 50, y: 0, hp: 1e6, maxHp: 1e6, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 0 };
      s.outposts.set(p.id, p);
      const home = addOrgan(s, 'couveuse', 30, 2, posture);
      const cs: Creature[] = [];
      for (let i = 0; i < CONQUEST.pack + 1; i++) {
        const c = spawnCreature(s, 'rampant', 30.5 + (i % 3) * 0.4, 0.5 + Math.floor(i / 3) * 0.4);
        c.home = home.id; c.hp = c.maxHp = 1e6;
        cs.push(c);
      }
      const h = spawnHuman(s, 'soldat', 30.5, 20.5); h.hp = 1e9; h.cooldown = 1e9; h.retarget = 1e9;
      run(s, 10);
      return cs[0];
    };
    const sg = go('siege');
    expect(sg.target).not.toBe(0);
    const ch = go('chasse');
    expect(ch.target).not.toBe(sg.target);
  });
});

describe('repli', () => {
  it('une créature à 25 % de vie rentre, remonte à 80 % et repart', () => {
    const s = makeState();
    tapis(s, 0, 0, 40);
    const home = addOrgan(s, 'couveuse', 0, 3);
    const c = spawnCreature(s, 'rampant', 20.5, 0.5); c.home = home.id;
    const h = spawnHuman(s, 'soldat', 22.5, 0.5); h.hp = 1e9; h.cooldown = 1e9;
    c.hp = c.maxHp * 0.25;
    run(s, 1);
    expect(c.retreat).toBe(true);
    let t = 0;
    while (c.retreat && t < 60 * TPS) { run(s, 1); t++; h.x = 22.5; h.y = 0.5; }
    expect(c.retreat).toBeUndefined();
    expect(c.hp).toBeGreaterThanOrEqual(c.maxHp * 0.8 - 1e-6);
    expect(dist(c, 0.5, 3.5)).toBeLessThanOrEqual(CREATURE_RULES.retreat.homeDist);
    run(s, 30);
    expect(c.target).toBe(h.id);
  });
  it('pas de repli en pleine charge de siège, ni sans foyer', () => {
    const s = makeState();
    addSegment(s, 30, 0);
    const p: Outpost = { id: s.nextId++, x: 40, y: 0, hp: 1e6, maxHp: 1e6, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 0 };
    s.outposts.set(p.id, p);
    const home = addOrgan(s, 'couveuse', 30, 2, 'siege');
    const c = spawnCreature(s, 'rampant', 35.5, 0.5); c.home = home.id;
    c.target = p.id;
    c.hp = c.maxHp * 0.2;
    const lone = spawnCreature(s, 'rampant', 35.5, 3.5);
    lone.hp = lone.maxHp * 0.2;
    run(s, 2);
    expect(c.retreat).toBeUndefined();
    expect(c.target).toBe(p.id);
    expect(lone.retreat).toBeUndefined();
  });
  it('pas de repli en attendant la meute près d\'une cible assiégée, ni en posture d\'assaut', () => {
    const s = makeState();
    addSegment(s, 30, 0);
    const p: Outpost = { id: s.nextId++, x: 40, y: 0, hp: 1e6, maxHp: 1e6, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 0 };
    s.outposts.set(p.id, p);
    const home = addOrgan(s, 'couveuse', 30, 2, 'chasse');
    const c = spawnCreature(s, 'rampant', 31.5, 0.5); c.home = home.id; // seule : elle n'a pas encore chargé
    c.hp = c.maxHp * 0.2;
    run(s, 2);
    expect(c.target).toBe(0);
    expect(c.retreat).toBeUndefined();
    // loin de tout siège, en assaut : pas de repli non plus
    const t = makeState();
    tapis(t, 0, 0, 40);
    const h2 = addOrgan(t, 'couveuse', 0, 3, 'siege');
    const d = spawnCreature(t, 'rampant', 20.5, 0.5); d.home = h2.id;
    d.hp = d.maxHp * 0.2;
    run(t, 2);
    expect(d.retreat).toBeUndefined();
  });
});

describe('chasse : laisse', () => {
  it("ne poursuit pas un humain à plus de 24 tuiles du tapis", () => {
    const s = makeState();
    tapis(s, 0, 0, 5);
    const c = spawnCreature(s, 'rampant', 3.5, 0.5);
    const far = spawnHuman(s, 'soldat', 40.5, 0.5); far.cooldown = 1e9; far.retarget = 1e9; far.hp = 1e9;
    run(s, 2);
    expect(c.target).toBe(0);
    const near = spawnHuman(s, 'soldat', 20.5, 0.5); near.cooldown = 1e9; near.retarget = 1e9; near.hp = 1e9;
    run(s, 11);
    expect(c.target).toBe(near.id);
  });
});

describe('consigne', () => {
  it('accepte et refuse correctement ; hatchOf suit la consigne', () => {
    const s = makeState();
    const cv = addOrgan(s, 'couveuse', 0, 3);
    const mx = addOrgan(s, 'matrice', 0, 5);
    const ep = addOrgan(s, 'epine', 0, 7);
    expect(hatchOf(cv)).toBe('rampant');
    expect(setOrders(s, cv.id, 'cracheuse', 'garde')).toEqual({ ok: true });
    expect(cv.hatch).toBe('cracheuse');
    expect(cv.posture).toBe('garde');
    expect(hatchOf(cv)).toBe('cracheuse');
    expect(setOrders(s, cv.id, 'rampant', 'chasse').ok).toBe(true);
    expect(cv.hatch).toBeUndefined();
    expect(cv.posture).toBeUndefined();
    expect(canOrder(s, mx.id, 'veilleur').ok).toBe(false);
    expect(canOrder(s, mx.id, undefined, 'siege').ok).toBe(true);
    expect(canOrder(s, ep.id, undefined, 'garde')).toEqual({ ok: false, reason: 'Seules les couveuses et les matrices reçoivent une consigne.' });
    expect(canOrder(s, 9999, undefined, 'garde').ok).toBe(false);
    expect(canOrder(s, cv.id).ok).toBe(false);
    expect(canOrder(s, cv.id, undefined, 'nimporte' as PostureId).ok).toBe(false);
  });
});

describe('performance', () => {
  it('500 humains et 300 créatures sur les 4 postures et les 5 types : un tic de combat sous 2 ms', () => {
    const s = makeState();
    tapis(s, 0, 0, 30);
    const homes = (['chasse', 'garde', 'escorte', 'siege'] as PostureId[]).map((p, i) => addOrgan(s, 'couveuse', -10 + i * 6, -12, p));
    const p: Outpost = { id: s.nextId++, x: 60, y: 0, hp: 1e9, maxHp: 1e9, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 0 };
    s.outposts.set(p.id, p);
    for (let i = 0; i < 40; i++) addSegment(s, i, 0);
    s.alarm = { x: 20, y: 0, tick: 0 };
    const types = ['rampant', 'broyeur', 'cracheuse', 'veilleur', 'rampant'] as const;
    for (let i = 0; i < 300; i++) {
      const c = spawnCreature(s, types[i % 5], -20 + (i % 30) * 1.3, -20 + Math.floor(i / 30) * 1.3);
      c.home = homes[i % 4].id; c.hp = c.maxHp = 1e9;
    }
    for (let i = 0; i < 500; i++) {
      const h = spawnHuman(s, i % 10 === 0 ? 'drone' : 'soldat', 40 + (i % 25) * 1.1, -30 + Math.floor(i / 25) * 1.1);
      h.hp = 1e9; h.ttl = 1e9;
    }
    run(s, 60);
    const per = meilleurParOp(() => run(s, 100), 100, 2);
    expect(per).toBeLessThan(2);
  });
});
