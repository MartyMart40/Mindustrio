// riposte humaine contre les méga-bibittes : chasseur de colosses (harpon), baliste lourde des bastions, annonce, sauvegarde.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isBrainTile: () => false,
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) s.segments.delete(key);
  },
}));
vi.mock('../src/sim/organs', () => ({ damageOrgan: () => {}, sectorRadius: () => 0 }));
vi.mock('../src/sim/evolution', () => ({ damageBrain: (s: any, d: number) => { s.brain.hp -= d; } }));
vi.mock('../src/sim/world', async (importOriginal) => ({ ...(await importOriginal<object>()), nodeAt: () => null, terrainAt: () => 0 }));

import { BALISTE, BASE_MODS, CREATURES, HUMANS, RIPOSTE, WAVES } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { CreatureId, DoctrineId, GameState, HumanId, Outpost } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { deserialize, serialize } from '../src/sim/save';
import { previewWave, tickWaves } from '../src/sim/waves';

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


function bastion(s: GameState, x: number, y: number): Outpost {
  const o: Outpost = { id: s.nextId++, x, y, hp: 6000, maxHp: 6000, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 10 };
  s.outposts.set(o.id, o);
  return o;
}
function arbreAchevee(s: GameState): void {
  const id = s.nextId++;
  s.organs.set(id, { id, type: 'arbremonde', x: 40, y: 40, hp: 100, maxHp: 100 } as never);
  s.arbre = { id, fini: true, on: true, volee: 1e9, couv: [0, 0], acheves: 1, abattus: 0, spores: 0 };
}
const megas = (s: GameState, n: number): void => {
  const types: CreatureId[] = ['behemoth', 'leviathan', 'reine', 'portenuee'];
  for (let i = 0; i < n; i++) spawnCreature(s, types[i % 4], 5 + i, 3);
};
const total = (n0: number, n1: number, prepare: (s: GameState) => void): number => {
  let t = 0;
  for (let n = n0; n <= n1; n++) { const s = makeState(n); prepare(s); t += count(startWith(s, n, 'standard', n * 31), 'chasseur'); }
  return t;
};

describe('chasseur de colosses : contenu et combat', () => {
  it('lent, fragile, très fort contre les mégas seulement', () => {
    const d = HUMANS.chasseur;
    expect(d.vsMega).toBe(5);
    expect(d.vsLight).toBeLessThan(0.5);
    expect(d.speed).toBeLessThan(HUMANS.soldat.speed);
    expect(d.harpon?.slow).toBe(0.5);
    expect(d.harpon?.ticks).toBe(4 * 30);
    expect(d.flying).toBe(false);
  });

  it('x5 sur une méga, ralentie de moitié quatre secondes, puis libre', () => {
    const s = tapis(makeState());
    const m = creature(s, 'behemoth', 6, 0, 1e6);
    const h = pose(s, 'chasseur', 0, 0);
    h.retarget = 0;
    run(s, 2);
    expect(m.hp).toBe(1e6 - HUMANS.chasseur.damage * 5);
    expect(m.harpon).toBeGreaterThan(0);
    expect(s.fx.some((f) => f.kind === 'harpon')).toBe(true);
    // il cesse de tirer : le ralentissement tombe au bout de quatre secondes
    s.humans.delete(h.id);
    run(s, 4 * 30 + 2);
    expect(m.harpon).toBeUndefined();
  });

  it('la méga harponnée avance deux fois moins vite', () => {
    const vitesse = (harpon: boolean): number => {
      const s = tapis(makeState());
      const m = spawnCreature(s, 'behemoth', 0, 0);
      m.hp = m.maxHp = 1e6;
      const h = pose(s, 'soldat', 30, 0); // une cible loin : la méga marche vers elle
      h.cooldown = 1e9;
      if (harpon) m.harpon = 1e6;
      const x0 = m.x;
      run(s, 60);
      return Math.abs(m.x - x0);
    };
    const libre = vitesse(false), lente = vitesse(true);
    expect(libre).toBeGreaterThan(0);
    expect(lente / libre).toBeCloseTo(0.5, 1);
  });

  it('faible contre une créature ordinaire : pas de harpon, dégâts divisés', () => {
    const s = tapis(makeState());
    s.brain.x = 200; // loin : la créature est la seule cible
    const c = creature(s, 'rampant', 6, 0, 1000);
    pose(s, 'chasseur', 0, 0).retarget = 0;
    run(s, 2);
    expect(c.hp).toBe(1000 - HUMANS.chasseur.damage * (HUMANS.chasseur.vsLight as number));
    expect(c.harpon).toBeUndefined();
  });

  it('préfère une méga en vue à une créature plus proche', () => {
    const s = tapis(makeState());
    const proche = creature(s, 'rampant', 2, 0, 1e5);
    const m = creature(s, 'behemoth', 9, 0, 1e6);
    const h = pose(s, 'chasseur', 0, 0);
    h.retarget = 0;
    run(s, 2);
    expect(h.target).toEqual({ kind: 'creature', id: m.id });
    expect(proche.hp).toBe(1e5);
  });
});

describe('apparition selon les mégas du joueur', () => {
  it('sans méga, jamais de chasseur, à tous les assauts (même avec des volants et des fouisseuses)', () => {
    for (let n = 1; n <= 40; n++) {
      const s = makeState(n);
      spawnCreature(s, 'libellule', 5, 3); spawnCreature(s, 'fouisseuse', 6, 3);
      expect(count(startWith(s, n, 'standard', n * 977), 'chasseur'), 'assaut ' + n).toBe(0);
    }
  });

  it('avec des mégas, des chasseurs arrivent, et plus avec plus de mégas, sans dépasser le plafond', () => {
    const un = total(8, 30, (s) => megas(s, 1)), quatre = total(8, 30, (s) => megas(s, 4));
    expect(un).toBeGreaterThan(0);
    expect(quatre).toBeGreaterThan(un);
    for (let n = 6; n <= 40; n++) {
      const s = makeState(n);
      megas(s, 4); arbreAchevee(s);
      expect(count(startWith(s, n, 'standard', n * 7), 'chasseur')).toBeLessThanOrEqual(RIPOSTE.chasseur.cap);
    }
  });

  it('un Arbre-monde achevé en attire davantage, un chantier non', () => {
    const sans = total(8, 30, (s) => megas(s, 1));
    const avec = total(8, 30, (s) => { megas(s, 1); arbreAchevee(s); });
    const chantier = total(8, 30, (s) => { megas(s, 1); arbreAchevee(s); (s.arbre as { fini: boolean }).fini = false; });
    expect(avec).toBeGreaterThan(sans);
    expect(chantier).toBe(sans);
  });

  it('pas de chasseur avant sa vague', () => {
    const s = makeState();
    megas(s, 4);
    expect(count(startWith(s, HUMANS.chasseur.fromWave - 1, 'standard'), 'chasseur')).toBe(0);
  });

  it('déterministe : même état, même graine, même file', () => {
    const f = (): HumanId[] => { const s = makeState(3); megas(s, 2); return startWith(s, 15, 'standard', 4242); };
    expect(f()).toEqual(f());
  });

  it('l’aperçu de l’assaut annonce les chasseurs', () => {
    const s = makeState(); s.waves.number = 15; megas(s, 3);
    s.waves.drawnFor = 15; s.waves.doctrine = 'standard';
    let vu = 0;
    for (let g = 1; g <= 12; g++) { s.waves.mixSeed = g * 99; vu += previewWave(s).chasseur; }
    expect(vu).toBeGreaterThan(0);
  });
});

describe('baliste lourde des bastions', () => {
  it('sans méga, aucun bastion ne reçoit de baliste', () => {
    const s = tapis(makeState());
    const b = bastion(s, 0, 0);
    run(s, 400);
    expect(b.baliste).toBeUndefined();
    expect(s.events.some((e) => e.type === 'baliste')).toBe(false);
  });

  it('avec une méga, tous les bastions la forgent une seule fois, même si la méga meurt ensuite', () => {
    const s = tapis(makeState());
    const a = bastion(s, 0, 0), b = bastion(s, 80, 0);
    const m = creature(s, 'behemoth', 200, 0, 1e6);
    run(s, 200);
    expect(a.baliste).toBe(true);
    expect(b.baliste).toBe(true);
    expect(s.events.filter((e) => e.type === 'baliste')).toHaveLength(2);
    m.hp = 0;
    s.creatures.delete(m.id);
    run(s, 200);
    expect(a.baliste).toBe(true);
    expect(s.events.filter((e) => e.type === 'baliste')).toHaveLength(2);
  });

  it('tire lentement, très fort, de loin, sur la méga seulement', () => {
    const s = tapis(makeState());
    const b = bastion(s, 0, 0);
    b.baliste = true; b.baliCd = 1;
    const m = creature(s, 'behemoth', 18, 0, 1e6); // hors de portée du canon (9), dans celle de la baliste
    const petite = creature(s, 'rampant', 3, 0, 1e6);
    const pv = petite.hp;
    run(s, 3);
    expect(m.hp).toBeLessThan(1e6);
    expect(1e6 - m.hp).toBeGreaterThanOrEqual(BALISTE.damage);
    expect(petite.hp).toBe(pv);
    // cadence : un seul trait pendant le temps de recharge
    const apres = m.hp;
    run(s, BALISTE.cooldown - 20);
    expect(m.hp).toBe(apres);
    run(s, 40);
    expect(m.hp).toBeLessThan(apres);
  });

  it('hors de portée, elle ne tire pas', () => {
    const s = tapis(makeState());
    const b = bastion(s, 0, 0);
    b.baliste = true; b.baliCd = 1;
    const m = creature(s, 'behemoth', BALISTE.range + 6, 0, 1e6);
    run(s, 30);
    expect(m.hp).toBe(1e6);
  });
});

describe('sauvegarde de la riposte aux mégas', () => {
  it('harpon, baliste et chasseur traversent une sauvegarde', () => {
    const s = makeState();
    s.waves.number = 12;
    const m = spawnCreature(s, 'reine', 10, 0);
    m.harpon = 77;
    const b = bastion(s, 30, 0);
    b.baliste = true; b.baliCd = 123;
    spawnHuman(s, 'chasseur', 6, 0);
    const t = deserialize(serialize(s));
    expect(t.creatures.get(m.id)?.harpon).toBe(77);
    expect(t.outposts.get(b.id)?.baliste).toBe(true);
    expect(t.outposts.get(b.id)?.baliCd).toBe(123);
    expect([...t.humans.values()].map((h) => h.type)).toEqual(['chasseur']);
    s.waves.drawnFor = 12; s.waves.mixSeed = 7; s.waves.doctrine = 'standard';
    t.waves.drawnFor = 12; t.waves.mixSeed = 7; t.waves.doctrine = 'standard';
    const { etaSeconds: _a, ...pt } = previewWave(t), { etaSeconds: _b, ...ps } = previewWave(s);
    expect(pt).toEqual(ps);
    expect(pt.chasseur).toBe(ps.chasseur);
  });

  it('toutes les méga-bibittes existantes sont bien marquées', () => {
    const ids = (Object.keys(CREATURES) as CreatureId[]).filter((c) => CREATURES[c].mega);
    expect(ids.sort()).toEqual(['behemoth', 'kraken', 'leviathan', 'nueemere', 'portenuee', 'reine', 'serpent', 'tempete']);
  });
});
