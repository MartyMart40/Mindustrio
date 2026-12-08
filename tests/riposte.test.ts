// riposte humaine : lance-filets contre les volants, renifleur contre les fouisseuses, apparition selon ce que joue le joueur.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: () => false,
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) s.segments.delete(key);
  },
}));
vi.mock('../src/sim/organs', () => ({ damageOrgan: () => {}, sectorRadius: () => 0 }));
vi.mock('../src/sim/evolution', () => ({ damageBrain: (s: any, d: number) => { s.brain.hp -= d; } }));
vi.mock('../src/sim/world', async (importOriginal) => ({ ...(await importOriginal<object>()), nodeAt: () => null, terrainAt: () => 0 }));

import { BASE_MODS, HUMANS, RIPOSTE, WAVES, humanHitsAir } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { CreatureId, DoctrineId, GameState, HumanId } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { computeAlerte, previewWave, tickWaves } from '../src/sim/waves';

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
    evo: { stage: 4, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function tapis(s: GameState): GameState {
  for (let x = -12; x <= 30; x++) for (let y = -12; y <= 12; y++) s.tapis.add(tkey(x, y));
  return s;
}
function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } }
/** Humain posé, très résistant. */
function pose(s: GameState, type: HumanId, x: number, y: number, hp = 1e6) {
  const h = spawnHuman(s, type, x, y);
  h.hp = hp; h.maxHp = hp; h.ttl = 1e9;
  return h;
}
function creature(s: GameState, type: CreatureId, x: number, y: number, hp?: number) {
  const c = spawnCreature(s, type, x, y);
  if (hp !== undefined) { c.hp = hp; c.maxHp = hp; }
  c.cooldown = 1e9; // elle ne frappe pas : on mesure l'humain seul
  return c;
}
const step = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickWaves(s); } };
function startWith(s: GameState, n: number, doctrine: DoctrineId, seed = 12345): HumanId[] {
  s.waves.number = n; s.waves.phase = 'calme'; s.waves.timer = 1;
  s.waves.doctrine = doctrine; s.waves.drawnFor = n; s.waves.mixSeed = seed;
  step(s);
  return [...s.waves.queue];
}
const count = (q: HumanId[], t: HumanId): number => q.filter((x) => x === t).length;

describe('lance-filets : contenu et combat', () => {
  it('tire sur les volants, très fort contre eux, presque inoffensif contre le sol', () => {
    const d = HUMANS.lancefilets;
    expect(humanHitsAir(d)).toBe(true);
    expect(d.vsAir).toBeGreaterThanOrEqual(4);
    expect(d.damage).toBeLessThan(HUMANS.soldat.damage);
    expect(d.vsStructure).toBeLessThan(1);
    expect(d.fromWave).toBeGreaterThanOrEqual(4);
    expect(d.flying).toBe(false);
  });

  it('un tir au but inflige le bonus aux volants et prend la créature dans un filet', () => {
    const s = tapis(makeState());
    const l = creature(s, 'libellule', 10, 0, 1000);
    const h = pose(s, 'lancefilets', 6, 0);
    h.retarget = 1;
    run(s, 3);
    expect(l.hp).toBe(1000 - HUMANS.lancefilets.damage * (HUMANS.lancefilets.vsAir as number));
    expect(l.net).toBeGreaterThan(0);
    expect(s.events.some((e) => e.type === 'filet')).toBe(true);
    expect(s.fx.some((f) => f.kind === 'filet')).toBe(true);
  });

  it('la créature prise au filet ne bouge plus, puis repart quand le filet tombe', () => {
    const s = tapis(makeState());
    const l = creature(s, 'libellule', 10, 0, 1e6);
    l.cooldown = 0;
    l.net = 40;
    const x0 = l.x, y0 = l.y;
    pose(s, 'soldat', 14, 0);
    run(s, 30);
    expect(l.x).toBe(x0); expect(l.y).toBe(y0);
    run(s, 30);
    expect(l.net).toBeUndefined();
    expect(Math.hypot(l.x - x0, l.y - y0)).toBeGreaterThan(0.5);
  });

  it('les méga-bibittes volantes échappent au filet mais encaissent le bonus', () => {
    const s = tapis(makeState());
    const m = creature(s, 'leviathan', 10, 0, 1e6);
    const h = pose(s, 'lancefilets', 6, 0);
    h.retarget = 1;
    run(s, 3);
    expect(m.net).toBeUndefined();
    expect(m.hp).toBeLessThan(1e6);
  });

  it('il vise un volant avant une créature plus proche qui marche', () => {
    const s = tapis(makeState());
    const r = creature(s, 'rampant', 8, 0, 1e6);
    const l = creature(s, 'libellule', 12, 0, 1000);
    const h = pose(s, 'lancefilets', 6, 0);
    h.retarget = 1;
    run(s, 3);
    expect(h.target).toEqual({ kind: 'creature', id: l.id });
    expect(r.hp).toBe(1e6);
  });

  it('un tir contre une créature au sol ne reçoit ni bonus ni filet', () => {
    const s = tapis(makeState());
    const r = creature(s, 'rampant', 9, 0, 1000);
    const h = pose(s, 'lancefilets', 6, 0);
    h.retarget = 1;
    run(s, 3);
    expect(r.hp).toBe(1000 - HUMANS.lancefilets.damage);
    expect(r.net).toBeUndefined();
  });
});

describe('renifleur : révélation des fouisseuses', () => {
  it('une fouisseuse sous terre à portée du renifleur est révélée, donc touchable', () => {
    const s = tapis(makeState());
    const f = creature(s, 'fouisseuse', 10, 0, 1e5);
    f.burrow = true;
    const dog = pose(s, 'renifleur', 16, 0);
    dog.cooldown = 1e9;
    const sol = pose(s, 'soldat', 14, 0);
    sol.retarget = 1;
    f.target = sol.id; // elle creuse déjà vers lui
    run(s, 20);
    expect(f.burrow).toBe(true);
    expect(f.revealed).toBeGreaterThan(0);
    expect(f.hp).toBeLessThan(1e5);
  });

  it('sans renifleur, la même fouisseuse reste invisible et intacte', () => {
    const s = tapis(makeState());
    const f = creature(s, 'fouisseuse', 10, 0, 1e5);
    f.burrow = true;
    const sol = pose(s, 'soldat', 14, 0);
    sol.retarget = 1;
    f.target = sol.id;
    run(s, 20);
    expect(f.burrow).toBe(true);
    expect(f.revealed).toBeUndefined();
    expect(f.hp).toBe(1e5);
  });

  it('hors du rayon de flair, rien n’est révélé ; la révélation s’éteint quand le chien tombe', () => {
    const s = tapis(makeState());
    const f = creature(s, 'fouisseuse', 0, 0, 1e5);
    f.burrow = true;
    const dog = pose(s, 'renifleur', 25, 0);
    dog.cooldown = 1e9;
    run(s, 10);
    expect(f.revealed).toBeUndefined();
    dog.x = 3;
    run(s, 10);
    expect(f.revealed).toBeGreaterThan(0);
    s.humans.delete(dog.id);
    run(s, RIPOSTE.revealTicks + 2);
    expect(f.revealed).toBeUndefined();
  });
});

describe('apparition selon les armes du joueur', () => {
  it('sans volants ni fouisseuses, ni lance-filets ni renifleurs, à tous les assauts', () => {
    for (let n = 1; n <= 40; n++) {
      const s = makeState(n);
      const q = startWith(s, n, 'standard', n * 977);
      expect(count(q, 'lancefilets'), 'assaut ' + n).toBe(0);
      expect(count(q, 'renifleur'), 'assaut ' + n).toBe(0);
    }
  });

  it('avec des volants, des lance-filets arrivent, et plus avec plus de volants', () => {
    const total = (nb: number): number => {
      let t = 0;
      for (let n = 8; n <= 30; n++) {
        const s = makeState(n);
        for (let i = 0; i < nb; i++) spawnCreature(s, 'libellule', 5 + i, 3);
        t += count(startWith(s, n, 'standard', n * 31), 'lancefilets');
      }
      return t;
    };
    const peu = total(2), beaucoup = total(10);
    expect(peu).toBeGreaterThan(0);
    expect(beaucoup).toBeGreaterThan(peu);
  });

  it('pas de lance-filets avant sa vague, même avec des volants', () => {
    const s = makeState();
    for (let i = 0; i < 12; i++) spawnCreature(s, 'libellule', 5 + i, 3);
    expect(count(startWith(s, HUMANS.lancefilets.fromWave - 1, 'standard'), 'lancefilets')).toBe(0);
  });

  it('avec des fouisseuses, des renifleurs arrivent (et pas de lance-filets)', () => {
    let t = 0;
    for (let n = 6; n <= 30; n++) {
      const s = makeState(n);
      for (let i = 0; i < 4; i++) spawnCreature(s, 'fouisseuse', 5 + i, 3);
      const q = startWith(s, n, 'standard', n * 17);
      t += count(q, 'renifleur');
      expect(count(q, 'lancefilets')).toBe(0);
    }
    expect(t).toBeGreaterThan(0);
  });

  it('l’aperçu de l’assaut annonce la riposte comme la file réelle', () => {
    const s = makeState();
    for (let i = 0; i < 8; i++) spawnCreature(s, 'libellule', 5 + i, 3);
    s.waves.number = 40; s.waves.alerte = computeAlerte(s); s.waves.doctrine = 'standard'; s.waves.drawnFor = 40; s.waves.mixSeed = 99;
    const p = previewWave(s);
    s.waves.timer = 1; s.waves.phase = 'calme';
    step(s);
    expect(p.lancefilets).toBe(count(s.waves.queue, 'lancefilets'));
    expect(p.lancefilets).toBeGreaterThan(0);
  });

  it('déterministe : même état, même file', () => {
    const faire = (): HumanId[] => {
      const s = makeState(7);
      for (let i = 0; i < 6; i++) { spawnCreature(s, 'guepe', 5 + i, 3); spawnCreature(s, 'fouisseuse', 5 + i, 4); }
      return startWith(s, 18, 'aerien', 4242);
    };
    expect(faire()).toEqual(faire());
  });

  it('l’apparition d’un lance-filets ou d’un renifleur annonce la riposte', () => {
    const s = makeState();
    spawnHuman(s, 'lancefilets', 20, 0);
    spawnHuman(s, 'renifleur', 21, 0);
    spawnHuman(s, 'soldat', 22, 0);
    expect(s.events.filter((e) => e.type === 'riposte').map((e: any) => e.kind)).toEqual(['lancefilets', 'renifleur']);
  });
});
