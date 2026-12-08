// bibittes : effet au combat de chaque évolution de la branche des créatures, et Reine-mère (ponte, plafond, déterminisme).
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

import { BASE_MODS, CREATURES, HUMANS } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, HumanId } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';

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
    waves: { number: 1, phase: 'calme', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 4, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function tapis(s: GameState): GameState {
  for (let x = -2; x <= 45; x++) for (let y = -6; y <= 6; y++) s.tapis.add(tkey(x, y));
  return s;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}
function calm(s: GameState, type: HumanId, x: number, y: number, hp = 1e6) {
  const h = spawnHuman(s, type, x, y);
  h.hp = hp; h.maxHp = hp; h.ttl = 1e9;
  return h;
}

describe('Crocs venimeux', () => {
  it('chaque coup de créature fait plus de dégâts : 8 % par niveau', () => {
    const coup = (venom: number): number => {
      const s = tapis(makeState());
      s.evo.mods.venom = venom;
      const h = calm(s, 'soldat', 40, 0);
      h.cooldown = 1e9;
      const c = spawnCreature(s, 'rampant', 39.5, 0);
      c.cooldown = 0;
      run(s, 12);
      return 1e6 - h.hp;
    };
    const base = coup(0);
    expect(base).toBeCloseTo(CREATURES.rampant.damage, 6);
    expect(coup(0.08)).toBeCloseTo(base * 1.08, 6);
    expect(coup(0.4)).toBeCloseTo(base * 1.4, 6);
  });
});

describe('Plaques chitineuses', () => {
  it('une créature écloe avec plus de vie : 10 % par niveau', () => {
    const s = makeState();
    const a = spawnCreature(s, 'broyeur', 0, 0);
    s.evo.mods.plates = 0.3;
    const b = spawnCreature(s, 'broyeur', 0, 0);
    expect(a.maxHp).toBe(CREATURES.broyeur.hp);
    expect(b.maxHp).toBe(Math.round(CREATURES.broyeur.hp * 1.3));
  });
  it("s'ajoute à la vie de Meute au lieu de la remplacer", () => {
    const s = makeState();
    s.evo.mods.creatureHp = 1.3; s.evo.mods.plates = 0.2;
    expect(spawnCreature(s, 'broyeur', 0, 0).maxHp).toBe(Math.round(CREATURES.broyeur.hp * 1.5));
  });
});

describe('Ailes puissantes', () => {
  it('les volants vont plus vite, pas les autres', () => {
    const distance = (type: 'libellule' | 'rampant', wings: number): number => {
      const s = tapis(makeState());
      s.evo.mods.wingSpeed = wings;
      const h = calm(s, 'soldat', 40, 0);
      h.cooldown = 1e9;
      const c = spawnCreature(s, type, 10, 0);
      run(s, TPS);
      return c.x - 10;
    };
    expect(distance('libellule', 0.4)).toBeCloseTo(distance('libellule', 0) * 1.4, 1);
    expect(distance('rampant', 0.4)).toBeCloseTo(distance('rampant', 0), 6);
  });
  it('les filets durent moins longtemps : 10 % par niveau, jamais moins de 20 % de la durée', () => {
    const duree = (netShort: number): number => {
      const s = tapis(makeState());
      s.evo.mods.netShort = netShort;
      const l = spawnCreature(s, 'libellule', 12, 0);
      l.hp = 1e6; l.maxHp = 1e6; l.cooldown = 1e9;
      const f = calm(s, 'lancefilets', 15, 0);
      f.retarget = 0;
      for (let i = 0; i < 60 && l.net === undefined; i++) run(s, 1);
      expect(l.net).toBeDefined();
      return l.net as number;
    };
    const net = HUMANS.lancefilets.net as number;
    expect(duree(0)).toBeGreaterThanOrEqual(net - 2);
    expect(duree(0.5)).toBeLessThanOrEqual(Math.round(net * 0.5));
    expect(duree(0.5)).toBeGreaterThanOrEqual(Math.round(net * 0.5) - 2);
    expect(duree(5)).toBeLessThanOrEqual(Math.round(net * 0.2));
  });
});

describe('Instinct de meute', () => {
  it('chaque autre créature qui vise la même cible, tout près, ajoute le bonus ; au plus six', () => {
    const coup = (autres: number, bonus: number): number => {
      const s = tapis(makeState());
      s.evo.mods.packBonus = bonus;
      const h = calm(s, 'soldat', 40, 0);
      h.cooldown = 1e9;
      const first = spawnCreature(s, 'rampant', 39.4, 0);
      first.cooldown = 0;
      for (let i = 0; i < autres; i++) {
        const o = spawnCreature(s, 'rampant', 39.2, (i - autres / 2) * 0.1);
        o.cooldown = 1e9; // elles n'attaquent pas : seule la première frappe, on mesure son coup
        o.target = h.id;
      }
      first.target = h.id;
      run(s, 1);
      return 1e6 - h.hp;
    };
    const base = coup(0, 0.1);
    expect(base).toBeCloseTo(CREATURES.rampant.damage, 6);
    expect(coup(3, 0.1)).toBeCloseTo(base * 1.3, 6);
    expect(coup(9, 0.1)).toBeCloseTo(base * 1.6, 6); // plafonné à six autres
    expect(coup(3, 0)).toBeCloseTo(base, 6);
  });
});

describe('Reine-mère', () => {
  const reineEtat = (seed = 1): GameState => {
    const s = tapis(makeState(seed));
    const h = calm(s, 'soldat', 44, 0);
    h.cooldown = 1e9;
    return s;
  };
  it('est une méga-bibitte plafonnée à une, lente, du même ordre de prix que le Léviathan', () => {
    const r = CREATURES.reine;
    expect(r.mega).toBe(true);
    expect(r.cap).toBe(1);
    expect(r.speed).toBeLessThan(CREATURES.leviathan.speed);
    const bio = r.cost?.biomasse as number, lev = CREATURES.leviathan.cost?.biomasse as number;
    expect(bio).toBeGreaterThan(lev * 0.8);
    expect(bio).toBeLessThan(lev * 1.2);
    expect(r.lays).toBeDefined();
  });
  it('pond un rampant à intervalle régulier, en marchant', () => {
    const s = reineEtat();
    const q = spawnCreature(s, 'reine', 8, 0);
    const every = CREATURES.reine.lays?.every as number;
    run(s, every - 2);
    expect([...s.creatures.values()].filter((c) => c.mother === q.id)).toHaveLength(0);
    run(s, 4);
    const e1 = [...s.creatures.values()].filter((c) => c.mother === q.id);
    expect(e1).toHaveLength(1);
    expect(e1[0].type).toBe('rampant');
    expect(Math.hypot(e1[0].x - q.x, e1[0].y - q.y)).toBeLessThan(3);
    expect(s.fx.some((f) => f.kind === 'oeuf')).toBe(true);
    run(s, every);
    expect([...s.creatures.values()].filter((c) => c.mother === q.id)).toHaveLength(2);
    expect(q.x).toBeGreaterThan(8); // elle avance vers l'humain
  });
  it('respecte son plafond de couvée, et reprend dès qu une place se libère', () => {
    const s = reineEtat();
    const q = spawnCreature(s, 'reine', 8, 0);
    const lays = CREATURES.reine.lays as NonNullable<typeof CREATURES.reine.lays>;
    const couvee = (): number => [...s.creatures.values()].filter((c) => c.mother === q.id).length;
    // les rampants pondus sont retirés du terrain de la vue : on les garde en vie, très loin de tout combat
    for (let i = 0; i < lays.cap + 6; i++) {
      run(s, lays.every);
      for (const c of s.creatures.values()) if (c.mother === q.id) { c.hp = 1e9; c.maxHp = 1e9; c.cooldown = 1e9; }
    }
    expect(couvee()).toBe(lays.cap);
    // un rampant meurt : la reine, déjà prête, en pond un autre aussitôt
    const mort = [...s.creatures.values()].find((c) => c.mother === q.id)!;
    s.creatures.delete(mort.id);
    run(s, 2);
    expect(couvee()).toBe(lays.cap);
    // les rampants pondus ne pondent pas
    expect([...s.creatures.values()].filter((c) => c.type === 'rampant' && c.lay !== undefined)).toHaveLength(0);
  });
  it('une seule reine suffit : sa ponte ne dépend pas du nombre de rampants des couveuses', () => {
    const s = reineEtat();
    const q = spawnCreature(s, 'reine', 8, 0);
    for (let i = 0; i < 30; i++) { const r = spawnCreature(s, 'rampant', 5, i * 0.1 - 1.5); r.home = 999; r.cooldown = 1e9; r.hp = 1e9; r.maxHp = 1e9; }
    run(s, (CREATURES.reine.lays?.every as number) + 2);
    expect([...s.creatures.values()].filter((c) => c.mother === q.id)).toHaveLength(1);
  });
  it('déterministe : même graine, même couvée, mêmes positions', () => {
    const jouer = (): string => {
      const s = reineEtat(7);
      spawnCreature(s, 'reine', 8, 0);
      run(s, 40 * TPS);
      return JSON.stringify([...s.creatures.values()].map((c) => [c.id, c.type, c.mother ?? 0, Math.round(c.x * 1000), Math.round(c.y * 1000), Math.round(c.hp)]));
    };
    const a = jouer();
    expect(a).toBe(jouer());
    expect(a).toContain('"rampant"');
  });
});
