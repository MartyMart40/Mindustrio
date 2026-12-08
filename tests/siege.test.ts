// sim-07 : bombarde, garnison finie, forteresse en trois temps (combat seul, monde factice).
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

import { BASE_MODS, CONQUEST, ORGANS, ORGAN_ORDER } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { garrisonMax } from '../src/sim/scale';
import { emptyStock } from '../src/sim/stock';
import type { GameState, HumanId, Organ, OrganId, Outpost } from '../src/sim/types';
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
    evo: { stage: 3, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function addPost(s: GameState, kind: 'bastion' | 'forteresse', x: number, y: number, hp = 1e6): Outpost {
  const def = kind === 'bastion' ? CONQUEST.bastion : CONQUEST.fortress;
  const o: Outpost = {
    id: s.nextId++, x, y, hp, maxHp: hp, cooldown: 0, spawnTimer: def.garrisonTicks, level: 1, kind,
    patrolTimer: 1e9, sorties: 0, reserve: garrisonMax(s, kind),
  };
  s.outposts.set(o.id, o);
  return o;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}
const W = CONQUEST.garrisonPool.weight;
const points = (types: HumanId[]): number => types.reduce((a, t) => a + (W[t] ?? 1), 0);

describe('bombarde', () => {
  it('fiche complète, posée sur le tapis au stade 3, en fin de ORGAN_ORDER, plus loin que bastion et forteresse', () => {
    const b = ORGANS.bombarde;
    expect(ORGAN_ORDER[ORGAN_ORDER.length - 1]).toBe('bombarde');
    expect(b).toMatchObject({ stage: 3, place: 'tapis', range: 13, damage: 70, cooldown: 3 * TPS, siege: true });
    expect(b.cost).toEqual({ biomasse: 120, chitine: 80, or: 60 });
    expect(b.range as number).toBeGreaterThan(CONQUEST.bastion.range);
    expect(b.range as number).toBeGreaterThan(CONQUEST.fortress.range);
  });

  it("à 12 tuiles d'un bastion, elle l'entame de 70 par tir, munitions payées, sans jamais être touchée", () => {
    const s = makeState();
    const p = addPost(s, 'bastion', 12, 0, 6000);
    p.spawnTimer = 1e9;
    const b = addOrgan(s, 'bombarde', 0, 0);
    s.stock.methane = 100; s.stock.biomasse = 100;
    run(s, 3 * TPS * 4);
    // 4 tirs (au tic 1, puis toutes les 3 s)
    expect(p.hp).toBe(6000 - 4 * 70);
    expect(s.stock.methane).toBe(96);
    expect(s.stock.biomasse).toBe(92);
    expect(b.hp).toBe(ORGANS.bombarde.hp);
    expect(s.fx.some((f) => f.kind === 'acide' && f.ttl <= 14 && !f.humain)).toBe(true);
  });

  it('ne tire pas sur un soldat à 3 tuiles, ni sans méthane ; les mutations de portée et de dégâts comptent', () => {
    const s = makeState();
    const h = spawnHuman(s, 'soldat', 53.5, 0.5);
    h.hp = 1e9; h.cooldown = 1e9;
    addOrgan(s, 'bombarde', 50, 0);
    s.stock.methane = 100; s.stock.biomasse = 100;
    run(s, 90);
    expect(h.hp).toBe(1e9);
    expect(s.stock.methane).toBe(100);
    s.humans.clear();

    const s2 = makeState();
    const p = addPost(s2, 'bastion', 12, 0, 6000);
    p.spawnTimer = 1e9;
    addOrgan(s2, 'bombarde', 0, 0);
    s2.stock.biomasse = 100;
    run(s2, 200);
    expect(p.hp).toBe(6000);

    const s3 = makeState();
    const q = addPost(s3, 'bastion', 15, 0, 6000);
    q.spawnTimer = 1e9;
    addOrgan(s3, 'bombarde', 0, 0);
    s3.stock.methane = 100; s3.stock.biomasse = 100;
    run(s3, 10);
    expect(q.hp).toBe(6000); // hors de portée
    s3.evo.mods.organRange = 1.25; s3.evo.mods.organDamage = 2;
    run(s3, 40);
    expect(q.hp).toBe(6000 - 140);
  });
});

describe('garnison finie', () => {
  it("un bastion assiégé sort exactement sa réserve, puis plus rien ; 'garnisonVide' une seule fois", () => {
    const s = makeState();
    const p = addPost(s, 'bastion', 30, 0);
    p.cooldown = 1e9;
    const max = garrisonMax(s, 'bastion');
    expect(max).toBe(CONQUEST.garrisonPool.bastion);
    const out: HumanId[] = [];
    // une créature invulnérable au pied du bastion : il est assiégé en permanence
    const c = spawnCreature(s, 'broyeur', 30.5, 12.5);
    c.hp = 1e12; c.maxHp = 1e12; c.cooldown = 1e9; c.x = 30.5; c.y = 12.5;
    for (let k = 0; k < 20; k++) {
      p.spawnTimer = 1;
      run(s, 1);
      for (const h of s.humans.values()) out.push(h.type);
      s.humans.clear();
      c.x = 30.5; c.y = 12.5; c.target = 0;
    }
    expect(points(out)).toBe(max);
    expect(p.reserve).toBe(0);
    expect(s.events.filter((e) => e.type === 'garnisonVide')).toEqual([{ type: 'garnisonVide', x: 30, y: 0 }]);
  });

  it('laissée tranquille 200 s, la réserve regagne 10 ; assiégée, elle ne regagne rien', () => {
    const s = makeState();
    const p = addPost(s, 'bastion', 100, 0);
    p.cooldown = 1e9; p.reserve = 5; p.spawnTimer = 1e9;
    run(s, 200 * TPS);
    expect(p.reserve).toBe(15);
    // un segment relié à 10 tuiles : plus de regain
    s.segments.set(tkey(90, 0), { x: 90, y: 0, parent: -1, hp: 1e9, maxHp: 1e9, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
    p.cooldown = 1e9;
    run(s, 100 * TPS);
    expect(p.reserve).toBe(15);
  });

  it('la forteresse a une réserve plus grande, qui croît avec la planète ; les patrouilles et colonnes ne puisent pas dedans', () => {
    const s = makeState();
    expect(garrisonMax(s, 'forteresse')).toBe(CONQUEST.garrisonPool.fortress);
    s.planet = 3;
    expect(garrisonMax(s, 'forteresse')).toBe(CONQUEST.garrisonPool.fortress + 2 * CONQUEST.garrisonPool.fortressPerPlanet);
    expect(garrisonMax(s, 'bastion')).toBe(CONQUEST.garrisonPool.bastion + 2 * CONQUEST.garrisonPool.bastionPerPlanet);
    const t = makeState();
    t.reprisal = 1; t.waves.number = 20;
    const p = addPost(t, 'bastion', 200, 0);
    p.cooldown = 1e9; p.spawnTimer = 1e9; p.patrolTimer = 1;
    run(t, 1);
    expect(t.humans.size).toBe(CONQUEST.bastion.patrol + 1);
    expect(p.reserve).toBe(CONQUEST.garrisonPool.bastion);
  });
});

describe('forteresse en trois temps', () => {
  function open(): { s: GameState; f: Outpost; camp: Organ } {
    const s = makeState();
    const f = addPost(s, 'forteresse', 40, 0, 10000);
    f.spawnTimer = 1e9; f.cooldown = 1e9;
    const camp = addOrgan(s, 'couveuse', 10, 0);
    return { s, f, camp };
  }
  const phases = (s: GameState) => s.events.filter((e) => e.type === 'forteressePhase');

  it('phase 2 sous 66 % : un seul événement, contre-attaque (1 titan, 8 soldats) qui marche sur le camp', () => {
    const { s, f, camp } = open();
    run(s, 2);
    expect(phases(s)).toEqual([]);
    expect(f.phase ?? 1).toBe(1);
    f.hp = 6700;
    run(s, 2);
    expect(phases(s)).toEqual([]);
    f.hp = 6500;
    run(s, 1);
    expect(phases(s)).toEqual([{ type: 'forteressePhase', phase: 2, x: 40, y: 0 }]);
    expect(f.phase).toBe(2);
    const hs = [...s.humans.values()];
    expect(hs.filter((h) => h.type === 'titan').length).toBe(CONQUEST.fortressPhases.counter.titans);
    expect(hs.filter((h) => h.type === 'soldat').length).toBe(CONQUEST.fortressPhases.counter.soldiers);
    expect(hs.every((h) => h.hunt === camp.id)).toBe(true);
    // la réserve de garnison n'est pas entamée par la contre-attaque
    expect(f.reserve).toBe(CONQUEST.garrisonPool.fortress);
    // ils vont vers le camp, pas vers le cerveau (qui est plus loin dans la même direction : on vérifie la cible)
    run(s, 60);
    expect([...s.humans.values()].some((h) => h.target?.kind === 'organe' && h.target.id === camp.id)).toBe(true);
    run(s, 30);
    expect(phases(s).length).toBe(1);
  });

  it('dès la phase 2, deux tirs par salve ; en phase 3 plus de tir de zone', () => {
    const { s, f } = open();
    const d = CONQUEST.fortress.damage;
    const mk = (x: number, y: number) => { const c = spawnCreature(s, 'broyeur', x, y); c.hp = 1e6; c.maxHp = 1e6; c.cooldown = 1e9; return c; };
    const a = mk(35.5, 0.5), b = mk(35.5, 1.5), far = mk(31.5, 6.5);
    const salvo = (): number[] => {
      for (const c of [a, b, far]) { c.hp = 1e6; c.x = c === a ? 35.5 : c === b ? 35.5 : 31.5; c.y = c === a ? 0.5 : c === b ? 1.5 : 6.5; }
      f.cooldown = 0;
      run(s, 1);
      s.humans.clear();
      return [a, b, far].map((c) => Math.round(1e6 - c.hp));
    };
    // phase 1 : un tir, dégâts de zone (a et b touchés, far non)
    expect(salvo()).toEqual([d, d, 0]);
    // phase 2 : deux tirs de zone (sur a puis sur b) : a et b touchés deux fois
    f.hp = 5000;
    expect(salvo()).toEqual([2 * d, 2 * d, 0]);
    expect(f.phase).toBe(2);
    // phase 3 : deux tirs sans zone, chacun sur sa créature
    f.hp = 3000;
    expect(salvo()).toEqual([d, d, 0]);
    expect(f.phase).toBe(3);
  });

  it('phase 3 sous 33 % : un seul événement, le répit en cours divisé par 2 une seule fois', () => {
    const { s, f } = open();
    s.waves.timer = 1000;
    f.hp = 3000;
    run(s, 1);
    // les deux phases passent dans l'ordre si la vie chute d'un coup
    expect(phases(s).map((e) => (e as { phase: number }).phase)).toEqual([2, 3]);
    expect(s.waves.timer).toBe(500);
    run(s, 30);
    expect(s.waves.timer).toBe(500);
    expect(phases(s).length).toBe(2);
    // pendant un assaut : le répit suivant sera raccourci (voir waves.ts)
    const o = open();
    o.s.waves.phase = 'assaut';
    o.f.hp = 3000;
    run(o.s, 1);
    expect(o.s.waves.hurry).toBe(true);
  });

  it('sous bouclier, la forteresse ne change jamais de phase', () => {
    const { s, f } = open();
    f.shielded = true;
    f.hp = 100;
    run(s, 1);
    expect(phases(s)).toEqual([]);
    expect(f.phase).toBeUndefined();
  });
});
