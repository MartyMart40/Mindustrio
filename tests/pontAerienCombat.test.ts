// Pont aérien : seuls les humains qui touchent l'air (tireurs, volants) prennent la liane aérienne pour cible.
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

import { BASE_MODS, HUMANS, PONT, humanHitsAir } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, HumanId, Segment } from '../src/sim/types';
import { tkey } from '../src/sim/types';

function makeState(): GameState {
  return {
    version: 1, seed: 1, tick: 0, rng: 1, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: -400, y: 0, hp: 1500, maxHp: 1500, digest: 0 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function seg(s: GameState, x: number, y: number, aerien: boolean): Segment {
  const hp = aerien ? PONT.hp : 400;
  const g: Segment = { x, y, parent: -1, hp, maxHp: hp, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  if (aerien) g.aerien = true;
  s.segments.set(tkey(x, y), g);
  return g;
}
/** un humain posé près d'une tuile de liane (aérienne ou ordinaire) : la liane a-t-elle perdu des points de vie ? */
function touche(type: HumanId, aerien: boolean): boolean {
  const s = makeState();
  const g = seg(s, 20, 0, aerien);
  spawnHuman(s, type, 22.2, 0.5);
  for (let i = 0; i < 90; i++) { s.tick++; tickCombat(s); }
  const now = s.segments.get(tkey(20, 0));
  return now === undefined || now.hp < g.maxHp;
}

describe('qui peut couper la liane aérienne', () => {
  it('le soldat (arme à distance) la coupe, comme un tentacule ordinaire', () => {
    expect(humanHitsAir(HUMANS.soldat)).toBe(true);
    expect(touche('soldat', false)).toBe(true);
    expect(touche('soldat', true)).toBe(true);
  });
  it('le drone (volant) la coupe', () => {
    expect(touche('drone', true)).toBe(true);
  });
  it('l’incinérateur, au corps à corps, ne la voit pas, alors qu’il brûle un tentacule ordinaire', () => {
    expect(humanHitsAir(HUMANS.incinerateur)).toBe(false);
    expect(touche('incinerateur', false)).toBe(true);
    expect(touche('incinerateur', true)).toBe(false);
  });
});
