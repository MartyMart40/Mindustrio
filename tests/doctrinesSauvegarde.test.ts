import { describe, expect, it } from 'vitest';

import { BASE_MODS, DOCTRINES, DOCTRINE_ORDER, HUMANS, WAVES } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { emptyStock } from '../src/sim/stock';
import type { DoctrineId, GameState, HumanId, Outpost, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { tickWaves } from '../src/sim/waves';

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
    waves: { number: 1, phase: 'calme', timer: WAVES.firstDelay, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function addPost(s: GameState, x: number, y: number, kind: Outpost['kind'] = 'bastion'): Outpost {
  const id = s.nextId++;
  const o: Outpost = { id, x, y, hp: 900, maxHp: 900, cooldown: 0, spawnTimer: 99999, level: 1, kind };
  s.outposts.set(id, o);
  return o;
}
function addSegment(s: GameState, x: number, y: number): Segment {
  const seg: Segment = { x, y, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: true, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}
const step = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickWaves(s); } };
/** Fait finir l'assaut en cours tout de suite (file et humains vides). */
function endWave(s: GameState): void { s.waves.phase = 'assaut'; s.waves.queue = []; s.humans.clear(); s.waves.spawnTimer = 0; step(s); }
/** Force une doctrine pour l'assaut annoncé et le lance : renvoie la file. */
function startWith(s: GameState, n: number, doctrine: DoctrineId): HumanId[] {
  s.waves.number = n; s.waves.phase = 'calme'; s.waves.timer = 1;
  s.waves.doctrine = doctrine; s.waves.drawnFor = n; s.waves.mixSeed = 12345;
  step(s);
  return [...s.waves.queue];
}
const count = (q: HumanId[], t: HumanId): number => q.filter((x) => x === t).length;

describe('sauvegarde', () => {
  it('une sauvegarde sans doctrine, src2 ni incident se charge et joue', () => {
    const s = makeState(9); addPost(s, 60, 0); addPost(s, -60, 0);
    const raw = JSON.parse(serialize(s));
    delete raw.waves.doctrine; delete raw.waves.src2; delete raw.waves.dir2; delete raw.waves.incident; delete raw.waves.drawnFor; delete raw.waves.mixSeed;
    const t = deserialize(JSON.stringify(raw));
    expect(t.waves.doctrine).toBeUndefined();
    step(t, TPS);
    expect(t.waves.drawnFor).toBe(1);
    t.waves.timer = 1; step(t);
    expect(t.waves.phase).toBe('assaut');
    expect(t.waves.queue.length).toBeGreaterThan(0);
    for (let i = 0; i < 2000; i++) step(t);
  });

  it('une sauvegarde faite avec un incident programmé le retrouve', () => {
    const s = makeState(9); addPost(s, 60, 0); addSegment(s, 20, 0);
    s.waves.incident = { kind: 'largage', at: 777, x: 12, y: 34, done: true, appear: 900 };
    s.waves.doctrine = 'tenaille'; s.waves.src2 = 5; s.waves.dir2 = 1.5; s.waves.drawnFor = 1; s.waves.mixSeed = -42;
    const t = deserialize(serialize(s));
    expect(t.waves.incident).toEqual({ kind: 'largage', at: 777, x: 12, y: 34, done: true, appear: 900 });
    expect(t.waves).toMatchObject({ doctrine: 'tenaille', src2: 5, dir2: 1.5, drawnFor: 1, mixSeed: -42 });
    expect(serialize(deserialize(serialize(t)))).toBe(serialize(t));
  });

  it('les champs loot, dest et dropped survivent à la sauvegarde', () => {
    const s = makeState(9);
    const h = spawnHuman(s, 'soldat', 3, 3);
    h.loot = { fer: 5 }; h.dest = { x: 9, y: 8 };
    const o = addPost(s, 70, 0, 'avant-poste'); o.dropped = true;
    const t = deserialize(serialize(s));
    expect(t.humans.get(h.id)).toMatchObject({ loot: { fer: 5 }, dest: { x: 9, y: 8 } });
    expect(t.outposts.get(o.id)?.dropped).toBe(true);
  });
});

