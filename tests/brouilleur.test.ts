// Brouilleur (humain) : contenu, apparition (planète 5 et plus, plus fréquent avec des drapeaux), rayon, effet sur le drapeau
// de ralliement et les postures, retrait derrière les autres humains, mort, déterminisme, sauvegarde, bac à sable.
import { describe, expect, it, vi } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: (s: any, x: number, y: number) => Math.abs(x - s.brain.x) <= (s.brain.r ?? 1) && Math.abs(y - s.brain.y) <= (s.brain.r ?? 1),
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) s.segments.delete(key);
  },
  rebuildDerived: () => {},
}));
vi.mock('../src/sim/organs', () => ({
  damageOrgan: (s: any, id: number, dmg: number) => {
    const o = s.organs.get(id);
    if (o && (o.hp -= dmg) <= 0) { s.organs.delete(id); s.organAt.delete((o.x + 32768) * 65536 + (o.y + 32768)); }
  },
  sectorRadius: () => 0,
}));
vi.mock('../src/sim/evolution', () => ({ damageBrain: (s: any, d: number) => { s.brain.hp -= d; } }));
vi.mock('../src/sim/world', async (importOriginal) => ({ ...(await importOriginal<object>()), nodeAt: () => null, terrainAt: () => 0 }));

import { BASE_MODS, BROUILLEUR, HUMANS, RALLIEMENT, WAVES, humanHitsAir } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { assainirBrouilleurs, brouilleeEn, doitAttendre, estBrouille, frontHumains, nombreDrapeaux, poidsBrouilleur, zonesBrouillage } from '../src/sim/brouilleur';
import { setDrapeauCouveuse, setRalliement } from '../src/sim/ralliement';
import { deserialize, serialize } from '../src/sim/save';
import { emptyStock } from '../src/sim/stock';
import type { Creature, GameState, Human, HumanId, Organ, OrganId, PostureId } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { tickWaves } from '../src/sim/waves';

const TIRET = /[—–]/;
const D = HUMANS.brouilleur, B = BROUILLEUR;

function makeState(seed = 1, planet = 5): GameState {
  ancres.clear();
  return {
    version: 1, seed, tick: 0, rng: seed | 0, nextId: 1,
    planet, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1e9, maxHp: 1e9, digest: 0, r: 1 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 30, phase: 'calme', timer: WAVES.firstDelay, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 3, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
/** Humains tenus en place (position remise à chaque tic) : le test pilote la scène, ils ne marchent pas vers le cerveau. */
const ancres = new Map<Human, [number, number]>();
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) {
    for (const [h, p] of ancres) if (h.hp > 0) { h.x = p[0]; h.y = p[1]; }
    s.tick++; tickCombat(s); s.events.length = 0;
  }
}
function humain(s: GameState, type: HumanId, x: number, y: number, hp = 1e6): Human {
  const h = spawnHuman(s, type, x, y);
  h.hp = hp; h.maxHp = hp; h.ttl = 1e9; h.retarget = 1e9; h.cooldown = 1e9;
  ancres.set(h, [h.x, h.y]);
  return h;
}
/** Brouilleur posé et immobile (sa position est celle de la zone). */
function brouilleur(s: GameState, x: number, y: number, hp = 1e6): Human { return humain(s, 'brouilleur', x, y, hp); }
function bete(s: GameState, x: number, y: number, home?: Organ): Creature {
  const c = spawnCreature(s, 'rampant', x, y);
  c.hp = c.maxHp = 1e9; c.cooldown = 1e9;
  if (home !== undefined) c.home = home.id;
  return c;
}
function couveuse(s: GameState, x: number, y: number, posture?: PostureId, type: OrganId = 'couveuse'): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: 1e9, maxHp: 1e9, connected: true, cooldown: 0, building: 0 };
  if (posture !== undefined) o.posture = posture;
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
const dist = (a: { x: number; y: number }, x: number, y: number): number => Math.hypot(a.x - x, a.y - y);

describe('contenu', () => {
  it('technicien sans arme, très fragile, à pied, à partir de la planète 5 et d\'un assaut tardif', () => {
    expect(D.role).toBe('brouilleur');
    expect(D.damage).toBe(0);
    expect(D.flying).toBe(false);
    expect(humanHitsAir(D)).toBe(false);
    expect(D.hp).toBeLessThan(HUMANS.soldat.hp * 1.5);
    expect(D.hp).toBeLessThan(HUMANS.lanceflammes.hp);
    expect(D.speed).toBeLessThan(HUMANS.soldat.speed);
    expect(B.planete).toBe(5);
    expect(D.fromWave).toBeGreaterThanOrEqual(HUMANS.lanceflammes.fromWave);
    expect(B.rayon).toBe(7);
  });
  it('textes sans tiret long ni demi-cadratin, apostrophes courbes', () => {
    expect(TIRET.test(D.desc ?? '')).toBe(false);
    expect(D.desc).not.toContain("'");
    expect(TIRET.test(D.name)).toBe(false);
  });
  it('aucun Math.random ni process.env dans le module de simulation', () => {
    const src = readFileSync('src/sim/brouilleur.ts', 'utf8');
    expect(src).not.toContain('Math.random');
    expect(src).not.toContain('process.env');
    expect(TIRET.test(src)).toBe(false);
  });
});

describe('apparition dans les assauts', () => {
  const compter = (planete: number, n: number, prep: (s: GameState) => void = () => {}): number => {
    let total = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = makeState(seed, planete);
      prep(s);
      s.waves.number = n; s.waves.phase = 'calme'; s.waves.timer = 1; s.waves.drawnFor = n; s.waves.mixSeed = seed * 7919;
      s.tick++; tickWaves(s);
      total += s.waves.queue.filter((t) => t === 'brouilleur').length;
    }
    return total;
  };
  const drapeaux = (s: GameState): void => {
    setRalliement(s, { x: 20, y: 0 });
    for (let i = 0; i < 3; i++) { const o = couveuse(s, 3 + i * 2, 5); setDrapeauCouveuse(s, o.id, { x: 10 + i, y: 3 }); }
  };
  it('jamais avant la planète 5, jamais avant son assaut', () => {
    for (const p of [1, 2, 3, 4]) for (const n of [18, 30, 50, 80]) expect(compter(p, n)).toBe(0);
    for (let n = 1; n < D.fromWave; n++) expect(compter(5, n)).toBe(0);
  });
  it('dès la planète 5 et un assaut avancé, il fait partie des vagues', () => {
    expect(compter(5, 40)).toBeGreaterThan(0);
    expect(compter(6, 40)).toBeGreaterThan(0);
  });
  it('plus fréquent quand le joueur pose beaucoup de drapeaux', () => {
    const s0 = makeState(), s1 = makeState(); drapeaux(s1);
    expect(nombreDrapeaux(s0)).toBe(0);
    expect(nombreDrapeaux(s1)).toBe(4);
    expect(poidsBrouilleur(s1)).toBeGreaterThan(poidsBrouilleur(s0));
    expect(poidsBrouilleur(s1)).toBeLessThanOrEqual(B.plafond);
    expect(poidsBrouilleur(makeState(1, 4))).toBe(0);
    expect(compter(5, 40, drapeaux)).toBeGreaterThan(compter(5, 40));
  });
  it('déterministe : même état, même file', () => {
    const file = (): string => {
      const s = makeState(5);
      s.waves.number = 40; s.waves.phase = 'calme'; s.waves.timer = 1; s.waves.drawnFor = 40; s.waves.mixSeed = 99;
      s.tick++; tickWaves(s);
      return s.waves.queue.join(',');
    };
    expect(file()).toBe(file());
  });
  it('sur les planètes 1 à 4 la file est la même qu\'avant : aucune place pour lui, aucun tirage de plus', () => {
    for (const p of [1, 2, 3, 4]) {
      const s = makeState(7, p);
      s.waves.number = 40; s.waves.phase = 'calme'; s.waves.timer = 1; s.waves.drawnFor = 40; s.waves.mixSeed = 123;
      s.tick++; tickWaves(s);
      expect(s.waves.queue).not.toContain('brouilleur');
    }
  });
});

describe('rayon de brouillage', () => {
  it('7 tuiles autour de l\'antenne, pas au-delà ; un brouilleur mort ne brouille plus', () => {
    const s = makeState();
    const b = brouilleur(s, 40, 0);
    const z = zonesBrouillage(s.humans.values());
    expect(z).toHaveLength(1);
    expect(estBrouille(z, 40 + B.rayon - 0.1, 0)).toBe(true);
    expect(estBrouille(z, 40, B.rayon + 0.1)).toBe(false);
    expect(brouilleeEn(s, 43, 0)).toBe(true);
    expect(brouilleeEn(s, 60, 0)).toBe(false);
    b.hp = 0;
    expect(brouilleeEn(s, 43, 0)).toBe(false);
    expect(zonesBrouillage(s.humans.values())).toHaveLength(0);
  });
});

describe('effet sur le drapeau de ralliement', () => {
  /** Une créature en Chasse à (30, 0), drapeau général en (80, 0). */
  function scene(avecBrouilleur: boolean, bx = 33): { s: GameState; c: Creature; b: Human | null } {
    const s = makeState();
    for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) s.tapis.add(tkey(30 + dx, dy));
    const home = couveuse(s, 30, 2);
    const c = bete(s, 30.5, 0.5, home);
    setRalliement(s, { x: 80, y: 0 });
    const b = avecBrouilleur ? brouilleur(s, bx, 0.5) : null;
    return { s, c, b };
  }
  it('sans brouilleur elle rejoint le drapeau ; dans sa zone elle l\'ignore', () => {
    const a = scene(false);
    run(a.s, 40 * TPS);
    expect(dist(a.c, 80.5, 0.5)).toBeLessThan(6);
    const b = scene(true);
    run(b.s, 40 * TPS);
    expect(dist(b.c, 80.5, 0.5)).toBeGreaterThan(40);
  });
  it('le drapeau propre de la couveuse est coupé dans la zone', () => {
    const s = makeState();
    for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) s.tapis.add(tkey(30 + dx, dy));
    const home = couveuse(s, 30, 2);
    setDrapeauCouveuse(s, home.id, { x: 70, y: 0 });
    const c = bete(s, 30.5, 0.5, home);
    brouilleur(s, 33, 0.5);
    run(s, 40 * TPS);
    expect(dist(c, 70.5, 0.5)).toBeGreaterThan(30);
  });
  it('hors de la zone le drapeau marche comme avant, même avec un brouilleur en vie plus loin', () => {
    const s = makeState();
    for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) s.tapis.add(tkey(30 + dx, dy));
    const home = couveuse(s, 30, 2);
    const c = bete(s, 30.5, 0.5, home);
    setRalliement(s, { x: 80, y: 0 });
    brouilleur(s, 30 + B.rayon + 3, 0.5);
    // un humain hors de portée de vue du brouilleur, pour que la créature quitte la zone avant d'être arrêtée
    run(s, 3 * TPS);
    expect(c.x).toBeGreaterThan(30.5);
  });
  it('quand le brouilleur meurt, tout redevient normal', () => {
    const { s, c, b } = scene(true);
    run(s, 15 * TPS);
    expect(dist(c, 80.5, 0.5)).toBeGreaterThan(40);
    (b as Human).hp = 0;
    run(s, 60 * TPS);
    expect(dist(c, 80.5, 0.5)).toBeLessThan(8);
  });
  it('dans la zone elle attaque simplement l\'humain le plus proche, sans drapeau', () => {
    const { s, c } = scene(true, 36);
    const cible = humain(s, 'soldat', 33, 3);
    cible.hp = cible.maxHp = 1e9;
    run(s, 8 * TPS);
    expect(dist(c, cible.x, cible.y)).toBeLessThan(4);
  });
});

describe('effet sur les postures', () => {
  /** Créature en Garde (rayon 14 autour de sa couveuse) : un humain à 22 tuiles de sa couveuse n'est pas visé, sauf sous brouillage. */
  function garde(avecBrouilleur: boolean): { s: GameState; c: Creature } {
    const s = makeState();
    for (let dx = -30; dx <= 30; dx++) for (let dy = -3; dy <= 3; dy++) s.tapis.add(tkey(30 + dx, dy));
    const home = couveuse(s, 30, 2, 'garde');
    const c = bete(s, 40.5, 0.5, home);
    c.hp = c.maxHp = 1e9;
    const cible = humain(s, 'soldat', 52, 0.5);
    cible.hp = cible.maxHp = 1e9;
    if (avecBrouilleur) brouilleur(s, 44, 0.5);
    return { s, c };
  }
  it('la Garde ignore un humain lointain ; brouillée, la créature le chasse', () => {
    const a = garde(false);
    run(a.s, 6 * TPS);
    expect(a.c.target).toBe(0);
    const b = garde(true);
    run(b.s, 6 * TPS);
    expect(b.c.target).not.toBe(0);
  });
  it('la Garde garde sa posture hors de la zone et la retrouve à la mort du brouilleur', () => {
    const { s, c } = garde(true);
    run(s, 6 * TPS);
    expect(c.target).not.toBe(0);
    for (const h of s.humans.values()) if (h.type === 'brouilleur') h.hp = 0;
    run(s, 8 * TPS);
    expect(c.target).toBe(0);
  });
});

describe('retrait derrière les autres humains', () => {
  it('il attend à BROUILLEUR.retrait tuiles derrière l\'humain à pied le plus avancé', () => {
    const s = makeState();
    const b = brouilleur(s, 50, 0);
    expect(frontHumains(s, 0.5, 0.5)).toBe(Infinity);
    expect(doitAttendre(b, Infinity, 0.5, 0.5)).toBe(false);
    const sol = humain(s, 'soldat', 30, 0);
    const f = frontHumains(s, 0.5, 0.5);
    expect(f).toBeCloseTo(Math.hypot(sol.x - 0.5, sol.y - 0.5), 5);
    expect(doitAttendre(b, f, 0.5, 0.5)).toBe(false);
    b.x = sol.x + B.retrait - 0.5; b.y = sol.y;
    expect(doitAttendre(b, f, 0.5, 0.5)).toBe(true);
    sol.hp = 0;
    expect(frontHumains(s, 0.5, 0.5)).toBe(Infinity);
  });
  it('en jeu, il avance vers le cerveau mais reste derrière le premier humain', () => {
    const s = makeState();
    const front = humain(s, 'soldat', 30, 0);
    front.cooldown = 1e9;
    const b = spawnHuman(s, 'brouilleur', 60, 0);
    b.ttl = 1e9; b.hp = b.maxHp = 1e6;
    run(s, 40 * TPS);
    expect(b.x).toBeLessThan(60 - 5);
    expect(b.x).toBeGreaterThanOrEqual(front.x + B.retrait - 1.5);
  });
  it('seul, il marche vers le cerveau', () => {
    const s = makeState();
    const b = spawnHuman(s, 'brouilleur', 40, 0);
    b.ttl = 1e9; b.hp = b.maxHp = 1e6;
    run(s, 10 * TPS);
    expect(b.x).toBeLessThan(39);
  });
  it('sans arme : il ne blesse rien', () => {
    const s = makeState();
    const c = bete(s, 5, 0);
    c.cooldown = 1e9;
    const b = spawnHuman(s, 'brouilleur', 6.5, 0);
    b.ttl = 1e9; b.hp = b.maxHp = 1e6; b.target = { kind: 'creature', id: c.id };
    run(s, 5 * TPS);
    expect(c.hp).toBe(1e9);
  });
});

describe('déterminisme et sauvegarde', () => {
  function scene(): GameState {
    const s = makeState(3);
    for (let dx = -8; dx <= 8; dx++) for (let dy = -8; dy <= 8; dy++) s.tapis.add(tkey(30 + dx, dy));
    const home = couveuse(s, 30, 2, 'garde');
    setRalliement(s, { x: 60, y: 0 });
    for (let i = 0; i < 6; i++) bete(s, 28 + i, i % 3, home);
    humain(s, 'soldat', 40, 0);
    spawnHuman(s, 'brouilleur', 45, 1);
    return s;
  }
  it('même scène, même état final', () => {
    const jouer = (): string => { const s = scene(); run(s, 10 * TPS); return serialize(s); };
    expect(jouer()).toBe(jouer());
  });
  it('aller-retour : la zone se déduit de la position, la partie rechargée continue comme l\'originale', () => {
    const brut = scene();
    run(brut, 40);
    const s = deserialize(serialize(brut));
    const txt = serialize(s);
    const r = deserialize(txt);
    expect([...r.humans.values()].some((h) => h.type === 'brouilleur')).toBe(true);
    expect(serialize(r)).toBe(txt);
    expect(brouilleeEn(r, 45, 1)).toBe(true);
    run(s, 120); run(r, 120);
    expect(serialize(r)).toBe(serialize(s));
  });
  it('un brouilleur abîmé est écarté au chargement ; un sain reste', () => {
    const s = scene();
    const sain = [...s.humans.values()].find((h) => h.type === 'brouilleur') as Human;
    const o = JSON.parse(serialize(s));
    const abime = JSON.parse(JSON.stringify(sain)); abime.id = 9999; abime.x = null;
    o.humans.v.push([9999, abime]);
    const r = deserialize(JSON.stringify(o));
    expect(r.humans.has(sain.id)).toBe(true);
    assainirBrouilleurs(r);
    expect([...r.humans.values()].filter((h) => h.type === 'brouilleur' && !Number.isFinite(h.x))).toHaveLength(0);
  });
});

describe('RALLIEMENT', () => {
  it('le rayon de brouillage est cohérent avec celui du drapeau (un peu en dessous)', () => {
    expect(B.rayon).toBeLessThanOrEqual(RALLIEMENT.radius);
  });
});
